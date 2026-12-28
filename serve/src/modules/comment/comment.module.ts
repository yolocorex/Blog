/**
 * @fileoverview 企业级两级评论、图片评论、幂等点赞、互斥置顶与后台审核模块（CommentModule）
 * @description
 *   高并发与 PostgreSQL 16 特性优化：
 *   1. **窗口函数子回复预览**：采用 `ROW_NUMBER() OVER (PARTITION BY root_comment_id ORDER BY created_at ASC, id ASC)`
 *      配合 `ANY($1::bigint[])`，单条 SQL 精准提取每条一级热评的前 2 条子回复，避免万级楼中楼全量拉入 Node 内存；
 *   2. **SQL 原子计数器**：文章评论数、一级评论回复数、评论点赞数统一使用 PostgreSQL 行内原子运算 `GREATEST(col - N, 0)`；
 *   3. **低耦合实时通知**：发表评论、楼中楼回复、`@用户名` 提及与评论点赞均在事务提交后通过 `DomainEventBus` 异步派发。
 */
import fs from 'node:fs';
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
  Query,
  Req
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  registerDecorator,
  ValidateIf,
  type ValidationArguments
} from 'class-validator';
import { In, type Repository } from 'typeorm';
import {
  NOTIFICATION_TARGET_TYPE,
  NOTIFICATION_TYPE
} from '../../common/constants/notification.constants';
import {
  AuditLog,
  CurrentUser,
  OptionalAuth,
  Permissions,
  RateLimit,
  ResponseMessage
} from '../../common/decorators';
import { IsOptionalFilterId, PaginationQueryDto } from '../../common/dto/common.dto';
import { AppError } from '../../common/errors/app.error';
import { DomainEventBus } from '../../common/events/domain-event-bus.service';
import {
  UploadFiles,
  type NormalizedUploadedFile,
  type RequestWithUploadedFiles
} from '../../common/interceptors/file-upload.helper';
import { withDynamicMessage } from '../../common/interceptors/response-transform.interceptor';
import { AppLoggerService } from '../../common/logger/app-logger.service';
import { SnowflakeIdPipe } from '../../common/pipes/snowflake-id.pipe';
import type { AuthUserClaims, EntityId } from '../../common/types';
import { clearCacheFiles } from '../../common/utils/file.util';
import { buildContainsLikePattern, parsePagination } from '../../common/utils/pagination.util';
import {
  ArticleEntity,
  CommentEntity,
  CommentLikeEntity,
  UserEntity
} from '../../database/entities';
import { TransactionService } from '../../database/transaction.service';
import { BanSecurityService } from '../../infra/ban-security.service';
import { StorageService } from '../../infra/storage.service';

const SUB_COMMENT_PREVIEW_LIMIT = 2;
const COMMENT_IMAGE_MIME_WHITELIST = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif'
] as const;

export interface CommentPermissionOperator {
  userId?: EntityId | null;
  roleCode?: string | null;
  role?: number | null;
}

/**
 * 纯函数：判断操作者是否有权置顶/取消置顶一级评论（文章作者本人或管理员/超管）
 */
export function canPinComment(
  operator: CommentPermissionOperator | null | undefined,
  articleAuthorId?: EntityId | null
): boolean {
  if (!operator?.userId) return false;
  const isAdmin =
    operator.roleCode === 'super_admin' ||
    operator.roleCode === 'admin' ||
    Number(operator.role) === 1 ||
    Number(operator.role) === 2;
  if (isAdmin) return true;
  return Boolean(articleAuthorId && String(operator.userId) === String(articleAuthorId));
}

/**
 * 纯函数：判断操作者是否有权删除评论（评论作者本人、文章作者或管理员/超管）
 */
export function canDeleteComment(
  operator: CommentPermissionOperator | null | undefined,
  commentAuthorId?: EntityId | null,
  articleAuthorId?: EntityId | null
): boolean {
  if (!operator?.userId) return false;
  if (canPinComment(operator, articleAuthorId)) return true;
  return Boolean(commentAuthorId && String(operator.userId) === String(commentAuthorId));
}

function normalizeCommentImages(rawImages: unknown): string[] {
  if (!Array.isArray(rawImages)) return [];
  return rawImages
    .map((u) => String(u || '').trim())
    .filter((u) => /^https?:\/\/.+/i.test(u))
    .slice(0, 3);
}

/**
 * 纯函数：提取评论正文中通过 `@用户名` 提及的去重用户名（单条评论最多触发 5 位，防通知轰炸）
 */
