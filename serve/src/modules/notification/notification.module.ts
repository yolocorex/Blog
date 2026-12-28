/**
 * @fileoverview 站内信通知领域与未读消息聚合模块（NotificationModule）
 * @description
 *   高并发与低耦合架构设计：
 *   1. **事件驱动零循环依赖**：在 `onModuleInit` 中订阅 `DomainEventBus` 的 `'notification.dispatch'` 事件，
 *      并向 `RealtimeGatewayService` 动态注册 `unreadSummaryLoader`，使得 `Article`、`Comment`、`Favorite`、`Follow`
 *      等上游模块无需直接耦合本模块；
 *   2. **Single-Flight 未读汇总缓存**：`getUnreadSummary` 通过 `CacheService.getOrSet`（并发合并 + TTL 抖动）保护，
 *      高并发多标签页同时轮询/握手时仅执行一次 PostgreSQL `GROUP BY` 聚合。
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  Patch,
  Query,
  type OnModuleInit
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsIn, IsOptional } from 'class-validator';
import { Brackets, In, type Repository } from 'typeorm';
import {
  NOTIFICATION_TARGET_TYPE,
  NOTIFICATION_TYPE
} from '../../common/constants/notification.constants';
import { CurrentUser, ResponseMessage } from '../../common/decorators';
import { PaginationQueryDto } from '../../common/dto/common.dto';
import { DomainEventBus, type DomainEventMap } from '../../common/events/domain-event-bus.service';
import { AppLoggerService } from '../../common/logger/app-logger.service';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import type { EntityId } from '../../common/types';
import { parsePagination } from '../../common/utils/pagination.util';
import {
  AnnouncementEntity,
  AnnouncementReadEntity,
  DmConversationEntity,
  NotificationEntity
} from '../../database/entities';
import { CacheService } from '../../database/redis/cache.service';
import { RealtimeGatewayService } from '../../realtime/realtime.module';

export { NOTIFICATION_TYPE, NOTIFICATION_TARGET_TYPE };

const UNREAD_SUMMARY_CACHE_TTL_SEC = 60;

export type NotificationCategoryFilter =
  'all' | 'interaction' | 'comment' | 'like' | 'favorite' | 'dm' | 'system';

export interface UnreadSummaryVo {
  readonly totalUnread: number;
  readonly interactionUnread: number;
  readonly dmUnread: number;
  readonly systemUnread: number;
  readonly announcementUnread: number;
  readonly byType: {
    comment: number;
    reply: number;
    favorite: number;
    like: number;
    dm: number;
    system: number;
    follow: number;
    friendRequest: number;
    friendAccepted: number;
  };
}

/**
 * 纯函数：构造用户未读消息汇总的 Redis 缓存键
 */
export function getUnreadSummaryCacheKey(userId: EntityId): string {
  return `unread:summary:${String(userId)}`;
}

/**
 * 纯函数：判断是否为自操作（避免用户评论/收藏/点赞自己的内容时给自己发通知）
 */
export function shouldSkipSelfNotification(
  fromUserId?: EntityId | null,
  toUserId?: EntityId | null
): boolean {
  if (!toUserId) return true;
  if (!fromUserId) return false;
  return String(fromUserId) === String(toUserId);
}

export class ListNotificationsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['all', 'interaction', 'comment', 'like', 'favorite', 'dm', 'system'])
  category?: NotificationCategoryFilter = 'all';

  @IsOptional()
  isRead?: string | number | boolean;
}

export class MarkAllNotificationsReadDto {
  @IsOptional()
  @IsIn(['all', 'interaction', 'comment', 'like', 'favorite', 'system'])
  category?: Exclude<NotificationCategoryFilter, 'dm'> = 'all';
}

@Injectable()
export class NotificationService implements OnModuleInit {
  constructor(
    @InjectRepository(NotificationEntity)
    private readonly notificationRepo: Repository<NotificationEntity>,
    @InjectRepository(DmConversationEntity)
    private readonly dmConvRepo: Repository<DmConversationEntity>,
    @InjectRepository(AnnouncementEntity)
    private readonly announcementRepo: Repository<AnnouncementEntity>,
    @InjectRepository(AnnouncementReadEntity)
    private readonly announcementReadRepo: Repository<AnnouncementReadEntity>,
    private readonly cacheService: CacheService,
    private readonly eventBus: DomainEventBus,
    private readonly realtimeGateway: RealtimeGatewayService,
    private readonly logger: AppLoggerService
  ) {}

