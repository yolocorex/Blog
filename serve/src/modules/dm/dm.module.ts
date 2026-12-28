/**
 * @fileoverview 企业级一对一用户私聊模块（DmModule）
 * @description
 *   核心数据不变量与高并发保障：
 *   1. **规范会话对（Canonical Pair）**：通过 `BigInt` 严格排序保证 `userLowId < userHighId` 唯一约束，
 *      并发创建会话采用 PostgreSQL `ON CONFLICT DO NOTHING` + 幂等回查，根绝双会话分裂；
 *   2. **单调雪花 `beforeId` 游标翻页**：历史聊天记录向上滚动直接走 `(conversation_id, id < beforeId)` 复合索引范围扫描，零深翻页损耗；
 *   3. **SQL 原子未读维护与单边删除**：发送消息原子递增接收方未读列；单边清空会话或单边删除消息仅对当前用户隐藏，不影响对方聊天历史。
 */
import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  Post,
  Query
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Brackets, type Repository } from 'typeorm';
import { CurrentUser, RateLimit, ResponseMessage } from '../../common/decorators';
import { IsOptionalFilterId, IsSnowflakeId } from '../../common/dto/common.dto';
import { AppError } from '../../common/errors/app.error';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import { isValidEntityId } from '../../common/snowflake/id-generator';
import type { AuthUserClaims, EntityId } from '../../common/types';
import { buildContainsLikePattern, parsePagination } from '../../common/utils/pagination.util';
import { DmConversationEntity, DmMessageEntity, UserEntity } from '../../database/entities';
import { TransactionService } from '../../database/transaction.service';
import { BanSecurityService } from '../../infra/ban-security.service';
import { RealtimeGatewayService } from '../../realtime/realtime.module';
import { NotificationModule, NotificationService } from '../notification/notification.module';

/**
 * 纯函数：使用 64-bit `BigInt` 严格比较规范化私聊双方雪花 ID，确保 `userLowId < userHighId`
 *
 * @throws {AppError} `42200` 当双方为同一用户时拒绝自聊
 */
export function canonicalUserPair(
  userIdA: EntityId,
  userIdB: EntityId
): { userLowId: EntityId; userHighId: EntityId } {
  const a = BigInt(String(userIdA));
  const b = BigInt(String(userIdB));
  if (a === b) {
    throw AppError.business('不能与自己发起私聊');
  }
  return a < b
    ? { userLowId: String(a), userHighId: String(b) }
    : { userLowId: String(b), userHighId: String(a) };
}

export class SearchDmUsersQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : ''))
  @IsString()
  @MaxLength(64)
  keyword?: string = '';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number = 10;
}

export class CreateDmConversationDto {
  @IsSnowflakeId({ message: 'peerUserId 必须是合法的雪花 ID' })
  peerUserId!: EntityId;
}

export class ListDmMessagesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageNum?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number = 20;

  @IsOptional()
  @IsOptionalFilterId()
  beforeId?: string;
}

export class SendDmMessageDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '私聊消息不能为空' })
  @IsNotEmpty({ message: '私聊消息不能为空' })
  @MaxLength(1000, { message: '单条消息不能超过 1000 字' })
  content!: string;
}

@Injectable()
export class DmService {
  constructor(
    @InjectRepository(DmConversationEntity)
    private readonly convRepo: Repository<DmConversationEntity>,
    @InjectRepository(DmMessageEntity)
    private readonly msgRepo: Repository<DmMessageEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    private readonly transactionService: TransactionService,
    private readonly banSecurityService: BanSecurityService,
    private readonly notificationService: NotificationService,
    private readonly realtimeGateway: RealtimeGatewayService
  ) {}

  private serializeConversation(row: DmConversationEntity, currentUserId: EntityId) {
    const uid = String(currentUserId);
    const isLow = String(row.userLowId) === uid;
    const peer = isLow ? row.userHigh : row.userLow;
    const peerId = isLow ? String(row.userHighId) : String(row.userLowId);

    return {
      id: String(row.id),
      peerUser: peer
        ? {
            id: String(peer.id),
            username: peer.username,
            avatar: peer.avatar || ''
          }
        : { id: peerId, username: '已注销用户', avatar: '' },
      lastMessagePreview: row.lastMessagePreview || '',
      lastMessageAt: row.lastMessageAt || row.updatedAt,
      unreadCount: isLow ? Number(row.userLowUnread || 0) : Number(row.userHighUnread || 0)
    };
  }

