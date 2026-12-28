/**
 * @fileoverview 文章核心领域服务（ArticleService）
 * @description
 *   高并发与大数据量读性能优化设计：
 *   1. **两步延迟关联分页（Deferred Join）**：后台分页第 1 步仅检索目标页主键 `id` 并行统计 `total`，
 *      第 2 步按最多 100 个主键精准回表加载分类、标签与作者信息，**全程物理剔除 `TEXT content` 大字段**，杜绝列表 I/O 抖动；
 *   2. **参数化 `EXISTS` 标签过滤**：避免多对多 `JOIN article_tags` 导致文章行数膨胀与分页条数失真；
 *   3. **Keyset 游标滚动（`limit + 1`）**：前台无限滚动采用 `(created_at, id)` 或 `(view_count, id)` 复合索引游标，零 `OFFSET` 深翻页损耗；
 *   4. **SQL 原子计数器**：浏览量上报与收藏计数增减全部走 PostgreSQL 行内原子表达式 `GREATEST(favorite_count - 1, 0)`，根绝并发读改写丢数；
 *   5. **逻辑外键事务级联（ADR-003）**：删除文章在 `TransactionService` 中原子清理 `article_tags`、`favorites`、`comments` 并置空 `notifications.article_id`。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import archiver from 'archiver';
import { Brackets, In, Not, type EntityManager, type Repository } from 'typeorm';
import {
  NOTIFICATION_TARGET_TYPE,
  NOTIFICATION_TYPE
} from '../../common/constants/notification.constants';
import { AppError } from '../../common/errors/app.error';
import { DomainEventBus } from '../../common/events/domain-event-bus.service';
import type { NormalizedUploadedFile } from '../../common/interceptors/file-upload.helper';
import { AppLoggerService } from '../../common/logger/app-logger.service';
import { isValidEntityId } from '../../common/snowflake/id-generator';
import type {
  AuthUserClaims,
  CursorPaginatedResult,
  EntityId,
  PaginatedResult
} from '../../common/types';
import { clearCacheFiles, decodeFile, yyyymmddToDate } from '../../common/utils/file.util';
import {
  buildContainsLikePattern,
  buildCursorResult,
  parseCursorLimit,
  parsePagination
} from '../../common/utils/pagination.util';
import {
  ArticleEntity,
  ArticleTagEntity,
  CommentEntity,
  FavoriteEntity,
  NotificationEntity
} from '../../database/entities';
import { TransactionService } from '../../database/transaction.service';
import { ArticleCryptoService } from '../../infra/article-crypto.service';
import { StorageService, type ImageStorageBucket } from '../../infra/storage.service';
import { SiteSettingService } from '../site-setting/site-setting.module';
import type {
  CreateArticleDto,
  ImportArticleDto,
  ReviewArticleDto,
  UpdateArticleDto
} from './dto/article.dto';

/** 文章列表查询安全列投影（显式剔除大体积 `content` 正文字段） */
const ARTICLE_LIST_SELECT_COLUMNS: (keyof ArticleEntity)[] = [
  'id',
  'userId',
  'categoryId',
  'title',
  'summary',
  'coverImage',
  'status',
  'reviewRemark',
  'reviewedBy',
  'reviewedAt',
  'isTop',
  'publishedAt',
  'wordCount',
  'viewCount',
  'favoriteCount',
  'commentCount',
  'createdAt',
  'updatedAt'
];

/**
 * 纯函数：统计 Markdown 正文有效非空白字数（供前端阅读时长估算）
 */
export function countMarkdownWords(content = ''): number {
  if (typeof content !== 'string') return 0;
  return content.replace(/\s+/g, '').length;
}

/**
 * 纯函数：清洗导出文件名或分类目录名，彻底阻断 `../` 路径穿越与非法系统字符
 */