  public onModuleInit(): void {
    // 1. 向 WebSocket 网关注入未读数查询器，支撑握手推送与 INIT_USER 消息
    this.realtimeGateway.registerUnreadSummaryLoader((userId) => this.getUnreadSummary(userId));

    // 2. 订阅跨模块异步站内信派发事件
    this.eventBus.on('notification.dispatch', async (payload) => {
      await this.createNotification(payload);
    });
  }

  /**
   * 主动失效指定用户的未读消息汇总缓存
   */
  public async invalidateUnreadSummaryCache(userId: EntityId): Promise<void> {
    if (!userId) return;
    await this.cacheService.del(getUnreadSummaryCacheKey(userId));
  }

  /**
   * 从 PostgreSQL 实时聚合未读分类汇总（内部查询逻辑）
   */
  private async computeUnreadSummaryFromDb(uid: string): Promise<UnreadSummaryVo> {
    const [groupedNotices, dmAggRow, activeAnnouncements] = await Promise.all([
      this.notificationRepo
        .createQueryBuilder('n')
        .select('n.type', 'type')
        .addSelect('COUNT(n.id)', 'cnt')
        .where('n.to_user_id = :uid AND n.is_read = 0', { uid })
        .groupBy('n.type')
        .getRawMany<{ type: number | string; cnt: string }>(),
      this.dmConvRepo
        .createQueryBuilder('dc')
        .select(
          'COALESCE(SUM(CASE WHEN dc.user_low_id = :uid THEN dc.user_low_unread ELSE dc.user_high_unread END), 0)',
          'totalDmUnread'
        )
        .where('dc.user_low_id = :uid OR dc.user_high_id = :uid', { uid })
        .getRawOne<{ totalDmUnread?: string }>(),
      this.announcementRepo
        .createQueryBuilder('a')
        .select(['a.id'])
        .where('a.status = 1')
        .andWhere('(a.starts_at IS NULL OR a.starts_at <= NOW())')
        .andWhere('(a.expires_at IS NULL OR a.expires_at > NOW())')
        .getMany()
    ]);

    const byType = {
      comment: 0,
      reply: 0,
      favorite: 0,
      like: 0,
      dm: 0,
      system: 0,
      follow: 0,
      friendRequest: 0,
      friendAccepted: 0
    };
    for (const row of groupedNotices) {
      const t = Number(row.type);
      const cnt = Number(row.cnt || 0);
      if (t === NOTIFICATION_TYPE.COMMENT_ARTICLE) byType.comment += cnt;
      else if (t === NOTIFICATION_TYPE.REPLY_COMMENT) byType.reply += cnt;
      else if (t === NOTIFICATION_TYPE.FAVORITE_ARTICLE) byType.favorite += cnt;
      else if (t === NOTIFICATION_TYPE.LIKE_COMMENT) byType.like += cnt;
      else if (t === NOTIFICATION_TYPE.DIRECT_MESSAGE) byType.dm += cnt;
      else if (t === NOTIFICATION_TYPE.SYSTEM_ANNOUNCEMENT) byType.system += cnt;
      else if (t === NOTIFICATION_TYPE.FOLLOW_USER) byType.follow += cnt;
      else if (t === NOTIFICATION_TYPE.FRIEND_REQUEST) byType.friendRequest += cnt;
      else if (t === NOTIFICATION_TYPE.FRIEND_ACCEPTED) byType.friendAccepted += cnt;
    }

    const dmUnread = Number(dmAggRow?.totalDmUnread || 0);

    let announcementUnread = 0;
    if (activeAnnouncements.length > 0) {
      const activeIds = activeAnnouncements.map((a) => String(a.id));
      const readCount = await this.announcementReadRepo.count({
        where: {
          userId: uid,
          announcementId: In(activeIds)
        }
      });
      announcementUnread = Math.max(0, activeIds.length - readCount);
    }

    const interactionUnread =
      byType.comment +
      byType.reply +
      byType.favorite +
      byType.like +
      byType.follow +
      byType.friendRequest +
      byType.friendAccepted;
    const totalUnread = interactionUnread + dmUnread + byType.system;

    return {
      totalUnread,
      interactionUnread,
      dmUnread,
      systemUnread: byType.system,
      announcementUnread,
      byType
    };
  }

  /**
   * 获取指定用户的未读通知、私聊与生效公告汇总（默认走 Single-Flight 缓存）
   */
  public async getUnreadSummary(
    userId: EntityId,
    options: { bypassCache?: boolean } = {}
  ): Promise<UnreadSummaryVo> {
    const uid = String(userId);
    const cacheKey = getUnreadSummaryCacheKey(uid);

    if (options.bypassCache) {
      await this.cacheService.del(cacheKey);
    }

    return this.cacheService.getOrSet(cacheKey, UNREAD_SUMMARY_CACHE_TTL_SEC, () =>
      this.computeUnreadSummaryFromDb(uid)
    );
  }