export function extractMentionUsernames(content = ''): string[] {
  if (!content || typeof content !== 'string') return [];
  const matches = content.matchAll(/@([\u4e00-\u9fa5a-zA-Z0-9_-]{2,20})/g);
  const seen = new Set<string>();
  for (const match of matches) {
    const name = match[1];
    if (name && !seen.has(name)) {
      seen.add(name);
      if (seen.size >= 5) break;
    }
  }
  return Array.from(seen);
}

export class ListArticleCommentsQueryDto {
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
  pageSize?: number = 10;

  @IsOptional()
  @IsIn(['hot', 'latest'])
  sort?: 'hot' | 'latest' = 'hot';
}

export class ListCommentRepliesQueryDto {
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
  pageSize?: number = 10;
}

function IsNonEmptyCommentPayload() {
  return function registerNonEmptyComment(target: object, propertyName: string): void {
    registerDecorator({
      name: 'isNonEmptyCommentPayload',
      target: target.constructor,
      propertyName,
      validator: {
        validate(_value: unknown, args: ValidationArguments): boolean {
          const obj = args.object as CreateCommentDto;
          const hasText = Boolean(obj.content && String(obj.content).trim().length > 0);
          const hasImages = Array.isArray(obj.images) && obj.images.length > 0;
          return hasText || hasImages;
        },
        defaultMessage(): string {
          return '评论内容和图片不能同时为空';
        }
      }
    });
  };
}

export class CreateCommentDto {
  @IsNonEmptyCommentPayload()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : ''))
  @IsString()
  @MaxLength(500, { message: '评论内容不能超过 500 字' })
  content?: string = '';

  @IsOptional()
  @IsArray({ message: 'images 必须是数组' })
  @ArrayMaxSize(3, { message: '单条评论最多上传 3 张图片' })
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  @Matches(/^https?:\/\/.+/i, { each: true, message: '评论图片地址格式不合法' })
  images?: string[] = [];

  @IsOptional()
  @IsOptionalFilterId()
  rootCommentId?: string | null;

  @IsOptional()
  @IsOptionalFilterId()
  parentId?: string | null;

  @IsOptional()
  @IsOptionalFilterId()
  replyToUserId?: string | null;
}

export class PinCommentDto {
  @IsBoolean({ message: 'isTop 必须是布尔值' })
  isTop!: boolean;
}

export class AdminListCommentsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @IsOptional()
  @IsOptionalFilterId()
  articleId?: string | null;

  @IsOptional()
  @ValidateIf((_o, value) => value !== undefined && value !== '')
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1])
  status?: number;

  @IsOptional()
  isTop?: string | boolean;
}

export class AdminUpdateCommentStatusDto {
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1])
  status!: number;
}

@Injectable()
export class CommentService {
  constructor(
    @InjectRepository(CommentEntity)
    private readonly commentRepo: Repository<CommentEntity>,
    @InjectRepository(CommentLikeEntity)
    private readonly commentLikeRepo: Repository<CommentLikeEntity>,
    @InjectRepository(ArticleEntity)
    private readonly articleRepo: Repository<ArticleEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    private readonly transactionService: TransactionService,
    private readonly banSecurityService: BanSecurityService,
    private readonly storageService: StorageService,
    private readonly eventBus: DomainEventBus,
    private readonly logger: AppLoggerService
  ) {}

  private serializeComment(
    row: CommentEntity,
    likedSet: ReadonlySet<string>,
    articleAuthorId: EntityId | null
  ) {
    const id = String(row.id);
    const authorId = row.userId ? String(row.userId) : null;
    return {
      id,
      articleId: String(row.articleId),
      userId: authorId,
      level: row.level,
      rootCommentId: row.rootCommentId ? String(row.rootCommentId) : null,
      parentId: row.parentId ? String(row.parentId) : null,
      replyToUserId: row.replyToUserId ? String(row.replyToUserId) : null,
      content: row.content,
      images: normalizeCommentImages(row.images),
      isTop: Boolean(row.isTop),
      likeCount: Number(row.likeCount || 0),
      replyCount: Number(row.replyCount || 0),
      status: Number(row.status ?? 1),
      likedByMe: likedSet.has(id),
      isArticleAuthor: Boolean(articleAuthorId && authorId && String(articleAuthorId) === authorId),
      createdAt: row.createdAt,
      user: row.user
        ? {
            id: String(row.user.id),
            username: row.user.username,
            avatar: row.user.avatar || ''
          }
        : null,
      replyToUser: row.replyToUser
        ? {
            id: String(row.replyToUser.id),
            username: row.replyToUser.username,
            avatar: row.replyToUser.avatar || ''
          }
        : null
    };
  }