export function sanitizePathSegment(rawName: unknown, fallback = 'untitled'): string {
  const cleaned = String(rawName || '')
    .replace(/\.\./g, '')
    .replace(/[/\\:*?"<>|]/g, '')
    .replace(/\p{Cc}/gu, '')
    .replace(/\s+/g, '_')
    .replace(/^\.+/, '')
    .trim()
    .slice(0, 120);

  return cleaned || fallback;
}

function allocateUniqueMdFileName(
  usedNames: Set<string>,
  title: string,
  articleId: string
): string {
  const base = sanitizePathSegment(title, `article_${articleId}`);
  let candidate = `${base}.md`;
  let suffix = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    candidate = `${base}_${suffix}.md`;
    suffix += 1;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
}

function createZipArchive(sourceDir: string, targetZipPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const output = fs.createWriteStream(targetZipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    output.on('close', () => resolve());
    output.on('error', reject);
    archive.on('error', reject);

    archive.pipe(output);
    archive.directory(sourceDir, false);
    archive.finalize().catch(reject);
  });
}

@Injectable()
export class ArticleService {
  constructor(
    @InjectRepository(ArticleEntity)
    private readonly articleRepo: Repository<ArticleEntity>,
    @InjectRepository(FavoriteEntity)
    private readonly favoriteRepo: Repository<FavoriteEntity>,
    private readonly transactionService: TransactionService,
    private readonly siteSettingService: SiteSettingService,
    private readonly storageService: StorageService,
    private readonly articleCryptoService: ArticleCryptoService,
    private readonly eventBus: DomainEventBus,
    private readonly logger: AppLoggerService
  ) {}

  /**
   * 封装图床上传并统一将上游网络错误映射为 `50200 UPSTREAM_ERROR`
   */
  private async uploadToStorageOrThrow(
    filepath: string,
    mimetype: string,
    bucket: ImageStorageBucket
  ): Promise<string> {
    const buffer = await fs.promises.readFile(filepath);
    try {
      const { cdnUrl } = await this.storageService.uploadImageToGitHub(buffer, mimetype, bucket);
      if (!cdnUrl) throw new Error('Empty cdnUrl');
      return cdnUrl;
    } catch (err: unknown) {
      this.logger.error(
        { err: err instanceof Error ? err.message : String(err), bucket },
        'upload_image_upstream_failed'
      );
      throw AppError.upstream('图片上传服务暂不可用，请稍后重试');
    }
  }

  /**
   * 在同一事务内全量同步文章与标签的多对多关联（`article_tags`）
   */
  private async replaceArticleTags(
    articleId: EntityId,
    tagIds: readonly EntityId[],
    manager: EntityManager
  ): Promise<void> {
    const repo = manager.getRepository(ArticleTagEntity);
    const aid = String(articleId);
    await repo.delete({ articleId: aid });

    const uniqueTags = Array.from(new Set((tagIds || []).map(String).filter(Boolean)));
    if (uniqueTags.length > 0) {
      await repo
        .createQueryBuilder()
        .insert()
        .into(ArticleTagEntity)
        .values(uniqueTags.map((tagId) => ({ articleId: aid, tagId })))
        .orIgnore()
        .execute();
    }
  }

  /**
   * 将文章实体标准化为前端兼容响应结构（确保所有雪花 ID 为字符串）
   */
  private normalizeArticleRow(
    row: ArticleEntity,
    excludeUpdatedAt = false
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {
      id: String(row.id),
      userId: row.userId ? String(row.userId) : null,
      categoryId: row.categoryId ? String(row.categoryId) : null,
      title: row.title,
      summary: row.summary,
      ...(row.content !== undefined ? { content: row.content } : {}),
      coverImage: row.coverImage ?? null,
      status: Number(row.status),
      reviewRemark: row.reviewRemark ?? null,
      reviewedBy: row.reviewedBy ? String(row.reviewedBy) : null,
      reviewedAt: row.reviewedAt ?? null,
      isTop: Boolean(row.isTop),
      publishedAt: row.publishedAt ?? null,
      wordCount: Number(row.wordCount || 0),
      viewCount: Number(row.viewCount || 0),
      favoriteCount: Number(row.favoriteCount || 0),
      commentCount: Number(row.commentCount || 0),
      createdAt: row.createdAt,
      ...(excludeUpdatedAt ? {} : { updatedAt: row.updatedAt }),
      tags: (row.tags || []).map((t) => ({ id: String(t.id), name: t.name })),
      category: row.category ? { id: String(row.category.id), name: row.category.name } : null,
      user: row.user
        ? {
            id: String(row.user.id),
            username: row.user.username,
            ...(row.user.avatar !== undefined ? { avatar: row.user.avatar } : {}),
            ...(row.user.deletedAt !== undefined ? { deletedAt: row.user.deletedAt } : {})
          }
        : null
    };
    return result;
  }

  /**
   * 查询单篇文章归属快照
   */
  public async getArticleOwnerById(id: EntityId, manager?: EntityManager) {
    const repo = manager ? manager.getRepository(ArticleEntity) : this.articleRepo;
    return repo.findOne({
      select: ['id', 'userId', 'coverImage', 'status', 'publishedAt'],
      where: { id: String(id) }
    });
  }

  /**
   * 批量查询文章归属者（用于删除前校验普通管理员归属权）
   */
  public async findArticlesOwners(ids: readonly EntityId[], manager?: EntityManager) {
    const repo = manager ? manager.getRepository(ArticleEntity) : this.articleRepo;
    return repo.find({
      select: ['id', 'userId'],
      where: { id: In(ids.map(String)) }
    });
  }

  /**
   * 检查同一作者名下是否存在同名文章
   */
  public async hasDuplicateTitle(params: {
    userId: EntityId;
    title: string;
    excludeId?: EntityId;
  }): Promise<boolean> {
    const dup = await this.articleRepo.findOne({
      select: ['id'],
      where: {
        userId: String(params.userId),
        title: params.title,
        ...(params.excludeId ? { id: Not(String(params.excludeId)) } : {})
      }
    });
    return Boolean(dup);
  }

  /**
   * 高性能两步延迟关联分页查询文章列表（全程禁查 `TEXT content`）
   */
  public async findArticle(params: {
    categoryId?: string;
    keyword?: string;
    tagId?: string;
    publishTimeRange?: string;
    userId?: EntityId;
    username?: string;
    status?: number | string;
    isTop?: boolean;
    sort?: 'new' | 'hot';
    pageNum?: number | string;
    pageSize?: number | string;
  }): Promise<PaginatedResult<Record<string, unknown>>> {
    const pagination = parsePagination({ pageNum: params.pageNum, pageSize: params.pageSize });
    const sort = params.sort || 'new';

    const baseQb = this.articleRepo.createQueryBuilder('article').withDeleted();

    if (params.username && params.username.trim()) {
      baseQb.innerJoin('article.user', 'authorFilter', 'authorFilter.username ILIKE :authorKw', {
        authorKw: buildContainsLikePattern(params.username)
      });
    }

    if (params.userId) {
      baseQb.andWhere('article.user_id = :userId', { userId: String(params.userId) });
    }
    if (params.status !== undefined && params.status !== '') {
      baseQb.andWhere('article.status = :status', { status: Number(params.status) });
    }
    if (params.isTop !== undefined) {
      baseQb.andWhere('article.is_top = :isTop', { isTop: Boolean(params.isTop) });
    }

    if (params.keyword && params.keyword.trim()) {
      const kw = buildContainsLikePattern(params.keyword);
      baseQb.andWhere(
        new Brackets((qb) => {
          qb.where('article.title ILIKE :kw', { kw }).orWhere('article.summary ILIKE :kw', { kw });
        })
      );
    }

    if (params.categoryId !== undefined && params.categoryId !== null && params.categoryId !== '') {
      if (String(params.categoryId) === '0') {
        baseQb.andWhere('article.category_id IS NULL');
      } else {
        baseQb.andWhere('article.category_id = :categoryId', {
          categoryId: String(params.categoryId)
        });
      }
    }

    if (params.publishTimeRange) {
      const [start, end] = String(params.publishTimeRange).split(',');
      if (start && start.trim()) {
        baseQb.andWhere('article.created_at >= :startAt', {
          startAt: yyyymmddToDate(start.trim(), false)
        });
      }
      if (end && end.trim()) {
        baseQb.andWhere('article.created_at <= :endAt', {
          endAt: yyyymmddToDate(end.trim(), true)
        });
      }
    }

    if (params.tagId && isValidEntityId(params.tagId)) {
      baseQb.andWhere(
        'EXISTS (SELECT 1 FROM article_tags at WHERE at.article_id = article.id AND at.tag_id = :filterTagId)',
        { filterTagId: String(params.tagId) }
      );
    }

    const totalTask = baseQb.clone().getCount();

    const idQb = baseQb.clone().select(['article.id']);
    if (sort === 'hot') {
      idQb.orderBy('article.viewCount', 'DESC').addOrderBy('article.id', 'DESC');
    } else {
      idQb
        .orderBy('article.isTop', 'DESC')
        .addOrderBy('article.createdAt', 'DESC')
        .addOrderBy('article.id', 'DESC');
    }
    idQb.skip(pagination.offset).take(pagination.limit);

    const [idRows, total] = await Promise.all([idQb.getMany(), totalTask]);
    const articleIds = idRows.map((row) => String(row.id));

    if (articleIds.length === 0) {
      return {
        list: [],
        total,
        pageNum: pagination.pageNum,
        pageSize: pagination.pageSize
      };
    }

    // 第 2 步：按精准 ID 集合加载元数据（排除大字段 content）
    const detailQb = this.articleRepo
      .createQueryBuilder('article')
      .withDeleted()
      .select(ARTICLE_LIST_SELECT_COLUMNS.map((col) => `article.${col}`))
      .leftJoin('article.tags', 'tags')
      .addSelect(['tags.id', 'tags.name'])
      .leftJoin('article.category', 'category')
      .addSelect(['category.id', 'category.name'])
      .leftJoin('article.user', 'user')
      .addSelect(['user.id', 'user.username', 'user.deletedAt'])
      .where('article.id IN (:...articleIds)', { articleIds });

    if (sort === 'hot') {
      detailQb.orderBy('article.viewCount', 'DESC').addOrderBy('article.id', 'DESC');
    } else {
      detailQb
        .orderBy('article.isTop', 'DESC')
        .addOrderBy('article.createdAt', 'DESC')
        .addOrderBy('article.id', 'DESC');
    }

    const rows = await detailQb.getMany();
    return {
      list: rows.map((row) => this.normalizeArticleRow(row)),
      total,
      pageNum: pagination.pageNum,
      pageSize: pagination.pageSize
    };
  }

  /**
   * 前台公开文章 Keyset 游标滚动查询（仅查已发布 `status = 1`，`limit + 1` 零 `COUNT` 探测）
   */
  public async loadMoreArticle(params: {
    keyword?: string;
    tagId?: string;
    categoryId?: string;
    lastId?: string;
    lastSortValue?: string;
    limit?: number | string;
    sort?: 'new' | 'hot';
  }): Promise<CursorPaginatedResult<Record<string, unknown>>> {
    const safeLimit = parseCursorLimit(params.limit, 20);
    const sort = params.sort || 'new';

    const idQb = this.articleRepo
      .createQueryBuilder('article')
      .select(['article.id', 'article.createdAt', 'article.viewCount'])
      .where('article.status = 1');

    if (params.keyword && params.keyword.trim()) {
      const kw = buildContainsLikePattern(params.keyword);
      idQb.andWhere(
        new Brackets((qb) => {
          qb.where('article.title ILIKE :kw', { kw }).orWhere('article.summary ILIKE :kw', { kw });
        })
      );
    }

    if (params.categoryId && isValidEntityId(params.categoryId)) {
      idQb.andWhere('article.category_id = :categoryId', {
        categoryId: String(params.categoryId)
      });
    }

    if (params.lastId && params.lastSortValue !== undefined && params.lastSortValue !== '') {
      if (!isValidEntityId(params.lastId)) {
        throw AppError.badRequest('游标参数 lastId 格式不合法');
      }
      if (sort === 'new') {
        const cursorDate = new Date(params.lastSortValue);
        if (Number.isNaN(cursorDate.getTime())) {
          throw AppError.badRequest('游标时间参数 lastSortValue 格式不合法');
        }
        idQb.andWhere(
          new Brackets((qb) => {
            qb.where('article.created_at < :cursorDate', { cursorDate }).orWhere(
              '(article.created_at = :cursorDate AND article.id < :lastId)',
              { cursorDate, lastId: String(params.lastId) }
            );
          })
        );
      } else {
        const cursorViews = Number.parseInt(String(params.lastSortValue), 10);
        if (!Number.isFinite(cursorViews) || cursorViews < 0) {
          throw AppError.badRequest('游标热度参数 lastSortValue 格式不合法');
        }
        idQb.andWhere(
          new Brackets((qb) => {
            qb.where('article.view_count < :cursorViews', { cursorViews }).orWhere(
              '(article.view_count = :cursorViews AND article.id < :lastId)',
              { cursorViews, lastId: String(params.lastId) }
            );
          })
        );
      }
    }

    if (params.tagId) {
      const parsedTagIds = String(params.tagId)
        .split(',')
        .map((v) => v.trim())
        .filter(isValidEntityId);
      if (parsedTagIds.length > 0) {
        idQb.andWhere(
          'EXISTS (SELECT 1 FROM article_tags at WHERE at.article_id = article.id AND at.tag_id IN (:...tagIds))',
          { tagIds: parsedTagIds }
        );
      }
    }

    if (sort === 'hot') {
      idQb.orderBy('article.viewCount', 'DESC').addOrderBy('article.id', 'DESC');
    } else {
      idQb.orderBy('article.createdAt', 'DESC').addOrderBy('article.id', 'DESC');
    }
    idQb.take(safeLimit + 1);

    const idRows = await idQb.getMany();
    if (idRows.length === 0) {
      return { list: [], nextCursor: null, hasMore: false };
    }

    const targetIds = idRows.map((r) => String(r.id));
    const detailQb = this.articleRepo
      .createQueryBuilder('article')
      .select(
        ARTICLE_LIST_SELECT_COLUMNS.filter((c) => c !== 'updatedAt').map((col) => `article.${col}`)
      )
      .leftJoin('article.tags', 'tags')
      .addSelect(['tags.id', 'tags.name'])
      .leftJoin('article.category', 'category')
      .addSelect(['category.id', 'category.name'])
      .leftJoin('article.user', 'user')
      .addSelect(['user.id', 'user.username'])
      .where('article.id IN (:...targetIds)', { targetIds });

    if (sort === 'hot') {
      detailQb.orderBy('article.viewCount', 'DESC').addOrderBy('article.id', 'DESC');
    } else {
      detailQb.orderBy('article.createdAt', 'DESC').addOrderBy('article.id', 'DESC');
    }

    const rows = await detailQb.getMany();
    const plainRows = rows.map((row) => this.normalizeArticleRow(row, true));

    return buildCursorResult(plainRows, safeLimit, (lastRecord) => ({
      lastId: String(lastRecord.id),
      lastSortValue: sort === 'new' ? lastRecord.createdAt : lastRecord.viewCount
    }));
  }

  /**
   * 查询单篇文章完整数据（非发布态文章仅原作者或超管可访问）
   */
  public async findOneArticle(
    id: EntityId,
    viewerUserId: EntityId | null = null,
    viewerRole: number | null = null
  ): Promise<Record<string, unknown> | null> {
    const aid = String(id);
    const [row, favRecords] = await Promise.all([
      this.articleRepo
        .createQueryBuilder('article')
        .leftJoin('article.tags', 'tags')
        .addSelect(['tags.id', 'tags.name'])
        .leftJoin('article.category', 'category')
        .addSelect(['category.id', 'category.name'])
        .leftJoin('article.user', 'user')
        .addSelect(['user.id', 'user.username', 'user.avatar'])
        .where('article.id = :aid', { aid })
        .getOne(),
      viewerUserId
        ? this.favoriteRepo.find({
            select: ['id'],
            where: { articleId: aid, userId: String(viewerUserId) }
          })
        : Promise.resolve(null)
    ]);

    if (!row) return null;

    if (
      row.status !== 1 &&
      viewerRole !== 1 &&
      String(viewerUserId || '') !== String(row.userId || '')
    ) {
      return null;
    }

    const plain = this.normalizeArticleRow(row, true);
    if (favRecords) {
      plain.favorites = favRecords.map((f) => ({ id: String(f.id) }));
    }
    return plain;
  }

  /**
   * 前台获取单篇文章详情（将明文 `content` 替换为每请求随机密钥派生的 AES-256-GCM 密文信封）
   */
  public async getProtectedArticleDetail(
    id: EntityId,
    viewerUserId: EntityId | null,
    viewerRole: number
  ) {
    const article = await this.findOneArticle(id, viewerUserId, viewerRole);
    if (!article) throw AppError.notFound('文章不存在或无权访问');

    const rawContent = typeof article.content === 'string' ? article.content : '';
    const { content: _removedContent, ...safeMeta } = article;
    const contentProtected = this.articleCryptoService.sealArticleContent(String(id), rawContent);

    return { ...safeMeta, contentProtected };
  }

  /**
   * 后台获取文章原始 Markdown 源码（强制校验作者归属权或超管身份）
   */
  public async getArticleSourceForAdmin(id: EntityId, operator: AuthUserClaims) {
    const currentUserId = String(operator.userId);
    const currentRole = Number(operator.role);
    const res = await this.findOneArticle(id, currentUserId, currentRole);
    if (!res) throw AppError.notFound('文章不存在或无权访问');

    if (currentRole !== 1 && String(res.userId) !== currentUserId) {
      throw AppError.forbidden('仅文章作者或超级管理员可获取原始 Markdown 源码');
    }
    return res;
  }

  /**
   * PostgreSQL 行内原子递增已发布文章浏览量
   */
  public async reportArticleView(id: EntityId): Promise<null> {
    const res = await this.articleRepo
      .createQueryBuilder()
      .update(ArticleEntity)
      .set({ viewCount: () => 'view_count + 1' })
      .where('id = :id AND status = 1', { id: String(id) })
      .execute();

    if ((res.affected ?? 0) === 0) {
      throw AppError.notFound('文章不存在');
    }
    return null;
  }

  /**
   * 在线编辑器发布/保存文章（图床上传置于事务外，非超管开启审核时自动进入 `status = 3`）
   */
  public async createFromContent(
    operator: AuthUserClaims,
    dto: CreateArticleDto,
    coverFile: NormalizedUploadedFile | undefined,
    uploadedFilepaths: readonly string[]
  ): Promise<{ id: EntityId; status: number; message: string }> {
    const userId = String(operator.userId);
    let coverImage = '';

    try {
      const duplicate = await this.hasDuplicateTitle({ userId, title: dto.title });
      if (duplicate) throw AppError.conflict('文章标题已存在');

      if (coverFile) {
        coverImage = await this.uploadToStorageOrThrow(
          coverFile.filepath,
          coverFile.mimetype,
          'cover'
        );
      }

      const role = Number(operator.role);
      const reviewEnabled = await this.siteSettingService.isArticleReviewEnabled();
      const requestedStatus = dto.status !== undefined ? Number(dto.status) : 1;
      const finalStatus =
        role === 1 ? requestedStatus : requestedStatus === 0 ? 0 : reviewEnabled ? 3 : 1;

      const created = await this.transactionService.runInTransaction(async (manager) => {
        const repo = manager.getRepository(ArticleEntity);
        const entity = repo.create({
          userId,
          categoryId: String(dto.categoryId),
          title: dto.title,
          summary: dto.summary,
          content: dto.content,
          coverImage: coverImage || null,
          status: finalStatus,
          isTop: role === 1 ? Boolean(dto.isTop) : false,
          publishedAt: finalStatus === 1 ? new Date() : null,
          wordCount: countMarkdownWords(dto.content)
        });
        const saved = await repo.save(entity);
        await this.replaceArticleTags(saved.id, dto.tagIds, manager);
        return saved;
      });

      return {
        id: String(created.id),
        status: finalStatus,
        message:
          finalStatus === 3 ? '文章已提交审核，待超级管理员审核通过后将展示在前台' : '文章发布成功'
      };
    } catch (err: unknown) {
      if (coverImage) {
        this.storageService.cleanupGitHubImageSafely(coverImage, 'rollback_publish_cover');
      }
      throw err;
    } finally {
      clearCacheFiles(uploadedFilepaths, 5000);
    }
  }

  /**
   * 导入 Markdown 文件创建文章
   */
  public async createFromMarkdownFile(
    operator: AuthUserClaims,
    dto: ImportArticleDto,
    mdFile: NormalizedUploadedFile | undefined,
    coverFile: NormalizedUploadedFile | undefined,
    uploadedFilepaths: readonly string[]
  ): Promise<{ id: EntityId; status: number; message: string }> {
    if (!mdFile) throw AppError.badRequest('file 字段是必传参数');
    const userId = String(operator.userId);
    let coverImage = '';

    try {
      const duplicate = await this.hasDuplicateTitle({ userId, title: dto.title });
      if (duplicate) throw AppError.conflict('文章标题已存在');

      if (coverFile) {
        coverImage = await this.uploadToStorageOrThrow(
          coverFile.filepath,
          coverFile.mimetype,
          'cover'
        );
      }

      const rawMarkdown = await fs.promises.readFile(mdFile.filepath, 'utf8');
      const { content } = decodeFile(rawMarkdown);

      const role = Number(operator.role);
      const reviewEnabled = await this.siteSettingService.isArticleReviewEnabled();
      const requestedStatus = dto.status !== undefined ? Number(dto.status) : 1;
      const finalStatus =
        role === 1 ? requestedStatus : requestedStatus === 0 ? 0 : reviewEnabled ? 3 : 1;

      const created = await this.transactionService.runInTransaction(async (manager) => {
        const repo = manager.getRepository(ArticleEntity);
        const entity = repo.create({
          userId,
          categoryId: String(dto.categoryId),
          title: dto.title,
          summary: dto.summary,
          content,
          coverImage: coverImage || null,
          status: finalStatus,
          isTop: role === 1 ? Boolean(dto.isTop) : false,
          publishedAt: finalStatus === 1 ? new Date() : null,
          wordCount: countMarkdownWords(content)
        });
        const saved = await repo.save(entity);
        await this.replaceArticleTags(saved.id, dto.tagIds, manager);
        return saved;
      });

      return {
        id: String(created.id),
        status: finalStatus,
        message: finalStatus === 3 ? '文章已导入并提交审核，审核通过后将在前台展示' : '文章导入成功'
      };
    } catch (err: unknown) {
      if (coverImage) {
        this.storageService.cleanupGitHubImageSafely(coverImage, 'rollback_import_cover');
      }
      throw err;
    } finally {
      clearCacheFiles(uploadedFilepaths, 5000);
    }
  }

  /**
   * 编辑更新文章（先验权与查重 -> 事务外传封面 -> 事务内更新并重绑标签 -> 提交后异步清旧封面）
   */
  public async updateArticleById(
    id: EntityId,
    operator: AuthUserClaims,
    dto: UpdateArticleDto,
    coverFile: NormalizedUploadedFile | undefined,
    uploadedFilepaths: readonly string[]
  ): Promise<{ status: number | undefined; message: string }> {
    const aid = String(id);
    const userId = String(operator.userId);
    const role = Number(operator.role);
    let coverImage = '';

    try {
      const existing = await this.getArticleOwnerById(aid);
      if (!existing) throw AppError.notFound('文章不存在');
      if (role !== 1 && String(existing.userId) !== userId) {
        throw AppError.forbidden();
      }

      if (existing.userId) {
        const duplicate = await this.hasDuplicateTitle({
          userId: existing.userId,
          title: dto.title,
          excludeId: aid
        });
        if (duplicate) throw AppError.conflict('文章标题已存在');
      }

      if (coverFile) {
        coverImage = await this.uploadToStorageOrThrow(
          coverFile.filepath,
          coverFile.mimetype,
          'cover'
        );
      }

      const reviewEnabled = await this.siteSettingService.isArticleReviewEnabled();
      const requestedStatus = dto.status !== undefined ? Number(dto.status) : undefined;
      let resolvedStatus = requestedStatus;
      let clearReviewMeta = false;
      if (role !== 1) {
        if (requestedStatus === 0) {
          resolvedStatus = 0;
        } else if (reviewEnabled) {
          resolvedStatus = 3;
          clearReviewMeta = true;
        } else {
          resolvedStatus = 1;
          clearReviewMeta = true;
        }
      }

      const oldCoverImage = existing.coverImage || '';

      await this.transactionService.runInTransaction(async (manager) => {
        const repo = manager.getRepository(ArticleEntity);
        const patch: Partial<ArticleEntity> = {
          categoryId: String(dto.categoryId),
          title: dto.title,
          summary: dto.summary
        };

        if (dto.content !== undefined) {
          patch.content = dto.content;
          patch.wordCount = countMarkdownWords(dto.content);
        }
        if (coverImage) {
          patch.coverImage = coverImage;
        }
        if (resolvedStatus !== undefined) {
          patch.status = Number(resolvedStatus);
          if (Number(resolvedStatus) === 1 && !existing.publishedAt) {
            patch.publishedAt = new Date();
          }
        }
        if (clearReviewMeta) {
          patch.reviewRemark = null;
          patch.reviewedBy = null;
          patch.reviewedAt = null;
        }
        if (role === 1 && dto.isTop !== undefined) {
          patch.isTop = Boolean(dto.isTop);
        }

        await repo.update({ id: aid }, patch);
        await this.replaceArticleTags(aid, dto.tagIds, manager);
      });

      if (coverImage && oldCoverImage && oldCoverImage !== coverImage) {
        this.storageService.cleanupGitHubImageSafely(oldCoverImage, 'cleanup_old_cover');
      }

      return {
        status: resolvedStatus,
        message: resolvedStatus === 3 ? '文章已修改并重新提交审核' : '修改成功'
      };
    } catch (err: unknown) {
      if (coverImage) {
        this.storageService.cleanupGitHubImageSafely(coverImage, 'rollback_new_cover');
      }
      throw err;
    } finally {
      clearCacheFiles(uploadedFilepaths, 5000);
    }
  }

  /**
   * 单个或批量硬删除文章（事务内显式级联清理 `article_tags`、`favorites`、`comments` 并置空通知关联）
   */
  public async removeArticlesByIds(
    ids: readonly EntityId[],
    operator: AuthUserClaims
  ): Promise<null> {
    const normalizedIds = Array.from(new Set(ids.map(String)));
    const userId = String(operator.userId);
    const role = Number(operator.role);

    await this.transactionService.runInTransaction(async (manager) => {
      const owners = await this.findArticlesOwners(normalizedIds, manager);
      if (owners.length === 0) throw AppError.notFound('文章不存在');

      if (role !== 1) {
        const hasUnauthorized = owners.some((item) => String(item.userId) !== userId);
        if (hasUnauthorized || owners.length !== normalizedIds.length) {
          throw AppError.forbidden();
        }
      }

      await manager.getRepository(ArticleTagEntity).delete({ articleId: In(normalizedIds) });
      await manager.getRepository(FavoriteEntity).delete({ articleId: In(normalizedIds) });
      // comments 启用了软删除，文章物理删除时执行硬删除彻底清理关联评论
      await manager
        .createQueryBuilder()
        .delete()
        .from(CommentEntity)
        .where('article_id IN (:...ids)', { ids: normalizedIds })
        .execute();
      await manager
        .createQueryBuilder()
        .update(NotificationEntity)
        .set({ articleId: null })
        .where('article_id IN (:...ids)', { ids: normalizedIds })
        .execute();

      await manager.getRepository(ArticleEntity).delete({ id: In(normalizedIds) });
    });

    return null;
  }

  /**
   * 超级管理员审核文章（通过发布 / 驳回落库原因，并在提交后通过 `DomainEventBus` 异步发送站内通知）
   */
  public async reviewArticle(id: EntityId, dto: ReviewArticleDto, operator: AuthUserClaims) {
    const aid = String(id);
    const article = await this.articleRepo.findOne({
      select: ['id', 'userId', 'title', 'status', 'publishedAt'],
      where: { id: aid }
    });
    if (!article) throw AppError.notFound('文章不存在');

    const now = new Date();
    const isApprove = dto.action === 'approve';
    const nextStatus = isApprove ? 1 : 4;
    const trimmedRemark = String(dto.remark || '').trim() || null;

    await this.articleRepo.update(
      { id: aid },
      {
        status: nextStatus,
        reviewRemark: trimmedRemark,
        reviewedBy: String(operator.userId),
        reviewedAt: now,
        ...(isApprove && !article.publishedAt ? { publishedAt: now } : {})
      }
    );

    if (article.userId) {
      const titleText = isApprove
        ? `文章审核通过：《${article.title}》`
        : `文章审核未通过：《${article.title}》`;
      const contentText = isApprove
        ? trimmedRemark
          ? `你的文章已通过审核并正式发布。审核备注：${trimmedRemark}`
          : '你的文章已通过审核并正式发布，快去看看吧！'
        : `你的文章未通过审核，请修改后重新提交。驳回原因：${trimmedRemark || '内容不符合发布规范'}`;

      this.eventBus.emitAsync('notification.dispatch', {
        fromUserId: String(operator.userId),
        toUserId: String(article.userId),
        articleId: aid,
        type: NOTIFICATION_TYPE.SYSTEM_ANNOUNCEMENT,
        title: titleText,
        content: contentText,
        targetType: NOTIFICATION_TARGET_TYPE.ARTICLE,
        targetId: aid,
        extra: {
          reviewAction: dto.action,
          reviewRemark: trimmedRemark,
          articleTitle: article.title
        }
      });
    }

    return {
      id: aid,
      status: nextStatus,
      reviewRemark: trimmedRemark,
      reviewedBy: String(operator.userId),
      reviewedAt: now
    };
  }

  /**
   * 批量上传文章 Markdown 配图（单图 <= 10MB，异常回滚已上传图床图片）
   */
  public async uploadMarkdownImages(
    images: NormalizedUploadedFile | NormalizedUploadedFile[] | undefined,
    uploadedFilepaths: readonly string[]
  ): Promise<{ imageUrls: string[] }> {
    const imageList = Array.isArray(images) ? images : images ? [images] : [];
    const imageUrls: string[] = [];

    try {
      for (const image of imageList) {
        const cdnUrl = await this.uploadToStorageOrThrow(image.filepath, image.mimetype, 'md');
        imageUrls.push(cdnUrl);
      }
      return { imageUrls };
    } catch (err: unknown) {
      for (const url of imageUrls) {
        this.storageService.cleanupGitHubImageSafely(url, 'rollback_markdown_image');
      }
      throw err;
    } finally {
      clearCacheFiles(uploadedFilepaths, 5000);
    }
  }

  /**
   * 生成单篇 `.md` 或多篇分目录 `.zip` 导出文件供流式下载
   */
  public async prepareExportArchive(
    idsQuery: string | undefined,
    operator: AuthUserClaims
  ): Promise<{ tempDir: string; filePath: string; downloadFileName: string }> {
    const userId = String(operator.userId);
    const role = Number(operator.role);

    let articles: ArticleEntity[] = [];
    if (idsQuery && idsQuery.trim()) {
      const targetIds = idsQuery
        .split(',')
        .map((v) => v.trim())
        .filter(isValidEntityId);
      if (targetIds.length > 0) {
        articles = await this.articleRepo.find({
          where: role === 1 ? { id: In(targetIds) } : { id: In(targetIds), userId }
        });
      }
    } else {
      articles = await this.articleRepo.find({
        select: ['id', 'categoryId', 'title', 'summary', 'content'],
        where: { userId },
        relations: ['category']
      });
    }

    if (articles.length === 0) {
      throw AppError.notFound('没有可导出的文章');
    }

    const uuid = randomUUID().replace(/-/g, '_');
    const tempDir = path.join(os.tmpdir(), `article_exports_${uuid}_${userId}`);
    await fs.promises.mkdir(tempDir, { recursive: true });

    if (articles.length === 1) {
      const single = articles[0]!;
      const usedNames = new Set<string>();
      const safeFileName = allocateUniqueMdFileName(usedNames, single.title, String(single.id));
      const filePath = path.join(tempDir, safeFileName);
      await fs.promises.writeFile(filePath, single.content, 'utf8');
      return { tempDir, filePath, downloadFileName: safeFileName };
    }

    const zipName = 'mdFiles.zip';
    const mdRootDir = path.join(tempDir, 'mdFiles');
    await fs.promises.mkdir(mdRootDir, { recursive: true });

    if (idsQuery && idsQuery.trim()) {
      const usedNames = new Set<string>();
      for (const article of articles) {
        const fileName = allocateUniqueMdFileName(usedNames, article.title, String(article.id));
        await fs.promises.writeFile(path.join(mdRootDir, fileName), article.content, 'utf8');
      }
    } else {
      const usedByDir = new Map<string, Set<string>>();
      for (const article of articles) {
        const safeCategoryDir = sanitizePathSegment(
          article.category ? article.category.name : 'default',
          'default'
        );
        const categoryPath = path.join(mdRootDir, safeCategoryDir);
        let dirSet = usedByDir.get(safeCategoryDir);
        if (!dirSet) {
          dirSet = new Set<string>();
          usedByDir.set(safeCategoryDir, dirSet);
          await fs.promises.mkdir(categoryPath, { recursive: true });
        }
        const fileName = allocateUniqueMdFileName(dirSet, article.title, String(article.id));
        await fs.promises.writeFile(path.join(categoryPath, fileName), article.content, 'utf8');
      }
    }

    const zipPath = path.join(tempDir, zipName);
    await createZipArchive(mdRootDir, zipPath);
    return { tempDir, filePath: zipPath, downloadFileName: zipName };
  }

  // ======================== 跨模块导出接口（供 FavoriteService 复用） ========================

  /**
   * 校验并返回实际存在的文章 ID 列表
   */
  public async getExistingArticleIds(
    articleIds: readonly EntityId[],
    manager?: EntityManager
  ): Promise<Array<{ id: EntityId }>> {
    const repo = manager ? manager.getRepository(ArticleEntity) : this.articleRepo;
    const rows = await repo.find({
      select: ['id'],
      where: { id: In(articleIds.map(String)) }
    });
    return rows.map((row) => ({ id: String(row.id) }));
  }

  /**
   * 批量原子增减文章收藏计数（取消收藏采用 `GREATEST(favorite_count - 1, 0)` 防下溢）
   */
  public async updateArticleFavoriteCount(
    articleIds: readonly EntityId[],
    action: 'add' | 'remove',
    manager?: EntityManager
  ): Promise<boolean> {
    const repo = manager ? manager.getRepository(ArticleEntity) : this.articleRepo;
    const res = await repo
      .createQueryBuilder()
      .update(ArticleEntity)
      .set({
        favoriteCount: () =>
          action === 'add' ? 'favorite_count + 1' : 'GREATEST(favorite_count - 1, 0)'
      })
      .where('id IN (:...ids)', { ids: articleIds.map(String) })
      .execute();

    return (res.affected ?? 0) > 0;
  }

  /**
   * 批量获取文章标题与作者快照（供收藏通知异步投递使用）
   */
  public async findArticlesBriefByIds(
    articleIds: readonly EntityId[]
  ): Promise<Array<{ id: EntityId; title: string; userId: EntityId | null }>> {
    if (articleIds.length === 0) return [];
    const rows = await this.articleRepo.find({
      select: ['id', 'title', 'userId'],
      where: { id: In(articleIds.map(String)) }
    });
    return rows.map((row) => ({
      id: String(row.id),
      title: row.title,
      userId: row.userId ? String(row.userId) : null
    }));
  }
}