  /**
   * 创建一条站内信通知并实时通过 WebSocket 推送给在线目标用户（Fail-Open）
   */
  public async createNotification(
    payload: DomainEventMap['notification.dispatch']
  ): Promise<NotificationEntity | null> {
    if (shouldSkipSelfNotification(payload.fromUserId, payload.toUserId)) {
      return null;
    }

    const toUid = String(payload.toUserId);
    try {
      const entity = this.notificationRepo.create({
        fromUserId: payload.fromUserId ? String(payload.fromUserId) : null,
        toUserId: toUid,
        articleId: payload.articleId ? String(payload.articleId) : null,
        commentId: payload.commentId ? String(payload.commentId) : null,
        type: payload.type,
        title: String(payload.title || '').slice(0, 120),
        content: payload.content ? String(payload.content).slice(0, 500) : '',
        targetType: payload.targetType,
        targetId: String(payload.targetId),
        extra: payload.extra ?? null,
        isRead: 0
      });

      const created = await this.notificationRepo.save(entity);
      const summary = await this.getUnreadSummary(toUid, { bypassCache: true });

      await this.realtimeGateway.publishToUsers(
        [toUid],
        {
          type: 'NEW_NOTIFICATION',
          notification: {
            id: String(created.id),
            type: created.type,
            title: created.title,
            content: created.content,
            articleId: created.articleId ? String(created.articleId) : null,
            commentId: created.commentId ? String(created.commentId) : null,
            targetType: created.targetType,
            targetId: String(created.targetId),
            extra: created.extra,
            createdAt: created.createdAt
          },
          summary
        },
        'notify'
      );

      return created;
    } catch (err: unknown) {
      this.logger.warn(
        {
          err: err instanceof Error ? err.message : String(err),
          toUserId: toUid,
          type: payload.type,
          targetId: payload.targetId
        },
        'create_notification_failed'
      );
      return null;
    }
  }

  private resolveCategoryTypes(category?: string): number[] | null {
    if (category === 'comment') {
      return [NOTIFICATION_TYPE.COMMENT_ARTICLE, NOTIFICATION_TYPE.REPLY_COMMENT];
    }
    if (category === 'like') return [NOTIFICATION_TYPE.LIKE_COMMENT];
    if (category === 'favorite') return [NOTIFICATION_TYPE.FAVORITE_ARTICLE];
    if (category === 'dm') return [NOTIFICATION_TYPE.DIRECT_MESSAGE];
    if (category === 'system') return [NOTIFICATION_TYPE.SYSTEM_ANNOUNCEMENT];
    if (category === 'interaction') {
      return [
        NOTIFICATION_TYPE.COMMENT_ARTICLE,
        NOTIFICATION_TYPE.REPLY_COMMENT,
        NOTIFICATION_TYPE.FAVORITE_ARTICLE,
        NOTIFICATION_TYPE.LIKE_COMMENT,
        NOTIFICATION_TYPE.FOLLOW_USER,
        NOTIFICATION_TYPE.FRIEND_REQUEST,
        NOTIFICATION_TYPE.FRIEND_ACCEPTED
      ];
    }
    return null;
  }

