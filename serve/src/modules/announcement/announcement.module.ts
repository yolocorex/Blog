/**
 * @fileoverview 企业级系统公告模块（AnnouncementModule）
 * @description
 *   支持草稿/已发布/已下线三态、定时生效窗口（`starts_at` ~ `expires_at`）、横幅与弹窗双展示模式、
 *   用户已读回执与单边隐藏删除（`announcement_reads`），以及上线即时全站 WebSocket 广播。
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
  Post,
  Put,
  Query
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf
} from 'class-validator';
import { Brackets, In, type Repository } from 'typeorm';
import {
  AuditLog,
  CurrentUser,
  OptionalAuth,
  ResponseMessage,
  Roles
} from '../../common/decorators';
import { PaginationQueryDto } from '../../common/dto/common.dto';
import { AppError } from '../../common/errors/app.error';
import { DomainEventBus } from '../../common/events/domain-event-bus.service';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import type { AuthUserClaims, EntityId } from '../../common/types';
import { buildContainsLikePattern, parsePagination } from '../../common/utils/pagination.util';
import { AnnouncementEntity, AnnouncementReadEntity } from '../../database/entities';
import { NotificationModule, NotificationService } from '../notification/notification.module';

export const ANNOUNCEMENT_STATUS = Object.freeze({
  DRAFT: 0,
  PUBLISHED: 1,
  OFFLINE: 2
} as const);

export class ListAnnouncementsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @IsOptional()
  @IsIn(['info', 'warning', 'important', ''])
  level?: 'info' | 'warning' | 'important' | '';

  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1, 2])
  status?: number;
}

export class CreateAnnouncementDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '公告标题不能为空' })
  @IsNotEmpty({ message: '公告标题不能为空' })
  @MaxLength(120)
  title!: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : ''))
  @IsString()
  @MaxLength(255)
  summary?: string = '';

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '公告内容不能为空' })
  @IsNotEmpty({ message: '公告内容不能为空' })
  @MaxLength(10000)
  content!: string;

  @IsOptional()
  @IsIn(['info', 'warning', 'important'])
  level?: 'info' | 'warning' | 'important' = 'info';

  @IsOptional()
  @IsIn(['banner', 'modal', 'both'])
  displayMode?: 'banner' | 'modal' | 'both' = 'banner';

  @IsOptional()
  @IsBoolean()
  isPinned?: boolean = false;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1, 2])
  status?: number = 0;

  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== null && value !== '')
  @IsISO8601()
  startsAt?: string | null;

  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== null && value !== '')
  @IsISO8601()
  expiresAt?: string | null;
}

export class UpdateAnnouncementDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(255)
  summary?: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  content?: string;

  @IsOptional()
  @IsIn(['info', 'warning', 'important'])
  level?: 'info' | 'warning' | 'important';

  @IsOptional()
  @IsIn(['banner', 'modal', 'both'])
  displayMode?: 'banner' | 'modal' | 'both';

  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1, 2])
  status?: number;

  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== null && value !== '')
  @IsISO8601()
  startsAt?: string | null;

  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== null && value !== '')
  @IsISO8601()
  expiresAt?: string | null;
}

export class UpdateAnnouncementStatusDto {
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1, 2])
  status!: number;
}

@Injectable()
export class AnnouncementService {
  constructor(
    @InjectRepository(AnnouncementEntity)
    private readonly announcementRepo: Repository<AnnouncementEntity>,
    @InjectRepository(AnnouncementReadEntity)
    private readonly readRepo: Repository<AnnouncementReadEntity>,
    private readonly notificationService: NotificationService,
    private readonly eventBus: DomainEventBus
  ) {}

  private serializeAnnouncement(
    row: AnnouncementEntity,
    readSet: ReadonlySet<string> = new Set(),
    readCountMap: ReadonlyMap<string, number> | null = null
  ) {
    const id = String(row.id);
    const now = Date.now();
    const startsMs = row.startsAt ? new Date(row.startsAt).getTime() : null;
    const expiresMs = row.expiresAt ? new Date(row.expiresAt).getTime() : null;
    const isExpired = Boolean(expiresMs && expiresMs <= now);
    const isScheduled = Boolean(
      Number(row.status) === ANNOUNCEMENT_STATUS.PUBLISHED && startsMs && startsMs > now
    );

    return {
      id,
      title: row.title,
      summary: row.summary || String(row.content || '').slice(0, 100),
      content: row.content,
      level: row.level || 'info',
      displayMode: row.displayMode || 'banner',
      isPinned: Boolean(row.isPinned),
      status: Number(row.status ?? 0),
      publishedAt: row.publishedAt ?? null,
      startsAt: row.startsAt ?? null,
      expiresAt: row.expiresAt ?? null,
      isScheduled,
      isExpired,
      readCount: readCountMap ? Number(readCountMap.get(id) || 0) : undefined,
      publisherId: row.publisherId ? String(row.publisherId) : null,
      publisherName: row.publisher?.username || '系统管理员',
      isRead: readSet.has(id),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    };
  }

  private async getReadState(
    announcementIds: readonly EntityId[],
    userId: EntityId | null
  ): Promise<{ readSet: Set<string>; deletedSet: Set<string> }> {
    if (!userId || announcementIds.length === 0) {
      return { readSet: new Set(), deletedSet: new Set() };
    }

    const rows = await this.readRepo.find({
      select: ['announcementId', 'isDeleted'],
      where: {
        userId: String(userId),
        announcementId: In(announcementIds.map(String))
      }
    });

    const readSet = new Set<string>();
    const deletedSet = new Set<string>();
    for (const r of rows) {
      const id = String(r.announcementId);
      readSet.add(id);
      if (r.isDeleted) deletedSet.add(id);
    }
    return { readSet, deletedSet };
  }

  private async getDeletedAnnouncementIds(userId: EntityId | null): Promise<string[]> {
    if (!userId) return [];
    const rows = await this.readRepo.find({
      select: ['announcementId'],
      where: { userId: String(userId), isDeleted: true }
    });
    return rows.map((r) => String(r.announcementId));
  }

  /**
   * 获取前台当前生效中的横幅公告与未读弹窗公告
   */
  public async getActiveAnnouncements(currentUserId: EntityId | null = null) {
    const rows = await this.announcementRepo
      .createQueryBuilder('a')
      .leftJoin('a.publisher', 'publisher')
      .addSelect(['publisher.id', 'publisher.username'])
      .where('a.status = :pub', { pub: ANNOUNCEMENT_STATUS.PUBLISHED })
      .andWhere('(a.starts_at IS NULL OR a.starts_at <= NOW())')
      .andWhere('(a.expires_at IS NULL OR a.expires_at > NOW())')
      .orderBy('a.isPinned', 'DESC')
      .addOrderBy('a.publishedAt', 'DESC', 'NULLS LAST')
      .addOrderBy('a.id', 'DESC')
      .take(10)
      .getMany();

    const { readSet, deletedSet } = await this.getReadState(
      rows.map((r) => String(r.id)),
      currentUserId
    );
    const list = rows
      .filter((r) => !deletedSet.has(String(r.id)))
      .map((r) => this.serializeAnnouncement(r, readSet));

    const banners = list.filter((a) => a.displayMode === 'banner' || a.displayMode === 'both');
    const modals = list.filter(
      (a) => (a.displayMode === 'modal' || a.displayMode === 'both') && !a.isRead
    );

    return { banners, modals };
  }

  /**
   * 前台/站内信分页查询已发布且已到达生效时间的系统公告
   */
  public async listPublicAnnouncements(
    query: ListAnnouncementsQueryDto = {},
    currentUserId: EntityId | null = null
  ) {
    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination(
      { pageNum: query.pageNum, pageSize: query.pageSize },
      { defaultSize: 10, maxSize: 50 }
    );

    const deletedIds = await this.getDeletedAnnouncementIds(currentUserId);
    const qb = this.announcementRepo
      .createQueryBuilder('a')
      .leftJoin('a.publisher', 'publisher')
      .addSelect(['publisher.id', 'publisher.username'])
      .where('a.status = :pub', { pub: ANNOUNCEMENT_STATUS.PUBLISHED })
      .andWhere('(a.starts_at IS NULL OR a.starts_at <= NOW())');

    if (query.level) {
      qb.andWhere('a.level = :level', { level: query.level });
    }
    if (deletedIds.length > 0) {
      qb.andWhere('a.id NOT IN (:...deletedIds)', { deletedIds });
    }

    qb.orderBy('a.isPinned', 'DESC')
      .addOrderBy('a.publishedAt', 'DESC', 'NULLS LAST')
      .addOrderBy('a.id', 'DESC')
      .skip(offset)
      .take(limit);

    const [rows, count] = await qb.getManyAndCount();
    const { readSet } = await this.getReadState(
      rows.map((r) => String(r.id)),
      currentUserId
    );

    return {
      list: rows.map((r) => this.serializeAnnouncement(r, readSet)),
      total: count,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 用户单边从本人站内信移除指定系统公告，同步标记已读并刷新未读汇总
   */
  public async dismissAnnouncement(announcementId: EntityId, userId: EntityId) {
    const aid = String(announcementId);
    const uid = String(userId);
    const exists = await this.announcementRepo.findOne({ select: ['id'], where: { id: aid } });
    if (!exists) throw AppError.notFound('系统公告不存在');

    const record = await this.readRepo.findOne({ where: { announcementId: aid, userId: uid } });
    if (record) {
      if (!record.isDeleted) {
        await this.readRepo.update({ id: String(record.id) }, { isDeleted: true });
      }
    } else {
      const entity = this.readRepo.create({
        announcementId: aid,
        userId: uid,
        readAt: new Date(),
        isDeleted: true
      });
      await this.readRepo
        .createQueryBuilder()
        .insert()
        .into(AnnouncementReadEntity)
        .values(entity)
        .orIgnore()
        .execute();
    }

    const summary = await this.notificationService.getUnreadSummary(uid, { bypassCache: true });
    return { announcementId: aid, dismissed: true, summary };
  }

  /**
   * 记录单条系统公告已读回执
   */
  public async markAsRead(announcementId: EntityId, userId: EntityId) {
    const aid = String(announcementId);
    const uid = String(userId);
    const exists = await this.announcementRepo.findOne({ select: ['id'], where: { id: aid } });
    if (!exists) throw AppError.notFound('系统公告不存在');

    const record = await this.readRepo.findOne({
      select: ['id'],
      where: { announcementId: aid, userId: uid }
    });
    let inserted = false;
    if (!record) {
      const entity = this.readRepo.create({
        announcementId: aid,
        userId: uid,
        readAt: new Date()
      });
      const ins = await this.readRepo
        .createQueryBuilder()
        .insert()
        .into(AnnouncementReadEntity)
        .values(entity)
        .orIgnore()
        .returning(['id'])
        .execute();
      inserted = Array.isArray(ins.raw) && ins.raw.length > 0;
    }

    const summary = await this.notificationService.getUnreadSummary(uid, {
      bypassCache: inserted
    });
    return { announcementId: aid, isRead: true, summary };
  }

  /**
   * 一键将当前所有生效系统公告标记为已读
   */
  public async markAllAsRead(userId: EntityId) {
    const uid = String(userId);
    const activeRows = await this.announcementRepo
      .createQueryBuilder('a')
      .select(['a.id'])
      .where('a.status = :pub', { pub: ANNOUNCEMENT_STATUS.PUBLISHED })
      .andWhere('(a.starts_at IS NULL OR a.starts_at <= NOW())')
      .andWhere('(a.expires_at IS NULL OR a.expires_at > NOW())')
      .getMany();

    const activeIds = activeRows.map((r) => String(r.id));
    if (activeIds.length > 0) {
      const existing = await this.readRepo.find({
        select: ['announcementId'],
        where: { userId: uid, announcementId: In(activeIds) }
      });
      const existingSet = new Set(existing.map((r) => String(r.announcementId)));
      const missing = activeIds.filter((id) => !existingSet.has(id));

      if (missing.length > 0) {
        const now = new Date();
        const entities = missing.map((announcementId) =>
          this.readRepo.create({ announcementId, userId: uid, readAt: now })
        );
        await this.readRepo
          .createQueryBuilder()
          .insert()
          .into(AnnouncementReadEntity)
          .values(entities)
          .orIgnore()
          .execute();
      }
    }

    const summary = await this.notificationService.getUnreadSummary(uid, { bypassCache: true });
    return { summary };
  }

  /**
   * 超管后台分页查询全部公告并批量聚合已读人数 `readCount`
   */
  public async listAdminAnnouncements(query: ListAnnouncementsQueryDto = {}) {
    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination(
      { pageNum: query.pageNum, pageSize: query.pageSize },
      { defaultSize: 15, maxSize: 100 }
    );

    const qb = this.announcementRepo
      .createQueryBuilder('a')
      .leftJoin('a.publisher', 'publisher')
      .addSelect(['publisher.id', 'publisher.username']);

    if (query.keyword && query.keyword.trim()) {
      const kw = buildContainsLikePattern(query.keyword);
      qb.andWhere(
        new Brackets((b) => {
          b.where('a.title ILIKE :kw', { kw }).orWhere('a.summary ILIKE :kw', { kw });
        })
      );
    }
    if (query.level) {
      qb.andWhere('a.level = :level', { level: query.level });
    }
    if (query.status !== undefined) {
      qb.andWhere('a.status = :status', { status: Number(query.status) });
    }

    qb.orderBy('a.isPinned', 'DESC')
      .addOrderBy('a.updatedAt', 'DESC')
      .addOrderBy('a.id', 'DESC')
      .skip(offset)
      .take(limit);

    const [rows, count] = await qb.getManyAndCount();
    const ids = rows.map((r) => String(r.id));
    const readCountMap = new Map<string, number>();

    if (ids.length > 0) {
      const aggRows = await this.readRepo
        .createQueryBuilder('ar')
        .select('ar.announcement_id', 'announcementId')
        .addSelect('COUNT(ar.id)', 'cnt')
        .where('ar.announcement_id IN (:...ids)', { ids })
        .groupBy('ar.announcement_id')
        .getRawMany<{ announcementId: string; cnt: string }>();
      for (const agg of aggRows) {
        readCountMap.set(String(agg.announcementId), Number(agg.cnt || 0));
      }
    }

    return {
      list: rows.map((r) => this.serializeAnnouncement(r, new Set(), readCountMap)),
      total: count,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 后台创建系统公告（若直接发布且已到生效时间，立即向全站在线连接广播）
   */
  public async createAnnouncement(dto: CreateAnnouncementDto, operator: AuthUserClaims) {
    const status = Number(dto.status ?? ANNOUNCEMENT_STATUS.DRAFT);
    const isPublishing = status === ANNOUNCEMENT_STATUS.PUBLISHED;
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;

    const entity = this.announcementRepo.create({
      title: dto.title.trim(),
      summary: (dto.summary || '').trim(),
      content: dto.content.trim(),
      level: dto.level || 'info',
      displayMode: dto.displayMode || 'banner',
      isPinned: Boolean(dto.isPinned),
      status,
      publishedAt: isPublishing ? new Date() : null,
      startsAt,
      expiresAt,
      publisherId: String(operator.userId)
    });

    const created = await this.announcementRepo.save(entity);
    const serialized = this.serializeAnnouncement(created);
    const isImmediatelyActive = !startsAt || startsAt.getTime() <= Date.now();

    if (isPublishing && isImmediatelyActive) {
      this.eventBus.emitAsync('realtime.global.broadcast', {
        payload: {
          type: 'ANNOUNCEMENT_PUBLISHED',
          announcement: serialized
        }
      });
    }
    return serialized;
  }

  /**
   * 后台编辑更新系统公告
   */
  public async updateAnnouncement(id: EntityId, dto: UpdateAnnouncementDto) {
    if (Object.values(dto).every((v) => v === undefined)) {
      throw AppError.badRequest('请至少传入一项需更新的公告字段');
    }

    const aid = String(id);
    const existing = await this.announcementRepo.findOne({ where: { id: aid } });
    if (!existing) throw AppError.notFound('系统公告不存在');

    const wasPublished = Number(existing.status) === ANNOUNCEMENT_STATUS.PUBLISHED;
    const nextStatus = dto.status !== undefined ? Number(dto.status) : Number(existing.status);
    const becomingPublished = !wasPublished && nextStatus === ANNOUNCEMENT_STATUS.PUBLISHED;
    const nextStartsAt =
      dto.startsAt !== undefined
        ? dto.startsAt
          ? new Date(dto.startsAt)
          : null
        : existing.startsAt;

    Object.assign(existing, {
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.summary !== undefined ? { summary: dto.summary.trim() } : {}),
      ...(dto.content !== undefined ? { content: dto.content.trim() } : {}),
      ...(dto.level !== undefined ? { level: dto.level } : {}),
      ...(dto.displayMode !== undefined ? { displayMode: dto.displayMode } : {}),
      ...(dto.isPinned !== undefined ? { isPinned: Boolean(dto.isPinned) } : {}),
      ...(dto.status !== undefined ? { status: nextStatus } : {}),
      ...(dto.startsAt !== undefined ? { startsAt: nextStartsAt } : {}),
      ...(dto.expiresAt !== undefined
        ? { expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null }
        : {}),
      ...(becomingPublished ? { publishedAt: new Date() } : {})
    });

    const saved = await this.announcementRepo.save(existing);
    const serialized = this.serializeAnnouncement(saved);
    const isImmediatelyActive = !nextStartsAt || new Date(nextStartsAt).getTime() <= Date.now();

    if (becomingPublished && isImmediatelyActive) {
      this.eventBus.emitAsync('realtime.global.broadcast', {
        payload: {
          type: 'ANNOUNCEMENT_PUBLISHED',
          announcement: serialized
        }
      });
    }
    return serialized;
  }

  /**
   * 后台快捷发布 / 下线系统公告
   */
  public async updateStatus(id: EntityId, status: number) {
    return this.updateAnnouncement(id, { status: Number(status) });
  }

  /**
   * 后台软删除系统公告
   */
  public async deleteAnnouncement(id: EntityId) {
    const aid = String(id);
    const res = await this.announcementRepo.softDelete({ id: aid });
    if ((res.affected ?? 0) === 0) throw AppError.notFound('系统公告不存在');
    return { id: aid };
  }
}

@Controller()
export class AnnouncementController {
  constructor(private readonly announcementService: AnnouncementService) {}

  @OptionalAuth()
  @Get('announcements/active')
  @ResponseMessage('获取生效公告成功')
  public async active(@CurrentUser('userId') userId?: EntityId | null) {
    return this.announcementService.getActiveAnnouncements(userId ?? null);
  }

  @OptionalAuth()
  @Get('announcements')
  @ResponseMessage('获取系统公告列表成功')
  public async listPublic(
    @Query() query: ListAnnouncementsQueryDto,
    @CurrentUser('userId') userId?: EntityId | null
  ) {
    return this.announcementService.listPublicAnnouncements(query, userId ?? null);
  }

  @Post('announcements/read-all')
  @ResponseMessage('已将全部公告标为已读')
  public async markAllRead(@CurrentUser('userId') userId: EntityId) {
    return this.announcementService.markAllAsRead(userId);
  }

  @Post('announcements/:id/read')
  @ResponseMessage('已记录公告已读')
  public async markRead(
    @Param('id', new SnowflakeIdPipe('公告 ID')) id: EntityId,
    @CurrentUser('userId') userId: EntityId
  ) {
    return this.announcementService.markAsRead(id, userId);
  }

  @Delete('announcements/:id/dismiss')
  @ResponseMessage('已删除该系统公告')
  public async dismiss(
    @Param('id', new SnowflakeIdPipe('公告 ID')) id: EntityId,
    @CurrentUser('userId') userId: EntityId
  ) {
    return this.announcementService.dismissAnnouncement(id, userId);
  }

  @Get('admin/announcements')
  @Roles('super_admin')
  @ResponseMessage('获取公告管理列表成功')
  public async adminList(@Query() query: ListAnnouncementsQueryDto) {
    return this.announcementService.listAdminAnnouncements(query);
  }

  @Post('admin/announcements')
  @Roles('super_admin')
  @AuditLog({
    module: 'announcement',
    action: 'create',
    targetType: 'announcement',
    description: '新建系统公告'
  })
  @ResponseMessage('公告创建成功')
  public async create(@Body() dto: CreateAnnouncementDto, @CurrentUser() user: AuthUserClaims) {
    return this.announcementService.createAnnouncement(dto, user);
  }

  @Put('admin/announcements/:id')
  @Roles('super_admin')
  @AuditLog({
    module: 'announcement',
    action: 'update',
    targetType: 'announcement',
    description: '编辑系统公告'
  })
  @ResponseMessage('公告更新成功')
  public async update(
    @Param('id', new SnowflakeIdPipe('公告 ID')) id: EntityId,
    @Body() dto: UpdateAnnouncementDto
  ) {
    return this.announcementService.updateAnnouncement(id, dto);
  }

  @Patch('admin/announcements/:id/status')
  @Roles('super_admin')
  @AuditLog({
    module: 'announcement',
    action: 'update_status',
    targetType: 'announcement',
    description: '发布/下线系统公告'
  })
  @ResponseMessage('公告状态已更新')
  public async updateStatus(
    @Param('id', new SnowflakeIdPipe('公告 ID')) id: EntityId,
    @Body() dto: UpdateAnnouncementStatusDto
  ) {
    return this.announcementService.updateStatus(id, dto.status);
  }

  @Delete('admin/announcements/:id')
  @Roles('super_admin')
  @AuditLog({
    module: 'announcement',
    action: 'delete',
    targetType: 'announcement',
    description: '删除系统公告'
  })
  @ResponseMessage('公告已删除')
  public async remove(@Param('id', new SnowflakeIdPipe('公告 ID')) id: EntityId) {
    return this.announcementService.deleteAnnouncement(id);
  }
}

@Module({
  imports: [NotificationModule],
  controllers: [AnnouncementController],
  providers: [AnnouncementService],
  exports: [AnnouncementService]
})
export class AnnouncementModule {}