  private serializeMessage(row: DmMessageEntity) {
    return {
      id: String(row.id),
      conversationId: String(row.conversationId),
      senderId: String(row.senderId),
      receiverId: String(row.receiverId),
      content: row.content,
      isRead: Boolean(row.isRead),
      readAt: row.readAt ?? null,
      createdAt: row.createdAt,
      sender: row.sender
        ? {
            id: String(row.sender.id),
            username: row.sender.username,
            avatar: row.sender.avatar || ''
          }
        : null
    };
  }

  private async loadConversationWithUsers(where: {
    id?: EntityId;
    userLowId?: EntityId;
    userHighId?: EntityId;
  }): Promise<DmConversationEntity | null> {
    const qb = this.convRepo
      .createQueryBuilder('c')
      .leftJoin('c.userLow', 'userLow')
      .addSelect(['userLow.id', 'userLow.username', 'userLow.avatar'])
      .leftJoin('c.userHigh', 'userHigh')
      .addSelect(['userHigh.id', 'userHigh.username', 'userHigh.avatar']);

    if (where.id) {
      qb.where('c.id = :id', { id: String(where.id) });
    } else {
      qb.where('c.user_low_id = :low AND c.user_high_id = :high', {
        low: String(where.userLowId),
        high: String(where.userHighId)
      });
    }
    return qb.getOne();
  }

  /**
   * 按用户名模糊检索可发起私聊的活跃用户（排除操作者本人）
   */
  public async searchUsersForDm(keyword: string | undefined, currentUserId: EntityId, limit = 10) {
    const trimmed = String(keyword || '').trim();
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 20);

    const qb = this.userRepo
      .createQueryBuilder('u')
      .select(['u.id', 'u.username', 'u.avatar', 'u.bio'])
      .where('u.id != :uid', { uid: String(currentUserId) });

    if (trimmed) {
      qb.andWhere('u.username ILIKE :kw', { kw: buildContainsLikePattern(trimmed) });
    }