  /**
   * 分页查询当前用户的站内信列表（未读优先展示，连表携带发送人头像与关联文章标题）
   */
  public async listNotifications(userId: EntityId, query: ListNotificationsQueryDto = {}) {
    const uid = String(userId);
    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination(
      { pageNum: query.pageNum, pageSize: query.pageSize },
      { defaultSize: 15, maxSize: 50 }
    );

    const qb = this.notificationRepo
      .createQueryBuilder('n')
      .leftJoin('n.sender', 'sender')
      .addSelect(['sender.id', 'sender.username', 'sender.avatar'])
      .leftJoin('n.article', 'article')
      .addSelect(['article.id', 'article.title'])
      .where('n.to_user_id = :uid', { uid });

    const types = this.resolveCategoryTypes(query.category);
    if (types && types.length > 0) {
      qb.andWhere('n.type IN (:...types)', { types });
    }

    if (query.isRead !== undefined && query.isRead !== '') {
      const readVal =
        Number(query.isRead) === 1 || query.isRead === true || query.isRead === 'true' ? 1 : 0;
      qb.andWhere('n.is_read = :readVal', { readVal });
    }

    qb.orderBy('n.isRead', 'ASC')
      .addOrderBy('n.createdAt', 'DESC')
      .addOrderBy('n.id', 'DESC')
      .skip(offset)
      .take(limit);

    const [rows, count] = await qb.getManyAndCount();
    const list = rows.map((row) => ({
      id: String(row.id),
      type: row.type,
      title: row.title || '',
      content: row.content || '',
      targetType: row.targetType,
      targetId: String(row.targetId),
      articleId: row.articleId ? String(row.articleId) : null,
      commentId: row.commentId ? String(row.commentId) : null,
      extra: row.extra ?? null,
      isRead: Number(row.isRead) === 1,
      readAt: row.readAt ?? null,
      createdAt: row.createdAt,
      sender: row.sender
        ? {
            id: String(row.sender.id),
            username: row.sender.username,
            avatar: row.sender.avatar || ''
          }
        : null,
      article: row.article
        ? {
            id: String(row.article.id),
            title: row.article.title
          }
        : null
    }));

    return {
      list,
      total: count,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 标记单条通知为已读并向用户其他在线终端同步最新未读数
   */
  public async markAsRead(userId: EntityId, notificationId: EntityId): Promise<UnreadSummaryVo> {
    const uid = String(userId);
    const res = await this.notificationRepo.update(
      { id: String(notificationId), toUserId: uid, isRead: 0 },
      { isRead: 1, readAt: new Date() }
    );
    const changed = (res.affected ?? 0) > 0;
    const summary = await this.getUnreadSummary(uid, { bypassCache: changed });

    if (changed) {
      void this.realtimeGateway.publishToUsers(
        [uid],
        { type: 'UNREAD_SUMMARY', summary },
        'notify'
      );
    }
    return summary;
  }

  /**
   * 一键将全部或指定分类通知标记为已读
   */
  public async markAllAsRead(userId: EntityId, category: string = 'all'): Promise<UnreadSummaryVo> {
    const uid = String(userId);
    const types = this.resolveCategoryTypes(category);

    const qb = this.notificationRepo
      .createQueryBuilder()
      .update(NotificationEntity)
      .set({ isRead: 1, readAt: new Date() })
      .where('to_user_id = :uid AND is_read = 0 AND deleted_at IS NULL', { uid });

    if (types && types.length > 0) {
      qb.andWhere(
        new Brackets((b) => {
          b.where('type IN (:...types)', { types });
        })
      );
    }

    await qb.execute();
    const summary = await this.getUnreadSummary(uid, { bypassCache: true });
    void this.realtimeGateway.publishToUsers([uid], { type: 'UNREAD_SUMMARY', summary }, 'notify');
    return summary;
  }

  /**
   * 软删除属于当前用户的单条通知
   */
  public async deleteNotification(userId: EntityId, notificationId: EntityId) {
    const uid = String(userId);
    const res = await this.notificationRepo.softDelete({
      id: String(notificationId),
      toUserId: uid
    });
    const deleted = (res.affected ?? 0) > 0;
    const summary = await this.getUnreadSummary(uid, { bypassCache: deleted });

    if (deleted) {
      void this.realtimeGateway.publishToUsers(
        [uid],
        { type: 'UNREAD_SUMMARY', summary },
        'notify'
      );
    }
    return { deleted, summary };
  }
}

@Controller('notifications')
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  @ResponseMessage('获取站内通知成功')
  public async list(
    @CurrentUser('userId') userId: EntityId,
    @Query() query: ListNotificationsQueryDto
  ) {
    return this.notificationService.listNotifications(userId, query);
  }

  @Get('unread-summary')
  @ResponseMessage('获取未读汇总成功')
  public async unreadSummary(@CurrentUser('userId') userId: EntityId) {
    return this.notificationService.getUnreadSummary(userId);
  }

  @Patch('read-all')
  @ResponseMessage('已全部标记为已读')
  public async markAllRead(
    @CurrentUser('userId') userId: EntityId,
    @Body() dto: MarkAllNotificationsReadDto
  ) {
    return this.notificationService.markAllAsRead(userId, dto.category ?? 'all');
  }

  @Patch(':id/read')
  @ResponseMessage('已标记为已读')
  public async markRead(
    @CurrentUser('userId') userId: EntityId,
    @Param('id', new SnowflakeIdPipe('通知 ID')) id: EntityId
  ) {
    return this.notificationService.markAsRead(userId, id);
  }

  @Delete(':id')
  @ResponseMessage('通知已删除')
  public async remove(
    @CurrentUser('userId') userId: EntityId,
    @Param('id', new SnowflakeIdPipe('通知 ID')) id: EntityId
  ) {
    return this.notificationService.deleteNotification(userId, id);
  }
}

@Module({
  controllers: [NotificationController],
  providers: [NotificationService],
  exports: [NotificationService]
})
export class NotificationModule {}
