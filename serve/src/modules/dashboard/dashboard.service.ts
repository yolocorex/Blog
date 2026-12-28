/**
 * @fileoverview 企业级后台仪表盘多维聚合统计服务（DashboardService）
 * @description
 *   PostgreSQL 16 高并发聚合设计：
 *   1. **Single-Flight 统计缓存**：60 秒 `CacheService.getOrSet` 合并并发看板刷新，杜绝多表 `GROUP BY` 冲击；
 *   2. **实时系统探针分离**：命中缓存时仍实时探测 PostgreSQL / Redis 延迟与 WebSocket 在线人数，兼顾性能与监控实时性；
 *   3. **原生 PG 时区对齐**：按日趋势与 84 天热力矩阵统一使用 `TO_CHAR(created_at AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM-DD')` 聚合。
 */
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, type Repository } from 'typeorm';
import type { EntityId } from '../../common/types';
import {
  AnnouncementEntity,
  ArticleEntity,
  CategoryEntity,
  CommentEntity,
  DmConversationEntity,
  DmMessageEntity,
  OperationLogEntity,
  RoleEntity,
  TagEntity,
  UserEntity,
  UserFollowEntity
} from '../../database/entities';
import { CacheService } from '../../database/redis/cache.service';
import { RedisService } from '../../database/redis/redis.service';
import { TransactionService } from '../../database/transaction.service';
import { RealtimeGatewayService } from '../../realtime/realtime.module';
import { SiteSettingService } from '../site-setting/site-setting.module';
import {
  buildRecentDates,
  calcDelta,
  normalizeScore,
  resolveDashboardOptions,
  type DashboardOperatorInfo,
  type DashboardQueryInput
} from './dashboard.metrics';

const DASHBOARD_CACHE_TTL_SECONDS = 60;
const HEATMAP_DAYS = 84;
const PG_TZ = 'Asia/Shanghai';