    const rows = await qb.orderBy('u.createdAt', 'DESC').take(safeLimit).getMany();
    return rows.map((row) => ({
      id: String(row.id),
      username: row.username,
      avatar: row.avatar || '',
      bio: row.bio || ''
    }));
  }

  /**
   * 查找或创建一对一规范会话（并发唯一约束冲突自动幂等回查）
   */
  public async getOrCreateConversation(currentUserId: EntityId, peerUserId: EntityId) {
    const { userLowId, userHighId } = canonicalUserPair(currentUserId, peerUserId);

    const peerUser = await this.userRepo.findOne({
      select: ['id', 'username', 'avatar'],
      where: { id: String(peerUserId) }
    });
    if (!peerUser) {
      throw AppError.notFound('目标用户不存在');
    }

    let conv = await this.loadConversationWithUsers({ userLowId, userHighId });
    if (!conv) {
      const entity = this.convRepo.create({
        userLowId,
        userHighId,
        lastMessagePreview: '',
        lastMessageAt: new Date(),
        userLowUnread: 0,
        userHighUnread: 0
      });
      await this.convRepo
        .createQueryBuilder()
        .insert()
        .into(DmConversationEntity)
        .values(entity)
        .orIgnore()
        .execute();

      conv = await this.loadConversationWithUsers({ userLowId, userHighId });
    }

    return this.serializeConversation(conv!, currentUserId);
  }

  /**
   * 查询当前用户的所有可见私聊会话（自动过滤已被单边清空且之后无新消息的会话）
   */
  public async listConversations(currentUserId: EntityId) {
    const uid = String(currentUserId);
    const rows = await this.convRepo
      .createQueryBuilder('c')
      .leftJoin('c.userLow', 'userLow')
      .addSelect(['userLow.id', 'userLow.username', 'userLow.avatar'])
      .leftJoin('c.userHigh', 'userHigh')
      .addSelect(['userHigh.id', 'userHigh.username', 'userHigh.avatar'])
      .where('c.user_low_id = :uid OR c.user_high_id = :uid', { uid })
      .orderBy('c.lastMessageAt', 'DESC', 'NULLS LAST')
      .addOrderBy('c.updatedAt', 'DESC')
      .getMany();

    return rows
      .filter((row) => {
        const isLow = String(row.userLowId) === uid;
        const clearedAt = isLow ? row.userLowClearedAt : row.userHighClearedAt;
        if (!clearedAt) return true;
        if (!row.lastMessageAt) return false;
        return new Date(row.lastMessageAt).getTime() > new Date(clearedAt).getTime();
      })
      .map((row) => this.serializeConversation(row, uid));
  }

  /**
   * 分页或 `beforeId` 雪花游标加载聊天记录（进入会话自动清零本人未读数并向对方下发已读回执）
   */
  public async listMessages(
    conversationId: EntityId,
    currentUserId: EntityId,
    query: ListDmMessagesQueryDto = {}
  ) {
    const cid = String(conversationId);
    const uid = String(currentUserId);
    const conv = await this.convRepo.findOne({ where: { id: cid } });
    if (!conv || (String(conv.userLowId) !== uid && String(conv.userHighId) !== uid)) {
      throw AppError.forbidden('无权访问该私聊会话');
    }

    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination(
      { pageNum: query.pageNum, pageSize: query.pageSize },
      { defaultSize: 20, maxSize: 50 }
    );

    const isLow = String(conv.userLowId) === uid;
    const peerId = isLow ? String(conv.userHighId) : String(conv.userLowId);
    const hadUnread = isLow
      ? Number(conv.userLowUnread || 0) > 0
      : Number(conv.userHighUnread || 0) > 0;

    if (hadUnread) {
      const readAt = new Date();
      await this.transactionService.runInTransaction(async (manager) => {
        await manager
          .getRepository(DmConversationEntity)
          .update({ id: cid }, isLow ? { userLowUnread: 0 } : { userHighUnread: 0 });
        await manager
          .getRepository(DmMessageEntity)
          .update(
            { conversationId: cid, receiverId: uid, isRead: false },
            { isRead: true, readAt }
          );
      });

      const summary = await this.notificationService.getUnreadSummary(uid, { bypassCache: true });
      void this.realtimeGateway.publishToUsers(
        [uid],
        { type: 'UNREAD_SUMMARY', summary },
        'notify'
      );
      void this.realtimeGateway.publishToUsers(
        [peerId],
        {
          type: 'DM_READ_RECEIPT',
          conversationId: cid,
          readerId: uid,
          readAt: readAt.toISOString()
        },
        'dm'
      );
    }

    const clearedAt = isLow ? conv.userLowClearedAt : conv.userHighClearedAt;
    const baseQb = this.msgRepo
      .createQueryBuilder('m')
      .leftJoin('m.sender', 'sender')
      .addSelect(['sender.id', 'sender.username', 'sender.avatar'])
      .where('m.conversation_id = :cid', { cid })
      .andWhere(
        new Brackets((b) => {
          b.where('(m.sender_id = :uid AND m.deleted_by_sender = FALSE)', { uid }).orWhere(
            '(m.receiver_id = :uid AND m.deleted_by_receiver = FALSE)',
            { uid }
          );
        })
      );

    if (clearedAt) {
      baseQb.andWhere('m.created_at > :clearedAt', { clearedAt: new Date(clearedAt) });
    }

    if (query.beforeId && isValidEntityId(query.beforeId)) {
      const rows = await baseQb
        .andWhere('m.id < :beforeId', { beforeId: String(query.beforeId) })
        .orderBy('m.id', 'DESC')
        .take(limit + 1)
        .getMany();

      const hasMore = rows.length > limit;
      const sliced = hasMore ? rows.slice(0, limit) : rows;
      const list = sliced.map((r) => this.serializeMessage(r)).reverse();

      return {
        list,
        total: null,
        hasMore,
        nextBeforeId: list.length > 0 ? list[0]!.id : null,
        pageNum: 1,
        pageSize: safeSize
      };
    }

    const [rows, count] = await baseQb
      .orderBy('m.id', 'DESC')
      .skip(offset)
      .take(limit)
      .getManyAndCount();

    const list = rows.map((r) => this.serializeMessage(r)).reverse();
    const hasMore = offset + rows.length < count;

    return {
      list,
      total: count,
      hasMore,
      nextBeforeId: list.length > 0 ? list[0]!.id : null,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 发送私聊消息（实时禁言校验 + 事务原子累加对方未读计数 + 实时推送 `DM_MESSAGE`）
   */
  public async sendMessage(conversationId: EntityId, content: string, operator: AuthUserClaims) {
    await this.banSecurityService.assertUserNotBanned(operator.userId, '发送私聊');

    const cid = String(conversationId);
    const senderId = String(operator.userId);
    const conv = await this.convRepo.findOne({ where: { id: cid } });
    if (!conv || (String(conv.userLowId) !== senderId && String(conv.userHighId) !== senderId)) {
      throw AppError.forbidden('无权向该会话发送消息');
    }

    const receiverIsLow = String(conv.userLowId) !== senderId;
    const receiverId = receiverIsLow ? String(conv.userLowId) : String(conv.userHighId);
    const activeReceiver = await this.userRepo.findOne({
      select: ['id'],
      where: { id: receiverId }
    });
    if (!activeReceiver) {
      throw AppError.business('对方账号已注销，无法发送私信');
    }
    const trimmed = String(content).trim();
    const preview = trimmed.slice(0, 120);

    const createdMsg = await this.transactionService.runInTransaction(async (manager) => {
      const mRepo = manager.getRepository(DmMessageEntity);
      const entity = mRepo.create({
        conversationId: cid,
        senderId,
        receiverId,
        content: trimmed,
        isRead: false
      });
      const saved = await mRepo.save(entity);

      await manager
        .createQueryBuilder()
        .update(DmConversationEntity)
        .set({
          lastMessageId: String(saved.id),
          lastMessagePreview: preview,
          lastMessageAt: saved.createdAt || new Date(),
          ...(receiverIsLow
            ? { userLowUnread: () => 'user_low_unread + 1' }
            : { userHighUnread: () => 'user_high_unread + 1' })
        })
        .where('id = :cid', { cid })
        .execute();

      return saved;
    });

    const payloadMsg = {
      id: String(createdMsg.id),
      conversationId: cid,
      senderId,
      receiverId,
      content: trimmed,
      isRead: false,
      readAt: null,
      createdAt: createdMsg.createdAt,
      sender: {
        id: senderId,
        username: operator.username,
        avatar: operator.avatar || ''
      }
    };

    const summary = await this.notificationService.getUnreadSummary(receiverId, {
      bypassCache: true
    });
    void this.realtimeGateway.publishToUsers(
      [receiverId],
      { type: 'DM_MESSAGE', message: payloadMsg, summary },
      'dm'
    );
    void this.realtimeGateway.publishToUsers(
      [receiverId],
      { type: 'UNREAD_SUMMARY', summary },
      'notify'
    );

    return payloadMsg;
  }

  /**
   * 单边删除私聊会话（清零本人未读并记录 `clearedAt` 水位线，不影响对方记录）
   */
  public async deleteConversation(conversationId: EntityId, currentUserId: EntityId) {
    const cid = String(conversationId);
    const uid = String(currentUserId);
    const conv = await this.convRepo.findOne({ where: { id: cid } });
    if (!conv || (String(conv.userLowId) !== uid && String(conv.userHighId) !== uid)) {
      throw AppError.forbidden('无权操作该私聊会话');
    }

    const isLow = String(conv.userLowId) === uid;
    const now = new Date();
    await this.transactionService.runInTransaction(async (manager) => {
      await manager
        .getRepository(DmConversationEntity)
        .update(
          { id: cid },
          isLow
            ? { userLowUnread: 0, userLowClearedAt: now }
            : { userHighUnread: 0, userHighClearedAt: now }
        );
      await manager
        .getRepository(DmMessageEntity)
        .update(
          { conversationId: cid, receiverId: uid, isRead: false },
          { isRead: true, readAt: now }
        );
    });

    const summary = await this.notificationService.getUnreadSummary(uid, { bypassCache: true });
    return { conversationId: cid, summary };
  }

  /**
   * 单边删除单条私聊消息（若接收方删除未读消息，同步原子扣减会话未读计数）
   */
  public async deleteMessage(messageId: EntityId, currentUserId: EntityId) {
    const mid = String(messageId);
    const uid = String(currentUserId);
    const msg = await this.msgRepo.findOne({ where: { id: mid } });
    if (!msg) throw AppError.notFound('私聊消息不存在');

    const isSender = String(msg.senderId) === uid;
    const isReceiver = String(msg.receiverId) === uid;
    if (!isSender && !isReceiver) {
      throw AppError.forbidden('无权删除该私聊消息');
    }

    await this.transactionService.runInTransaction(async (manager) => {
      const patch: Partial<DmMessageEntity> = {};
      if (isSender) patch.deletedBySender = true;
      if (isReceiver) {
        patch.deletedByReceiver = true;
        if (!msg.isRead) {
          patch.isRead = true;
          patch.readAt = new Date();
        }
      }
      await manager.getRepository(DmMessageEntity).update({ id: mid }, patch);

      if (isReceiver && !msg.isRead) {
        const conv = await manager
          .getRepository(DmConversationEntity)
          .findOne({ where: { id: String(msg.conversationId) } });
        if (conv) {
          const isLow = String(conv.userLowId) === uid;
          await manager
            .createQueryBuilder()
            .update(DmConversationEntity)
            .set(
              isLow
                ? { userLowUnread: () => 'GREATEST(user_low_unread - 1, 0)' }
                : { userHighUnread: () => 'GREATEST(user_high_unread - 1, 0)' }
            )
            .where('id = :cid', { cid: String(msg.conversationId) })
            .execute();
        }
      }
    });

    const summary = await this.notificationService.getUnreadSummary(uid, { bypassCache: true });
    return { messageId: mid, summary };
  }
}

@Controller('dm')
export class DmController {
  constructor(private readonly dmService: DmService) {}

  @Get('users/search')
  @RateLimit({ prefix: 'rl:dm:user_search', windowSeconds: 60, max: 30 })
  @ResponseMessage('搜索用户成功')
  public async searchUsers(
    @Query() query: SearchDmUsersQueryDto,
    @CurrentUser('userId') userId: EntityId
  ) {
    return this.dmService.searchUsersForDm(query.keyword, userId, query.limit ?? 10);
  }

  @Get('conversations')
  @ResponseMessage('获取私聊会话列表成功')
  public async listConversations(@CurrentUser('userId') userId: EntityId) {
    return this.dmService.listConversations(userId);
  }

  @Post('conversations')
  @ResponseMessage('会话已就绪')
  public async createConversation(
    @Body() dto: CreateDmConversationDto,
    @CurrentUser('userId') userId: EntityId
  ) {
    return this.dmService.getOrCreateConversation(userId, dto.peerUserId);
  }

  @Get('conversations/:id/messages')
  @ResponseMessage('获取私聊记录成功')
  public async listMessages(
    @Param('id', new SnowflakeIdPipe('会话 ID')) id: EntityId,
    @Query() query: ListDmMessagesQueryDto,
    @CurrentUser('userId') userId: EntityId
  ) {
    return this.dmService.listMessages(id, userId, query);
  }

  @Post('conversations/:id/messages')
  @RateLimit({ prefix: 'rl:dm:send', windowSeconds: 60, max: 30 })
  @ResponseMessage('发送成功')
  public async sendMessage(
    @Param('id', new SnowflakeIdPipe('会话 ID')) id: EntityId,
    @Body() dto: SendDmMessageDto,
    @CurrentUser() user: AuthUserClaims
  ) {
    return this.dmService.sendMessage(id, dto.content, user);
  }

  @Delete('conversations/:id')
  @ResponseMessage('会话已删除')
  public async deleteConversation(
    @Param('id', new SnowflakeIdPipe('会话 ID')) id: EntityId,
    @CurrentUser('userId') userId: EntityId
  ) {
    return this.dmService.deleteConversation(id, userId);
  }

  @Delete('messages/:id')
  @ResponseMessage('消息已删除')
  public async deleteMessage(
    @Param('id', new SnowflakeIdPipe('消息 ID')) id: EntityId,
    @CurrentUser('userId') userId: EntityId
  ) {
    return this.dmService.deleteMessage(id, userId);
  }
}

@Module({
  imports: [NotificationModule],
  controllers: [DmController],
  providers: [DmService],
  exports: [DmService]
})
export class DmModule {}