  private async getLikedCommentIdSet(
    commentIds: readonly EntityId[],
    currentUserId: EntityId | null
  ): Promise<Set<string>> {
    if (!currentUserId || commentIds.length === 0) return new Set();
    const likes = await this.commentLikeRepo.find({
      select: ['commentId'],
      where: {
        userId: String(currentUserId),
        commentId: In(commentIds.map(String))
      }
    });
    return new Set(likes.map((item) => String(item.commentId)));
  }

  /**
   * 分页查询文章的一级评论（置顶优先 + 最热/最新排序 + PostgreSQL `ROW_NUMBER()` 窗口提取每条前 2 条子回复预览）
   */
  public async listArticleComments(
    articleId: EntityId,
    query: ListArticleCommentsQueryDto = {},
    currentUserId: EntityId | null = null
  ) {
    const aid = String(articleId);
    const article = await this.articleRepo.findOne({
      select: ['id', 'userId', 'commentCount'],
      where: { id: aid }
    });
    if (!article) {
      throw AppError.notFound('文章不存在');
    }

    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination(
      { pageNum: query.pageNum, pageSize: query.pageSize },
      { defaultSize: 10, maxSize: 50 }
    );

    const qb = this.commentRepo
      .createQueryBuilder('c')
      .leftJoin('c.user', 'user')
      .addSelect(['user.id', 'user.username', 'user.avatar'])
      .where('c.article_id = :aid AND c.level = 1 AND c.status = 1', { aid });

    if (query.sort === 'latest') {
      qb.orderBy('c.isTop', 'DESC').addOrderBy('c.createdAt', 'DESC').addOrderBy('c.id', 'DESC');
    } else {
      qb.orderBy('c.isTop', 'DESC')
        .addOrderBy('c.likeCount', 'DESC')
        .addOrderBy('c.replyCount', 'DESC')
        .addOrderBy('c.createdAt', 'DESC');
    }
    qb.skip(offset).take(limit);

    const [rows, count] = await qb.getManyAndCount();
    const rootIds = rows.map((r) => String(r.id));

    const previewRepliesByRoot = new Map<string, CommentEntity[]>();
    const allSubIds: string[] = [];

    if (rootIds.length > 0) {
      const topSubIdRows = await this.commentRepo.query<Array<{ id: string }>>(
        `SELECT id FROM (
          SELECT id, root_comment_id,
            ROW_NUMBER() OVER (PARTITION BY root_comment_id ORDER BY created_at ASC, id ASC) AS rn
          FROM comments
          WHERE root_comment_id = ANY($1::bigint[])
            AND level = 2
            AND status = 1
            AND deleted_at IS NULL
        ) ranked
        WHERE rn <= $2`,
        [rootIds, SUB_COMMENT_PREVIEW_LIMIT]
      );

      const previewIds = topSubIdRows.map((r) => String(r.id));
      if (previewIds.length > 0) {
        const subRows = await this.commentRepo
          .createQueryBuilder('sub')
          .leftJoin('sub.user', 'user')
          .addSelect(['user.id', 'user.username', 'user.avatar'])
          .leftJoin('sub.replyToUser', 'replyToUser')
          .addSelect(['replyToUser.id', 'replyToUser.username', 'replyToUser.avatar'])
          .where('sub.id IN (:...previewIds)', { previewIds })
          .orderBy('sub.createdAt', 'ASC')
          .addOrderBy('sub.id', 'ASC')
          .getMany();

        for (const sub of subRows) {
          const rid = String(sub.rootCommentId);
          const listForRoot = previewRepliesByRoot.get(rid) || [];
          listForRoot.push(sub);
          previewRepliesByRoot.set(rid, listForRoot);
          allSubIds.push(String(sub.id));
        }
      }
    }

    const likedSet = await this.getLikedCommentIdSet([...rootIds, ...allSubIds], currentUserId);
    const articleAuthorId = article.userId ? String(article.userId) : null;

    const list = rows.map((rootRow) => {
      const serialized = this.serializeComment(rootRow, likedSet, articleAuthorId);
      const previewRows = previewRepliesByRoot.get(serialized.id) || [];
      return {
        ...serialized,
        repliesPreview: previewRows.map((sub) =>
          this.serializeComment(sub, likedSet, articleAuthorId)
        )
      };
    });

    return {
      list,
      total: count,
      articleCommentCount: Number(article.commentCount || 0),
      articleAuthorId,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 独立分页查询指定一级评论下的二级子回复列表
   */
  public async listCommentReplies(
    rootCommentId: EntityId,
    query: ListCommentRepliesQueryDto = {},
    currentUserId: EntityId | null = null
  ) {
    const rid = String(rootCommentId);
    const rootComment = await this.commentRepo.findOne({
      select: ['id', 'articleId', 'level', 'status'],
      where: { id: rid }
    });
    if (!rootComment || rootComment.level !== 1 || rootComment.status !== 1) {
      throw AppError.notFound('目标评论不存在');
    }

    const article = await this.articleRepo.findOne({
      select: ['id', 'userId'],
      where: { id: String(rootComment.articleId) }
    });

    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination(
      { pageNum: query.pageNum, pageSize: query.pageSize },
      { defaultSize: 10, maxSize: 50 }
    );

    const [rows, count] = await this.commentRepo
      .createQueryBuilder('sub')
      .leftJoin('sub.user', 'user')
      .addSelect(['user.id', 'user.username', 'user.avatar'])
      .leftJoin('sub.replyToUser', 'replyToUser')
      .addSelect(['replyToUser.id', 'replyToUser.username', 'replyToUser.avatar'])
      .where('sub.root_comment_id = :rid AND sub.level = 2 AND sub.status = 1', { rid })
      .orderBy('sub.createdAt', 'ASC')
      .addOrderBy('sub.id', 'ASC')
      .skip(offset)
      .take(limit)
      .getManyAndCount();

    const likedSet = await this.getLikedCommentIdSet(
      rows.map((r) => String(r.id)),
      currentUserId
    );
    const articleAuthorId = article?.userId ? String(article.userId) : null;

    return {
      list: rows.map((row) => this.serializeComment(row, likedSet, articleAuthorId)),
      total: count,
      hasMore: offset + rows.length < count,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 发表一级评论或二级回复（禁言实时校验 + 事务原子维护计数 + 事务后派发站内信与文章 WS 广播）
   */
  public async createComment(articleId: EntityId, dto: CreateCommentDto, operator: AuthUserClaims) {
    const trimmedContent = String(dto.content || '').trim();
    const normalizedImages = normalizeCommentImages(dto.images);
    if (!trimmedContent && normalizedImages.length === 0) {
      throw AppError.badRequest('评论内容和图片不能同时为空');
    }

    await this.banSecurityService.assertUserNotBanned(operator.userId, '发表评论');

    const aid = String(articleId);
    const article = await this.articleRepo.findOne({
      select: ['id', 'title', 'userId', 'status'],
      where: { id: aid }
    });
    if (!article || article.status !== 1) {
      throw AppError.notFound('文章不存在或未发布');
    }

    let level = 1;
    let resolvedRootId: EntityId | null = null;
    let resolvedParentId: EntityId | null = null;
    let resolvedReplyToUserId: EntityId | null = null;

    const rawRoot = dto.rootCommentId && dto.rootCommentId !== '0' ? dto.rootCommentId : null;
    const rawParent = dto.parentId && dto.parentId !== '0' ? dto.parentId : null;
    const rawReplyTo = dto.replyToUserId && dto.replyToUserId !== '0' ? dto.replyToUserId : null;

    if (rawRoot || rawParent) {
      const lookupId = String(rawRoot || rawParent);
      const targetParent = await this.commentRepo.findOne({
        select: ['id', 'articleId', 'userId', 'level', 'rootCommentId', 'status'],
        where: { id: lookupId }
      });
      if (!targetParent || String(targetParent.articleId) !== aid || targetParent.status !== 1) {
        throw AppError.notFound('回复的目标评论不存在');
      }
      level = 2;
      resolvedRootId =
        targetParent.level === 1 ? String(targetParent.id) : String(targetParent.rootCommentId);
      resolvedParentId = String(rawParent || targetParent.id);
      resolvedReplyToUserId = rawReplyTo
        ? String(rawReplyTo)
        : targetParent.userId
          ? String(targetParent.userId)
          : null;
    }

    const createdId = await this.transactionService.runInTransaction(async (manager) => {
      const cRepo = manager.getRepository(CommentEntity);
      const entity = cRepo.create({
        articleId: aid,
        userId: String(operator.userId),
        level,
        rootCommentId: resolvedRootId,
        parentId: resolvedParentId,
        replyToUserId: resolvedReplyToUserId,
        content: trimmedContent,
        images: normalizedImages.length > 0 ? normalizedImages : null,
        isTop: false,
        likeCount: 0,
        replyCount: 0,
        status: 1
      });
      const saved = await cRepo.save(entity);

      await manager
        .createQueryBuilder()
        .update(ArticleEntity)
        .set({ commentCount: () => 'comment_count + 1' })
        .where('id = :aid', { aid })
        .execute();

      if (level === 2 && resolvedRootId) {
        await manager
          .createQueryBuilder()
          .update(CommentEntity)
          .set({ replyCount: () => 'reply_count + 1' })
          .where('id = :rid', { rid: resolvedRootId })
          .execute();
      }

      return String(saved.id);
    });

    const fullRow = await this.commentRepo
      .createQueryBuilder('c')
      .leftJoin('c.user', 'user')
      .addSelect(['user.id', 'user.username', 'user.avatar'])
      .leftJoin('c.replyToUser', 'replyToUser')
      .addSelect(['replyToUser.id', 'replyToUser.username', 'replyToUser.avatar'])
      .where('c.id = :createdId', { createdId })
      .getOne();

    const serialized = this.serializeComment(
      fullRow!,
      new Set(),
      article.userId ? String(article.userId) : null
    );

    // 事务提交后异步派发互动通知与实时评论广播
    const preview =
      trimmedContent.slice(0, 120) || (normalizedImages.length > 0 ? '[图片评论]' : '');
    const notifiedUserIds = new Set<string>([String(operator.userId)]);

    if (level === 1 && article.userId) {
      const authorUid = String(article.userId);
      notifiedUserIds.add(authorUid);
      this.eventBus.emitAsync('notification.dispatch', {
        fromUserId: String(operator.userId),
        toUserId: authorUid,
        articleId: aid,
        commentId: createdId,
        type: NOTIFICATION_TYPE.COMMENT_ARTICLE,
        title: `${operator.username} 评论了你的文章`,
        content: preview,
        targetType: NOTIFICATION_TARGET_TYPE.ARTICLE,
        targetId: aid,
        extra: { articleTitle: article.title }
      });
    } else if (level === 2) {
      if (resolvedReplyToUserId) {
        notifiedUserIds.add(resolvedReplyToUserId);
        this.eventBus.emitAsync('notification.dispatch', {
          fromUserId: String(operator.userId),
          toUserId: resolvedReplyToUserId,
          articleId: aid,
          commentId: createdId,
          type: NOTIFICATION_TYPE.REPLY_COMMENT,
          title: `${operator.username} 回复了你的评论`,
          content: preview,
          targetType: NOTIFICATION_TARGET_TYPE.COMMENT,
          targetId: createdId,
          extra: { articleTitle: article.title, rootCommentId: resolvedRootId }
        });
      }

      if (
        article.userId &&
        String(article.userId) !== String(resolvedReplyToUserId || '') &&
        String(article.userId) !== String(operator.userId)
      ) {
        const authorUid = String(article.userId);
        notifiedUserIds.add(authorUid);
        this.eventBus.emitAsync('notification.dispatch', {
          fromUserId: String(operator.userId),
          toUserId: authorUid,
          articleId: aid,
          commentId: createdId,
          type: NOTIFICATION_TYPE.COMMENT_ARTICLE,
          title: `${operator.username} 在你的文章下发表了回复`,
          content: preview,
          targetType: NOTIFICATION_TARGET_TYPE.ARTICLE,
          targetId: aid,
          extra: { articleTitle: article.title }
        });
      }
    }

    const mentionNames = extractMentionUsernames(trimmedContent);
    if (mentionNames.length > 0) {
      void this.userRepo
        .find({
          select: ['id', 'username'],
          where: { username: In(mentionNames) }
        })
        .then((mentionedUsers) => {
          for (const targetUser of mentionedUsers) {
            const targetUid = String(targetUser.id);
            if (notifiedUserIds.has(targetUid)) continue;
            notifiedUserIds.add(targetUid);
            this.eventBus.emitAsync('notification.dispatch', {
              fromUserId: String(operator.userId),
              toUserId: targetUid,
              articleId: aid,
              commentId: createdId,
              type: NOTIFICATION_TYPE.REPLY_COMMENT,
              title: `${operator.username} 在评论中 @ 了你`,
              content: preview,
              targetType: NOTIFICATION_TARGET_TYPE.COMMENT,
              targetId: createdId,
              extra: { articleTitle: article.title, mention: true }
            });
          }
        })
        .catch(() => {});
    }

    this.eventBus.emitAsync('realtime.article.broadcast', {
      articleId: aid,
      payload: {
        type: 'COMMENT_CREATED',
        articleId: aid,
        comment: serialized
      }
    });

    return serialized;
  }

  /**
   * 幂等点赞 / 取消点赞评论
   */
  public async toggleLike(
    commentId: EntityId,
    operator: AuthUserClaims,
    likeAction: 'like' | 'unlike'
  ) {
    const cid = String(commentId);
    const uid = String(operator.userId);

    const comment = await this.commentRepo.findOne({
      select: ['id', 'articleId', 'userId', 'content', 'likeCount', 'status'],
      where: { id: cid }
    });
    if (!comment || comment.status !== 1) {
      throw AppError.notFound('评论不存在');
    }

    let changed = false;
    await this.transactionService.runInTransaction(async (manager) => {
      const likeRepo = manager.getRepository(CommentLikeEntity);
      const existing = await likeRepo.findOne({
        select: ['id'],
        where: { commentId: cid, userId: uid }
      });

      if (likeAction === 'like' && !existing) {
        const entity = likeRepo.create({ commentId: cid, userId: uid });
        const ins = await likeRepo
          .createQueryBuilder()
          .insert()
          .into(CommentLikeEntity)
          .values(entity)
          .orIgnore()
          .returning(['id'])
          .execute();
        if (Array.isArray(ins.raw) && ins.raw.length > 0) {
          await manager
            .createQueryBuilder()
            .update(CommentEntity)
            .set({ likeCount: () => 'like_count + 1' })
            .where('id = :cid', { cid })
            .execute();
          changed = true;
        }
      } else if (likeAction === 'unlike' && existing) {
        const del = await likeRepo.delete({ id: String(existing.id) });
        if ((del.affected ?? 0) > 0) {
          await manager
            .createQueryBuilder()
            .update(CommentEntity)
            .set({ likeCount: () => 'GREATEST(like_count - 1, 0)' })
            .where('id = :cid', { cid })
            .execute();
          changed = true;
        }
      }
    });

    const refreshed = await this.commentRepo.findOne({
      select: ['likeCount'],
      where: { id: cid }
    });

    if (changed && likeAction === 'like' && comment.userId) {
      const article = await this.articleRepo.findOne({
        select: ['title'],
        where: { id: String(comment.articleId) }
      });
      this.eventBus.emitAsync('notification.dispatch', {
        fromUserId: uid,
        toUserId: String(comment.userId),
        articleId: String(comment.articleId),
        commentId: cid,
        type: NOTIFICATION_TYPE.LIKE_COMMENT,
        title: `${operator.username} 赞了你的评论`,
        content: String(comment.content || '').slice(0, 120),
        targetType: NOTIFICATION_TARGET_TYPE.COMMENT,
        targetId: cid,
        extra: { articleTitle: article?.title || '' }
      });
    }

    return {
      commentId: cid,
      likedByMe: likeAction === 'like',
      likeCount: Number(refreshed?.likeCount || 0)
    };
  }

  /**
   * 置顶 / 取消置顶一级评论（单篇文章互斥仅保留 1 条置顶）
   */
  public async pinComment(commentId: EntityId, isTop: boolean, operator: AuthUserClaims) {
    const cid = String(commentId);
    const comment = await this.commentRepo.findOne({
      select: ['id', 'articleId', 'level', 'status', 'isTop'],
      where: { id: cid }
    });
    if (!comment) throw AppError.notFound('评论不存在');
    if (comment.level !== 1) throw AppError.business('仅支持置顶一级主评论');

    const article = await this.articleRepo.findOne({
      select: ['id', 'userId'],
      where: { id: String(comment.articleId) }
    });
    if (!canPinComment(operator, article?.userId)) {
      throw AppError.forbidden('仅文章作者或管理员可以置顶评论');
    }

    await this.transactionService.runInTransaction(async (manager) => {
      const cRepo = manager.getRepository(CommentEntity);
      if (isTop) {
        await cRepo.update({ articleId: String(comment.articleId), isTop: true }, { isTop: false });
      }
      await cRepo.update({ id: cid }, { isTop: Boolean(isTop) });
    });

    return { commentId: cid, isTop: Boolean(isTop) };
  }

  /**
   * 软删除评论（一级评论级联软删除全部二级子回复并清理点赞记录，原子回扣文章与父评计数）
   */
  public async deleteComment(commentId: EntityId, operator: AuthUserClaims) {
    const cid = String(commentId);
    const comment = await this.commentRepo.findOne({
      select: ['id', 'articleId', 'userId', 'level', 'rootCommentId'],
      where: { id: cid }
    });
    if (!comment) throw AppError.notFound('评论不存在');

    const article = await this.articleRepo.findOne({
      select: ['id', 'userId'],
      where: { id: String(comment.articleId) }
    });
    if (!canDeleteComment(operator, comment.userId, article?.userId)) {
      throw AppError.forbidden('您无权删除该评论');
    }

    const removedTotal = await this.transactionService.runInTransaction(async (manager) => {
      const cRepo = manager.getRepository(CommentEntity);
      const likeRepo = manager.getRepository(CommentLikeEntity);

      let targetIds = [cid];
      if (comment.level === 1) {
        const children = await cRepo.find({
          select: ['id'],
          where: { rootCommentId: cid }
        });
        targetIds = [cid, ...children.map((c) => String(c.id))];
      }

      await likeRepo.delete({ commentId: In(targetIds) });
      const softRes = await cRepo.softDelete({ id: In(targetIds) });
      const deletedCount = softRes.affected ?? 0;

      if (deletedCount > 0) {
        await manager
          .createQueryBuilder()
          .update(ArticleEntity)
          .set({ commentCount: () => `GREATEST(comment_count - ${Number(deletedCount)}, 0)` })
          .where('id = :aid', { aid: String(comment.articleId) })
          .execute();
      }

      if (comment.level === 2 && comment.rootCommentId) {
        await manager
          .createQueryBuilder()
          .update(CommentEntity)
          .set({ replyCount: () => 'GREATEST(reply_count - 1, 0)' })
          .where('id = :rid', { rid: String(comment.rootCommentId) })
          .execute();
      }

      return deletedCount;
    });

    return { commentId: cid, removedCount: removedTotal };
  }

  /**
   * 后台分页查询全部评论（支持关键词、文章 ID、显示状态与置顶筛选）
   */
  public async listAdminComments(query: AdminListCommentsQueryDto = {}) {
    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination(
      { pageNum: query.pageNum, pageSize: query.pageSize },
      { defaultSize: 15, maxSize: 100 }
    );

    const qb = this.commentRepo
      .createQueryBuilder('c')
      .leftJoin('c.user', 'user')
      .addSelect(['user.id', 'user.username', 'user.avatar'])
      .leftJoin('c.article', 'article')
      .addSelect(['article.id', 'article.title', 'article.userId']);

    if (query.keyword && query.keyword.trim()) {
      qb.andWhere('c.content ILIKE :kw', { kw: buildContainsLikePattern(query.keyword) });
    }
    if (query.articleId && query.articleId !== '0') {
      qb.andWhere('c.article_id = :aid', { aid: String(query.articleId) });
    }
    if (query.status !== undefined) {
      qb.andWhere('c.status = :status', { status: Number(query.status) });
    }
    if (query.isTop !== undefined && query.isTop !== '') {
      const topBool = query.isTop === true || query.isTop === 'true';
      qb.andWhere('c.is_top = :topBool', { topBool });
    }

    qb.orderBy('c.isTop', 'DESC')
      .addOrderBy('c.createdAt', 'DESC')
      .addOrderBy('c.id', 'DESC')
      .skip(offset)
      .take(limit);

    const [rows, count] = await qb.getManyAndCount();
    const list = rows.map((row) => ({
      id: String(row.id),
      articleId: String(row.articleId),
      articleTitle: row.article?.title || '-',
      userId: row.userId ? String(row.userId) : null,
      username: row.user?.username || '匿名用户',
      avatar: row.user?.avatar || '',
      level: row.level,
      rootCommentId: row.rootCommentId ? String(row.rootCommentId) : null,
      content: row.content,
      isTop: Boolean(row.isTop),
      likeCount: Number(row.likeCount || 0),
      replyCount: Number(row.replyCount || 0),
      status: Number(row.status ?? 1),
      createdAt: row.createdAt
    }));

    return { list, total: count, pageNum: safePage, pageSize: safeSize };
  }

  /**
   * 后台切换评论显示 / 隐藏状态
   */
  public async updateCommentStatus(commentId: EntityId, status: number) {
    const cid = String(commentId);
    const res = await this.commentRepo.update({ id: cid }, { status: Number(status) });
    if ((res.affected ?? 0) === 0) throw AppError.notFound('评论不存在');
    return { commentId: cid, status: Number(status) };
  }

  /**
   * 上传评论附图至 GitHub 图床（单张 <= 3MB）
   */
  public async uploadCommentImage(
    imageFile: NormalizedUploadedFile | undefined,
    uploadedFilepaths: readonly string[]
  ): Promise<{ url: string }> {
    if (!imageFile) {
      throw AppError.badRequest('请选择要上传的评论图片');
    }

    try {
      const buffer = await fs.promises.readFile(imageFile.filepath);
      const { cdnUrl } = await this.storageService.uploadImageToGitHub(
        buffer,
        imageFile.mimetype,
        'comment'
      );
      if (!cdnUrl) throw new Error('Empty cdnUrl');
      return { url: cdnUrl };
    } catch (err: unknown) {
      if (err instanceof AppError) throw err;
      this.logger.error(
        { err: err instanceof Error ? err.message : String(err) },
        'upload_comment_image_failed'
      );
      throw AppError.upstream('评论图片上传服务暂不可用，请稍后重试');
    } finally {
      clearCacheFiles(uploadedFilepaths, 5000);
    }
  }
}

@Controller()
export class CommentController {
  constructor(private readonly commentService: CommentService) {}

  @Post('uploads/comment-images')
  @RateLimit({ prefix: 'rl:comment:image_upload', windowSeconds: 60, max: 20 })
  @UploadFiles({ image: { type: COMMENT_IMAGE_MIME_WHITELIST, require: true, multiple: false } }, 3)
  @ResponseMessage('评论图片上传成功')
  public async uploadCommentImage(@Req() req: RequestWithUploadedFiles) {
    const targetFile = req.uploadedFiles?.image as NormalizedUploadedFile | undefined;
    return this.commentService.uploadCommentImage(targetFile, req.uploadedFilepaths || []);
  }

  @OptionalAuth()
  @Get('articles/:articleId/comments')
  @ResponseMessage('获取文章评论成功')
  public async listArticleComments(
    @Param('articleId', new SnowflakeIdPipe('文章 ID')) articleId: EntityId,
    @Query() query: ListArticleCommentsQueryDto,
    @CurrentUser('userId') userId?: EntityId | null
  ) {
    return this.commentService.listArticleComments(articleId, query, userId ?? null);
  }

  @OptionalAuth()
  @Get('comments/:id/replies')
  @ResponseMessage('获取子评论列表成功')
  public async listReplies(
    @Param('id', new SnowflakeIdPipe('评论 ID')) id: EntityId,
    @Query() query: ListCommentRepliesQueryDto,
    @CurrentUser('userId') userId?: EntityId | null
  ) {
    return this.commentService.listCommentReplies(id, query, userId ?? null);
  }

  @Post('articles/:articleId/comments')
  @RateLimit({ prefix: 'rl:comment:post', windowSeconds: 60, max: 15 })
  @ResponseMessage('评论发表成功')
  public async create(
    @Param('articleId', new SnowflakeIdPipe('文章 ID')) articleId: EntityId,
    @Body() dto: CreateCommentDto,
    @CurrentUser() user: AuthUserClaims
  ) {
    return this.commentService.createComment(articleId, dto, user);
  }

  @Post('comments/:id/like')
  @ResponseMessage('点赞成功')
  public async like(
    @Param('id', new SnowflakeIdPipe('评论 ID')) id: EntityId,
    @CurrentUser() user: AuthUserClaims
  ) {
    return this.commentService.toggleLike(id, user, 'like');
  }

  @Delete('comments/:id/like')
  @ResponseMessage('已取消点赞')
  public async unlike(
    @Param('id', new SnowflakeIdPipe('评论 ID')) id: EntityId,
    @CurrentUser() user: AuthUserClaims
  ) {
    return this.commentService.toggleLike(id, user, 'unlike');
  }

  @Patch('comments/:id/pin')
  @AuditLog({
    module: 'comment',
    action: 'pin',
    targetType: 'comment',
    description: '置顶/取消置顶评论'
  })
  public async pin(
    @Param('id', new SnowflakeIdPipe('评论 ID')) id: EntityId,
    @Body() dto: PinCommentDto,
    @CurrentUser() user: AuthUserClaims
  ) {
    const res = await this.commentService.pinComment(id, dto.isTop, user);
    return withDynamicMessage(res, dto.isTop ? '评论已置顶' : '已取消置顶');
  }

  @Delete('comments/:id')
  @AuditLog({
    module: 'comment',
    action: 'delete',
    targetType: 'comment',
    description: '删除评论'
  })
  @ResponseMessage('评论已删除')
  public async remove(
    @Param('id', new SnowflakeIdPipe('评论 ID')) id: EntityId,
    @CurrentUser() user: AuthUserClaims
  ) {
    return this.commentService.deleteComment(id, user);
  }

  @Get('admin/comments')
  @Permissions('admin:comments')
  @ResponseMessage('获取评论管理列表成功')
  public async adminList(@Query() query: AdminListCommentsQueryDto) {
    return this.commentService.listAdminComments(query);
  }

  @Patch('admin/comments/:id/status')
  @Permissions('admin:comments')
  @AuditLog({
    module: 'comment',
    action: 'toggle_status',
    targetType: 'comment',
    description: '隐藏/恢复评论'
  })
  public async adminUpdateStatus(
    @Param('id', new SnowflakeIdPipe('评论 ID')) id: EntityId,
    @Body() dto: AdminUpdateCommentStatusDto
  ) {
    const res = await this.commentService.updateCommentStatus(id, dto.status);
    return withDynamicMessage(res, Number(dto.status) === 1 ? '评论已恢复显示' : '评论已隐藏');
  }
}

@Module({
  controllers: [CommentController],
  providers: [CommentService],
  exports: [CommentService]
})
export class CommentModule {}