interface DayCountRow {
  day: string;
  cnt: string;
}

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(ArticleEntity)
    private readonly articleRepo: Repository<ArticleEntity>,
    @InjectRepository(CategoryEntity)
    private readonly categoryRepo: Repository<CategoryEntity>,
    @InjectRepository(TagEntity)
    private readonly tagRepo: Repository<TagEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    @InjectRepository(CommentEntity)
    private readonly commentRepo: Repository<CommentEntity>,
    @InjectRepository(AnnouncementEntity)
    private readonly announcementRepo: Repository<AnnouncementEntity>,
    @InjectRepository(UserFollowEntity)
    private readonly followRepo: Repository<UserFollowEntity>,
    @InjectRepository(DmConversationEntity)
    private readonly dmConvRepo: Repository<DmConversationEntity>,
    @InjectRepository(DmMessageEntity)
    private readonly dmMsgRepo: Repository<DmMessageEntity>,
    @InjectRepository(OperationLogEntity)
    private readonly opLogRepo: Repository<OperationLogEntity>,
    private readonly transactionService: TransactionService,
    private readonly redisService: RedisService,
    private readonly cacheService: CacheService,
    private readonly siteSettingService: SiteSettingService,
    private readonly realtimeGateway: RealtimeGatewayService
  ) {}

  /**
   * 实时采集 PostgreSQL、Redis、WebSocket 在线连接与 Node 进程内存快照
   */
  public async collectSystemHealth() {
    const [pgProbe, redisProbe] = await Promise.all([
      this.transactionService.checkHealth(2500),
      this.redisService.checkHealth(2000)
    ]);

    let articleReviewEnabled = true;
    try {
      const siteConfig = await this.siteSettingService.getPublicSiteConfig();
      articleReviewEnabled = Boolean(siteConfig?.articleReviewEnabled);
    } catch {
      // 降级保持默认开启
    }

    const wsStats = this.realtimeGateway.getOnlineStats();
    const mem = process.memoryUsage();

    return {
      dbStatus: pgProbe.status === 'UP' ? 'ok' : 'error',
      dbLatencyMs: pgProbe.status === 'UP' ? pgProbe.latencyMs : -1,
      redisStatus: redisProbe.status === 'UP' ? 'ok' : 'error',
      redisLatencyMs: redisProbe.status === 'UP' ? redisProbe.latencyMs : -1,
      onlineUsers: wsStats.onlineUsers,
      onlineConnections: wsStats.onlineConnections,
      uptimeSeconds: Math.floor(process.uptime()),
      memoryUsedMB: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      memoryRssMB: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      articleReviewEnabled,
      checkedAt: new Date().toISOString()
    };
  }

  /**
   * 获取后台仪表盘全维聚合统计数据（严格隔离超管全站视图与普通管理员个人创作视图）
   */
  public async getDashboardStats(
    userId: EntityId,
    operator: DashboardOperatorInfo = {},
    options: DashboardQueryInput = {}
  ) {
    const { isSuperAdmin, scope, range, rangeDays, forceRefresh } = resolveDashboardOptions(
      operator,
      options
    );
    const uid = String(userId);
    const isAllScope = scope === 'all';
    const cacheKey = `dashboard:stats:v3:${scope}:${range}:${isAllScope ? 'global' : uid}`;

    if (forceRefresh) {
      await this.cacheService.del(cacheKey);
    }

    const cachedPayload = await this.cacheService.getOrSet(
      cacheKey,
      DASHBOARD_CACHE_TTL_SECONDS,
      () =>
        this.computeDashboardStatsFromDb({
          uid,
          isSuperAdmin,
          isAllScope,
          scope,
          range,
          rangeDays
        })
    );

    if (isAllScope && cachedPayload.superAdmin) {
      return {
        ...cachedPayload,
        superAdmin: {
          ...cachedPayload.superAdmin,
          systemHealth: await this.collectSystemHealth()
        }
      };
    }

    return cachedPayload;
  }

  private async computeDashboardStatsFromDb(ctx: {
    uid: string;
    isSuperAdmin: boolean;
    isAllScope: boolean;
    scope: 'all' | 'self';
    range: '7d' | '30d';
    rangeDays: number;
  }) {
    const { uid, isSuperAdmin, isAllScope, scope, range, rangeDays } = ctx;
    const now = new Date();
    const periodStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - (rangeDays - 1)
    );
    const prevPeriodStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - (rangeDays * 2 - 1)
    );
    const heatmapStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - (HEATMAP_DAYS - 1)
    );
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    // 1. 公共维度并行聚合
    const [
      articleGroupRows,
      tagGroupRows,
      categoryCount,
      tagCount,
      articleSummaryRow,
      hotArticlesRows,
      articleTrendRows,
      prevArticleCount,
      heatmapRows,
      commentCount,
      commentTrendRows,
      prevCommentCount,
      recentCommentRows,
      totalFollows,
      newFollowsInPeriod,
      prevFollowsCount,
      followTrendRows
    ] = await Promise.all([
      // 分类文章分布
      (() => {
        const qb = this.articleRepo
          .createQueryBuilder('a')
          .innerJoin(CategoryEntity, 'c', 'c.id = a.category_id')
          .select('c.id', 'categoryId')
          .addSelect('c.name', 'categoryName')
          .addSelect('COUNT(a.id)', 'articleCount')
          .addSelect('COALESCE(SUM(a.view_count), 0)', 'totalViews')
          .addSelect('COALESCE(SUM(a.favorite_count), 0)', 'totalFavorites');
        if (!isAllScope) qb.where('a.user_id = :uid', { uid });
        return qb.groupBy('a.category_id').addGroupBy('c.id').addGroupBy('c.name').getRawMany<{
          categoryId: string;
          categoryName: string;
          articleCount: string;
          totalViews: string;
          totalFavorites: string;
        }>();
      })(),
      // 热门标签 Top 10
      (() => {
        const qb = this.tagRepo
          .createQueryBuilder('t')
          .innerJoin('article_tags', 'at', 'at.tag_id = t.id')
          .innerJoin(ArticleEntity, 'a', 'a.id = at.article_id')
          .select('t.id', 'id')
          .addSelect('t.name', 'name')
          .addSelect('COUNT(a.id)', 'articleCount');
        if (!isAllScope) qb.where('a.user_id = :uid', { uid });
        return qb
          .groupBy('t.id')
          .addGroupBy('t.name')
          .orderBy('COUNT(a.id)', 'DESC')
          .limit(10)
          .getRawMany<{ id: string; name: string; articleCount: string }>();
      })(),
      this.categoryRepo.count(),
      this.tagRepo.count(),
      // 文章四态与累计字数/浏览/收藏/评论
      (() => {
        const qb = this.articleRepo
          .createQueryBuilder('a')
          .select('COUNT(a.id)', 'articleCount')
          .addSelect('COALESCE(SUM(CASE WHEN a.status = 1 THEN 1 ELSE 0 END), 0)', 'publishedCount')
          .addSelect('COALESCE(SUM(CASE WHEN a.status = 0 THEN 1 ELSE 0 END), 0)', 'draftCount')
          .addSelect('COALESCE(SUM(CASE WHEN a.status = 3 THEN 1 ELSE 0 END), 0)', 'pendingCount')
          .addSelect('COALESCE(SUM(CASE WHEN a.status = 4 THEN 1 ELSE 0 END), 0)', 'rejectedCount')
          .addSelect('COALESCE(SUM(a.word_count), 0)', 'totalWords')
          .addSelect('COALESCE(SUM(a.view_count), 0)', 'totalViews')
          .addSelect('COALESCE(SUM(a.favorite_count), 0)', 'totalFavorites')
          .addSelect('COALESCE(SUM(a.comment_count), 0)', 'totalArticleComments');
        if (!isAllScope) qb.where('a.user_id = :uid', { uid });
        return qb.getRawOne<Record<string, string>>();
      })(),
      // 热门文章 Top 5
      this.articleRepo.find({
        select: [
          'id',
          'title',
          'viewCount',
          'favoriteCount',
          'commentCount',
          'status',
          'createdAt'
        ],
        where: isAllScope ? { status: 1 } : { userId: uid, status: 1 },
        order: { viewCount: 'DESC', favoriteCount: 'DESC' },
        take: 5
      }),
      // 当前周期新增文章趋势
      (() => {
        const qb = this.articleRepo
          .createQueryBuilder('a')
          .select(`TO_CHAR(a.created_at AT TIME ZONE '${PG_TZ}', 'YYYY-MM-DD')`, 'day')
          .addSelect('COUNT(a.id)', 'cnt')
          .where('a.created_at >= :periodStart', { periodStart });
        if (!isAllScope) qb.andWhere('a.user_id = :uid', { uid });
        return qb
          .groupBy(`TO_CHAR(a.created_at AT TIME ZONE '${PG_TZ}', 'YYYY-MM-DD')`)
          .getRawMany<DayCountRow>();
      })(),
      // 上一周期文章增量
      (() => {
        const qb = this.articleRepo
          .createQueryBuilder('a')
          .where('a.created_at >= :prevStart AND a.created_at < :periodStart', {
            prevStart: prevPeriodStart,
            periodStart
          });
        if (!isAllScope) qb.andWhere('a.user_id = :uid', { uid });
        return qb.getCount();
      })(),
      // 近 84 天热力矩阵
      (() => {
        const qb = this.articleRepo
          .createQueryBuilder('a')
          .select(`TO_CHAR(a.created_at AT TIME ZONE '${PG_TZ}', 'YYYY-MM-DD')`, 'day')
          .addSelect('COUNT(a.id)', 'cnt')
          .where('a.created_at >= :heatmapStart', { heatmapStart });
        if (!isAllScope) qb.andWhere('a.user_id = :uid', { uid });
        return qb
          .groupBy(`TO_CHAR(a.created_at AT TIME ZONE '${PG_TZ}', 'YYYY-MM-DD')`)
          .getRawMany<DayCountRow>();
      })(),
      // 有效评论总数
      (() => {
        const qb = this.commentRepo.createQueryBuilder('c').where('c.status = 1');
        if (!isAllScope) {
          qb.innerJoin('c.article', 'a', 'a.user_id = :uid', { uid });
        }
        return qb.getCount();
      })(),
      // 当前周期评论趋势
      (() => {
        const qb = this.commentRepo
          .createQueryBuilder('c')
          .select(`TO_CHAR(c.created_at AT TIME ZONE '${PG_TZ}', 'YYYY-MM-DD')`, 'day')
          .addSelect('COUNT(c.id)', 'cnt')
          .where('c.status = 1 AND c.created_at >= :periodStart', { periodStart });
        if (!isAllScope) {
          qb.innerJoin('c.article', 'a', 'a.user_id = :uid', { uid });
        }
        return qb
          .groupBy(`TO_CHAR(c.created_at AT TIME ZONE '${PG_TZ}', 'YYYY-MM-DD')`)
          .getRawMany<DayCountRow>();
      })(),
      // 上一周期评论数
      (() => {
        const qb = this.commentRepo
          .createQueryBuilder('c')
          .where('c.status = 1 AND c.created_at >= :prevStart AND c.created_at < :periodStart', {
            prevStart: prevPeriodStart,
            periodStart
          });
        if (!isAllScope) {
          qb.innerJoin('c.article', 'a', 'a.user_id = :uid', { uid });
        }
        return qb.getCount();
      })(),
      // 最新评论互动 Top 6
      (() => {
        const qb = this.commentRepo
          .createQueryBuilder('c')
          .leftJoin('c.user', 'u')
          .addSelect(['u.id', 'u.username', 'u.avatar'])
          .where('c.status = 1');
        if (isAllScope) {
          qb.leftJoin('c.article', 'a').addSelect(['a.id', 'a.title']);
        } else {
          qb.innerJoin('c.article', 'a', 'a.user_id = :uid', { uid }).addSelect([
            'a.id',
            'a.title'
          ]);
        }
        return qb.orderBy('c.createdAt', 'DESC').take(6).getMany();
      })(),
      // 关注/粉丝统计
      isAllScope ? this.followRepo.count() : this.followRepo.count({ where: { followingId: uid } }),
      (() => {
        const qb = this.followRepo
          .createQueryBuilder('f')
          .where('f.created_at >= :periodStart', { periodStart });
        if (!isAllScope) qb.andWhere('f.following_id = :uid', { uid });
        return qb.getCount();
      })(),
      (() => {
        const qb = this.followRepo
          .createQueryBuilder('f')
          .where('f.created_at >= :prevStart AND f.created_at < :periodStart', {
            prevStart: prevPeriodStart,
            periodStart
          });
        if (!isAllScope) qb.andWhere('f.following_id = :uid', { uid });
        return qb.getCount();
      })(),
      (() => {
        const qb = this.followRepo
          .createQueryBuilder('f')
          .select(`TO_CHAR(f.created_at AT TIME ZONE '${PG_TZ}', 'YYYY-MM-DD')`, 'day')
          .addSelect('COUNT(f.id)', 'cnt')
          .where('f.created_at >= :periodStart', { periodStart });
        if (!isAllScope) qb.andWhere('f.following_id = :uid', { uid });
        return qb
          .groupBy(`TO_CHAR(f.created_at AT TIME ZONE '${PG_TZ}', 'YYYY-MM-DD')`)
          .getRawMany<DayCountRow>();
      })()
    ]);

    // 2. 角色专属深度指标聚合
    let totalUsers = 0;
    let newUsersInPeriod = 0;
    let prevUsersCount = 0;
    let bannedUsers = 0;
    let lockedUsers = 0;
    let activeAnnouncements = 0;
    let userTrendRows: DayCountRow[] = [];
    let dmTrendRows: DayCountRow[] = [];
    let superAdminData: Record<string, unknown> | null = null;
    let creatorData: Record<string, unknown> | null = null;

    if (isAllScope) {
      const [
        uTotal,
        uNewPeriod,
        uPrevPeriod,
        uBanned,
        uLocked,
        uTrend,
        annActive,
        pendingArticleRows,
        topCreatorRows,
        roleDistRows,
        dmTotalMessages,
        dmPeriodMessages,
        dmConversationCount,
        dmTrend,
        auditSummaryRow,
        recentAuditRows,
        systemHealth
      ] = await Promise.all([
        this.userRepo.count(),
        this.userRepo
          .createQueryBuilder('u')
          .where('u.created_at >= :periodStart', { periodStart })
          .getCount(),
        this.userRepo
          .createQueryBuilder('u')
          .where('u.created_at >= :prevStart AND u.created_at < :periodStart', {
            prevStart: prevPeriodStart,
            periodStart
          })
          .getCount(),
        this.userRepo
          .createQueryBuilder('u')
          .where('u.banned = TRUE AND (u.banned_until IS NULL OR u.banned_until > NOW())')
          .getCount(),
        this.userRepo
          .createQueryBuilder('u')
          .where('u.is_locked = TRUE AND (u.locked_until IS NULL OR u.locked_until > NOW())')
          .getCount(),
        this.userRepo
          .createQueryBuilder('u')
          .select(`TO_CHAR(u.created_at AT TIME ZONE '${PG_TZ}', 'YYYY-MM-DD')`, 'day')
          .addSelect('COUNT(u.id)', 'cnt')
          .where('u.created_at >= :periodStart', { periodStart })
          .groupBy(`TO_CHAR(u.created_at AT TIME ZONE '${PG_TZ}', 'YYYY-MM-DD')`)
          .getRawMany<DayCountRow>(),
        this.announcementRepo
          .createQueryBuilder('a')
          .where('a.status = 1')
          .andWhere('(a.starts_at IS NULL OR a.starts_at <= NOW())')
          .andWhere('(a.expires_at IS NULL OR a.expires_at > NOW())')
          .getCount(),
        this.articleRepo
          .createQueryBuilder('a')
          .select(['a.id', 'a.title', 'a.createdAt', 'a.wordCount'])
          .leftJoin('a.user', 'u')
          .addSelect(['u.id', 'u.username', 'u.avatar'])
          .leftJoin('a.category', 'c')
          .addSelect(['c.id', 'c.name'])
          .where('a.status = 3')
          .orderBy('a.createdAt', 'DESC')
          .take(5)
          .getMany(),
        this.articleRepo
          .createQueryBuilder('a')
          .innerJoin(UserEntity, 'u', 'u.id = a.user_id AND u.deleted_at IS NULL')
          .select('a.user_id', 'userId')
          .addSelect('u.username', 'username')
          .addSelect('u.avatar', 'avatar')
          .addSelect('COUNT(a.id)', 'articleCount')
          .addSelect('COALESCE(SUM(a.view_count), 0)', 'totalViews')
          .addSelect('COALESCE(SUM(a.favorite_count), 0)', 'totalFavorites')
          .where('a.status = 1 AND a.user_id IS NOT NULL')
          .groupBy('a.user_id')
          .addGroupBy('u.id')
          .addGroupBy('u.username')
          .addGroupBy('u.avatar')
          .orderBy('COALESCE(SUM(a.view_count), 0)', 'DESC')
          .addOrderBy('COUNT(a.id)', 'DESC')
          .limit(5)
          .getRawMany<{
            userId: string;
            username: string;
            avatar: string | null;
            articleCount: string;
            totalViews: string;
            totalFavorites: string;
          }>(),
        this.userRepo
          .createQueryBuilder('u')
          .leftJoin(RoleEntity, 'r', 'r.id = u.role_id')
          .select('u.role_id', 'roleId')
          .addSelect('r.code', 'roleCode')
          .addSelect('r.name', 'roleName')
          .addSelect('COUNT(u.id)', 'userCount')
          .groupBy('u.role_id')
          .addGroupBy('r.id')
          .addGroupBy('r.code')
          .addGroupBy('r.name')
          .getRawMany<{
            roleId: string;
            roleCode: string | null;
            roleName: string | null;
            userCount: string;
          }>(),
        this.dmMsgRepo.count(),
        this.dmMsgRepo
          .createQueryBuilder('m')
          .where('m.created_at >= :periodStart', { periodStart })
          .getCount(),
        this.dmConvRepo.count(),
        this.dmMsgRepo
          .createQueryBuilder('m')
          .select(`TO_CHAR(m.created_at AT TIME ZONE '${PG_TZ}', 'YYYY-MM-DD')`, 'day')
          .addSelect('COUNT(m.id)', 'cnt')
          .where('m.created_at >= :periodStart', { periodStart })
          .groupBy(`TO_CHAR(m.created_at AT TIME ZONE '${PG_TZ}', 'YYYY-MM-DD')`)
          .getRawMany<DayCountRow>(),
        this.opLogRepo
          .createQueryBuilder('ol')
          .select('COUNT(ol.id)', 'total24h')
          .addSelect('COALESCE(SUM(CASE WHEN ol.status = 1 THEN 1 ELSE 0 END), 0)', 'success24h')
          .addSelect('COALESCE(SUM(CASE WHEN ol.status = 0 THEN 1 ELSE 0 END), 0)', 'failed24h')
          .addSelect('COALESCE(ROUND(AVG(ol.duration_ms), 0), 0)', 'avgDurationMs')
          .where('ol.created_at >= :oneDayAgo', { oneDayAgo })
          .getRawOne<Record<string, string>>(),
        this.opLogRepo.find({
          select: [
            'id',
            'operatorName',
            'module',
            'action',
            'description',
            'status',
            'durationMs',
            'createdAt'
          ],
          order: { createdAt: 'DESC' },
          take: 6
        }),
        this.collectSystemHealth()
      ]);

      totalUsers = Number(uTotal || 0);
      newUsersInPeriod = Number(uNewPeriod || 0);
      prevUsersCount = Number(uPrevPeriod || 0);
      bannedUsers = Number(uBanned || 0);
      lockedUsers = Number(uLocked || 0);
      activeAnnouncements = Number(annActive || 0);
      userTrendRows = uTrend;
      dmTrendRows = dmTrend;

      const creatorIds = topCreatorRows.map((r) => String(r.userId || '')).filter(Boolean);
      const followerCountsMap = new Map<string, number>();
      if (creatorIds.length > 0) {
        const followerRows = await this.followRepo
          .createQueryBuilder('f')
          .select('f.following_id', 'followingId')
          .addSelect('COUNT(f.id)', 'cnt')
          .where('f.following_id IN (:...creatorIds)', { creatorIds })
          .groupBy('f.following_id')
          .getRawMany<{ followingId: string; cnt: string }>();
        for (const r of followerRows) {
          followerCountsMap.set(String(r.followingId), Number(r.cnt || 0));
        }
      }

      const total24h = Number(auditSummaryRow?.total24h || 0);
      const success24h = Number(auditSummaryRow?.success24h || 0);
      const failed24h = Number(auditSummaryRow?.failed24h || 0);
      const successRate = total24h > 0 ? Number(((success24h / total24h) * 100).toFixed(1)) : 100;

      superAdminData = {
        pendingArticles: pendingArticleRows.map((row) => ({
          id: String(row.id),
          title: row.title,
          wordCount: Number(row.wordCount || 0),
          authorName: row.user?.username || '未知作者',
          authorAvatar: row.user?.avatar || '',
          categoryName: row.category?.name || '未分类',
          createdAt: row.createdAt
        })),
        topCreators: topCreatorRows.map((row) => {
          const creatorId = String(row.userId);
          return {
            userId: creatorId,
            username: row.username || '创作者',
            avatar: row.avatar || '',
            articleCount: Number(row.articleCount || 0),
            totalViews: Number(row.totalViews || 0),
            totalFavorites: Number(row.totalFavorites || 0),
            followerCount: followerCountsMap.get(creatorId) || 0
          };
        }),
        roleDistribution: roleDistRows.map((row) => ({
          roleId: String(row.roleId),
          roleCode: row.roleCode || 'unknown',
          roleName: row.roleName || '未分配角色',
          count: Number(row.userCount || 0)
        })),
        dmSummary: {
          totalMessages: Number(dmTotalMessages || 0),
          periodMessages: Number(dmPeriodMessages || 0),
          conversationCount: Number(dmConversationCount || 0)
        },
        auditSummary: {
          total24h,
          success24h,
          failed24h,
          successRate,
          avgDurationMs: Number(auditSummaryRow?.avgDurationMs || 0),
          recentLogs: recentAuditRows.map((r) => ({
            id: String(r.id),
            operatorName: r.operatorName || 'anonymous',
            module: r.module,
            action: r.action,
            description: r.description || `${r.module}:${r.action}`,
            status: Number(r.status),
            durationMs: Number(r.durationMs || 0),
            createdAt: r.createdAt
          }))
        },
        systemHealth
      };
    } else {
      const [followingCount, actionableRows] = await Promise.all([
        this.followRepo.count({ where: { followerId: uid } }),
        this.articleRepo
          .createQueryBuilder('a')
          .select(['a.id', 'a.title', 'a.status', 'a.reviewRemark', 'a.updatedAt', 'a.createdAt'])
          .where({ userId: uid, status: In([4, 3, 0]) })
          .orderBy('CASE a.status WHEN 4 THEN 1 WHEN 3 THEN 2 WHEN 0 THEN 3 ELSE 4 END', 'ASC')
          .addOrderBy('a.updatedAt', 'DESC')
          .take(6)
          .getMany()
      ]);

      const publishedCount = Number(articleSummaryRow?.publishedCount || 0);
      const rejectedCount = Number(articleSummaryRow?.rejectedCount || 0);
      const totalViews = Number(articleSummaryRow?.totalViews || 0);
      const totalFavorites = Number(articleSummaryRow?.totalFavorites || 0);
      const totalComments = Number(commentCount || 0);
      const reviewedTotal = publishedCount + rejectedCount;
      const passRatePct =
        reviewedTotal > 0 ? Math.round((publishedCount / reviewedTotal) * 100) : 100;

      const avgViewsPerArticle = publishedCount > 0 ? Math.round(totalViews / publishedCount) : 0;
      const avgFavoritesPerArticle =
        publishedCount > 0 ? Number((totalFavorites / publishedCount).toFixed(1)) : 0;
      const avgCommentsPerArticle =
        publishedCount > 0 ? Number((totalComments / publishedCount).toFixed(1)) : 0;

      creatorData = {
        followingCount: Number(followingCount || 0),
        avgViewsPerArticle,
        avgFavoritesPerArticle,
        avgCommentsPerArticle,
        passRatePct,
        radarScores: {
          output: normalizeScore(publishedCount, 20),
          reach: normalizeScore(totalViews, 2000),
          collection: normalizeScore(totalFavorites, 100),
          engagement: normalizeScore(totalComments, 60),
          fans: normalizeScore(totalFollows, 50),
          passRate: passRatePct
        },
        actionableArticles: actionableRows.map((row) => ({
          id: String(row.id),
          title: row.title,
          status: Number(row.status),
          reviewRemark: row.reviewRemark || '',
          updatedAt: row.updatedAt || row.createdAt
        }))
      };
    }

    // 3. 拼装时间序列与 84 天热力矩阵
    const recentDates = buildRecentDates(rangeDays);
    const articleTrendMap = new Map(
      articleTrendRows.map((r) => [String(r.day), Number(r.cnt || 0)])
    );
    const commentTrendMap = new Map(
      commentTrendRows.map((r) => [String(r.day), Number(r.cnt || 0)])
    );
    const userTrendMap = new Map(userTrendRows.map((r) => [String(r.day), Number(r.cnt || 0)]));
    const followTrendMap = new Map(followTrendRows.map((r) => [String(r.day), Number(r.cnt || 0)]));
    const dmTrendMap = new Map(dmTrendRows.map((r) => [String(r.day), Number(r.cnt || 0)]));

    const trends = recentDates.map((date) => ({
      date,
      articles: articleTrendMap.get(date) || 0,
      comments: commentTrendMap.get(date) || 0,
      follows: followTrendMap.get(date) || 0,
      users: userTrendMap.get(date) || 0,
      dms: dmTrendMap.get(date) || 0
    }));

    const currentArticlePeriod = trends.reduce((sum, item) => sum + item.articles, 0);
    const currentCommentPeriod = trends.reduce((sum, item) => sum + item.comments, 0);

    const heatmapDates = buildRecentDates(HEATMAP_DAYS);
    const heatmapMap = new Map(heatmapRows.map((r) => [String(r.day), Number(r.cnt || 0)]));
    const heatmap84d = heatmapDates.map((date) => ({
      date,
      count: heatmapMap.get(date) || 0
    }));

    const publishedCount = Number(articleSummaryRow?.publishedCount || 0);
    const draftCount = Number(articleSummaryRow?.draftCount || 0);
    const pendingCount = Number(articleSummaryRow?.pendingCount || 0);
    const rejectedCount = Number(articleSummaryRow?.rejectedCount || 0);

    return {
      scope,
      range,
      canSwitchView: isSuperAdmin,
      generatedAt: new Date().toISOString(),
      overview: {
        articleCount: Number(articleSummaryRow?.articleCount || 0),
        publishedCount,
        draftCount,
        pendingCount,
        rejectedCount,
        totalWords: Number(articleSummaryRow?.totalWords || 0),
        totalViews: Number(articleSummaryRow?.totalViews || 0),
        totalFavorites: Number(articleSummaryRow?.totalFavorites || 0),
        totalComments: Number(commentCount || 0),
        categoryCount: Number(categoryCount || 0),
        tagCount: Number(tagCount || 0),
        totalUsers,
        newUsers7d: newUsersInPeriod,
        bannedUsers,
        lockedUsers,
        activeAnnouncements,
        totalFollows: Number(totalFollows || 0),
        newFollows7d: Number(newFollowsInPeriod || 0)
      },
      deltas: {
        articles: calcDelta(currentArticlePeriod, prevArticleCount),
        comments: calcDelta(currentCommentPeriod, prevCommentCount),
        follows: calcDelta(newFollowsInPeriod, prevFollowsCount),
        users: isAllScope ? calcDelta(newUsersInPeriod, prevUsersCount) : null
      },
      articleStatusDist: [
        { status: 1, name: '已发布', count: publishedCount },
        { status: 3, name: '待审核', count: pendingCount },
        { status: 0, name: '草稿箱', count: draftCount },
        { status: 4, name: '已驳回', count: rejectedCount }
      ],
      trends,
      trends7d: trends.slice(-7),
      heatmap84d,
      articleGroupInfo: articleGroupRows.map((row) => ({
        articleCount: Number(row.articleCount || 0),
        totalViews: Number(row.totalViews || 0),
        totalFavorites: Number(row.totalFavorites || 0),
        category: {
          id: String(row.categoryId),
          name: row.categoryName
        }
      })),
      tagGroupInfo: tagGroupRows.map((row) => ({
        id: String(row.id),
        name: row.name,
        articleCount: Number(row.articleCount || 0)
      })),
      hotArticles: hotArticlesRows.map((row) => ({
        id: String(row.id),
        title: row.title,
        viewCount: Number(row.viewCount || 0),
        favoriteCount: Number(row.favoriteCount || 0),
        commentCount: Number(row.commentCount || 0),
        createdAt: row.createdAt
      })),
      recentComments: recentCommentRows.map((row) => ({
        id: String(row.id),
        articleId: String(row.articleId),
        articleTitle: row.article?.title || '未知文章',
        username: row.user?.username || '匿名用户',
        avatar: row.user?.avatar || '',
        content: String(row.content || '').slice(0, 100),
        createdAt: row.createdAt
      })),
      superAdmin: superAdminData,
      creator: creatorData,
      categoryCount: Number(categoryCount || 0),
      tagCount: Number(tagCount || 0)
    };
  }
}
