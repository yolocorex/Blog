/*
 * @Description: 企业级后台仪表盘统计服务（支持超管全站指挥舱 / 普管创作视图严格权限隔离、7d/30d 趋势与环比、12周热力矩阵、待审治理、系统健康、审计流与六维创作雷达）
 */
const { Op, Sequelize } = require('sequelize');

const {
  sequelize,
  article: Article,
  tag: Tag,
  category: Category,
  user: User,
  role: Role,
  comment: Comment,
  announcement: Announcement,
  userFollow: UserFollow,
  dmConversation: DmConversation,
  dmMessage: DmMessage,
  operationLog: OperationLog
} = require('../model/index');
const { redisClient } = require('../db/redis');
const { getOnlineStats } = require('../app/socket');
const siteSettingService = require('./siteSetting.service');
const logger = require('../common/logger');

const DASHBOARD_CACHE_TTL_SECONDS = 60;
const HEATMAP_DAYS = 84; // 近 12 周（7 × 12）

/**
 * 生成最近 N 天的本地 YYYY-MM-DD 日期序列（含今天）
 *
 * @param {number} [days=7] 天数
 * @returns {string[]}
 */
function buildRecentDates(days = 7) {
  const result = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    result.push(`${y}-${m}-${day}`);
  }
  return result;
}

/**
 * 计算周期环比变化率（保留 1 位小数）
 *
 * @param {number} current 当前周期增量
 * @param {number} previous 上一周期增量
 * @returns {{ current: number, previous: number, growthPct: number }}
 */
function calcDelta(current, previous) {
  const cur = Number(current || 0);
  const prev = Number(previous || 0);
  if (prev === 0) {
    return { current: cur, previous: prev, growthPct: cur > 0 ? 100 : 0 };
  }
  const pct = Number((((cur - prev) / prev) * 100).toFixed(1));
  return { current: cur, previous: prev, growthPct: pct };
}

/**
 * 归一化得分（0~100），用于创作者六维雷达图
 *
 * @param {number} value 原始数值
 * @param {number} target 满分基准值
 * @returns {number}
 */
function normalizeScore(value, target) {
  if (!target || target <= 0) return 0;
  const raw = Math.round((Number(value || 0) / target) * 100);
  return Math.max(0, Math.min(100, raw));
}

/**
 * 规范化查询参数并强制执行角色权限边界（普通管理员绝对禁止切换为全站视角）
 *
 * @param {{ role?: number, roleCode?: string }} operator 操作者角色信息
 * @param {{ range?: string, view?: string, refresh?: boolean }} [options={}] 查询参数
 * @returns {{ isSuperAdmin: boolean, scope: 'all' | 'self', range: '7d' | '30d', rangeDays: number, forceRefresh: boolean }}
 */
function resolveDashboardOptions(operator = {}, options = {}) {
  const isSuperAdmin = operator.roleCode === 'super_admin' || Number(operator.role) === 1;
  const requestedView = options.view === 'self' ? 'self' : 'all';
  const scope = isSuperAdmin ? requestedView : 'self';
  const range = options.range === '30d' ? '30d' : '7d';
  const rangeDays = range === '30d' ? 30 : 7;
  const forceRefresh = Boolean(options.refresh);

  return { isSuperAdmin, scope, range, rangeDays, forceRefresh };
}

/**
 * 实时采集系统运行健康快照（仅超管全站视图使用，不随业务统计长期缓存）
 */
async function collectSystemHealth() {
  let dbStatus = 'ok';
  let dbLatencyMs = 0;
  const dbStart = Date.now();
  try {
    await sequelize.query('SELECT 1');
    dbLatencyMs = Date.now() - dbStart;
  } catch {
    dbStatus = 'error';
    dbLatencyMs = -1;
  }

  let redisStatus = 'error';
  let redisLatencyMs = -1;
  try {
    if (redisClient && redisClient.isOpen) {
      const rStart = Date.now();
      await redisClient.ping();
      redisLatencyMs = Date.now() - rStart;
      redisStatus = 'ok';
    }
  } catch {
    redisStatus = 'error';
    redisLatencyMs = -1;
  }

  let articleReviewEnabled = true;
  try {
    const siteConfig = await siteSettingService.getPublicSiteConfig();
    articleReviewEnabled = Boolean(siteConfig?.articleReviewEnabled);
  } catch {
    // 降级默认开启
  }

  const wsStats = getOnlineStats();
  const mem = process.memoryUsage();

  return {
    dbStatus,
    dbLatencyMs,
    redisStatus,
    redisLatencyMs,
    onlineUsers: wsStats.onlineUsers,
    onlineConnections: wsStats.onlineConnections,
    uptimeSeconds: Math.floor(process.uptime()),
    memoryUsedMB: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
    memoryRssMB: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
    articleReviewEnabled,
    checkedAt: new Date().toISOString()
  };
}

class DashboardService {
  /**
   * 获取后台仪表盘聚合统计数据
   *
   * @param {string} userId 当前登录管理员雪花 ID
   * @param {{ role?: number, roleCode?: string }} [operator={}] 操作者角色信息
   * @param {{ range?: string, view?: string, refresh?: boolean }} [options={}] 查询参数
   */
  async getDashboardStats(userId, operator = {}, options = {}) {
    const { isSuperAdmin, scope, range, rangeDays, forceRefresh } = resolveDashboardOptions(
      operator,
      options
    );
    const isAllScope = scope === 'all';
    const cacheKey = `dashboard:stats:v2:${scope}:${range}:${isAllScope ? 'global' : String(userId)}`;

    if (!forceRefresh) {
      try {
        if (redisClient && redisClient.isOpen) {
          const cached = await redisClient.get(cacheKey);
          if (cached) {
            const parsed = JSON.parse(cached);
            // 超管全站视图的系统实时健康探针每次实时刷新，确保在线人数与延迟准确
            if (isAllScope && parsed.superAdmin) {
              parsed.superAdmin.systemHealth = await collectSystemHealth();
            }
            return parsed;
          }
        }
      } catch (err) {
        logger.warn({ err: err?.message, cacheKey }, 'dashboard_cache_read_failed');
      }
    }

    const articleWhere = isAllScope ? {} : { userId: String(userId) };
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

    // 1. 公共维度聚合（严格按 articleWhere / userId 隔离）
    const [
      articleGroupRows,
      tagGroupInfo,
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
      // 分类文章统计
      Article.findAll({
        attributes: [
          [Sequelize.fn('COUNT', Sequelize.col('article.id')), 'articleCount'],
          [Sequelize.literal('CAST(SUM(COALESCE(view_count, 0)) AS UNSIGNED)'), 'totalViews'],
          [
            Sequelize.literal('CAST(SUM(COALESCE(favorite_count, 0)) AS UNSIGNED)'),
            'totalFavorites'
          ]
        ],
        where: articleWhere,
        group: ['article.category_id', 'category.id', 'category.name'],
        include: [
          {
            model: Category,
            as: 'category',
            attributes: ['id', 'name'],
            required: true
          }
        ]
      }),
      // 热门标签 Top 10
      Tag.findAll({
        attributes: [
          'id',
          'name',
          [Sequelize.fn('COUNT', Sequelize.col('articles.id')), 'articleCount']
        ],
        include: [
          {
            model: Article,
            as: 'articles',
            attributes: [],
            where: articleWhere,
            through: { attributes: [] }
          }
        ],
        group: ['tag.id', 'tag.name'],
        order: [[Sequelize.literal('articleCount'), 'DESC']],
        limit: 10,
        subQuery: false,
        raw: true
      }),
      Category.count(),
      Tag.count(),
      // 文章四态总览 + 累计字数/阅读/收藏/评论
      Article.findOne({
        attributes: [
          [Sequelize.fn('COUNT', Sequelize.col('id')), 'articleCount'],
          [Sequelize.literal('SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END)'), 'publishedCount'],
          [Sequelize.literal('SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END)'), 'draftCount'],
          [Sequelize.literal('SUM(CASE WHEN status = 3 THEN 1 ELSE 0 END)'), 'pendingCount'],
          [Sequelize.literal('SUM(CASE WHEN status = 4 THEN 1 ELSE 0 END)'), 'rejectedCount'],
          [Sequelize.literal('COALESCE(SUM(word_count), 0)'), 'totalWords'],
          [Sequelize.literal('COALESCE(SUM(view_count), 0)'), 'totalViews'],
          [Sequelize.literal('COALESCE(SUM(favorite_count), 0)'), 'totalFavorites'],
          [Sequelize.literal('COALESCE(SUM(comment_count), 0)'), 'totalArticleComments']
        ],
        where: articleWhere,
        raw: true
      }),
      // 热门文章 Top 5
      Article.findAll({
        attributes: [
          'id',
          'title',
          'viewCount',
          'favoriteCount',
          'commentCount',
          'status',
          'createdAt'
        ],
        where: { ...articleWhere, status: 1 },
        order: [
          ['viewCount', 'DESC'],
          ['favoriteCount', 'DESC']
        ],
        limit: 5,
        raw: true
      }),
      // 当前周期新增文章趋势
      Article.findAll({
        attributes: [
          [Sequelize.fn('DATE_FORMAT', Sequelize.col('created_at'), '%Y-%m-%d'), 'day'],
          [Sequelize.fn('COUNT', Sequelize.col('id')), 'cnt']
        ],
        where: { ...articleWhere, createdAt: { [Op.gte]: periodStart } },
        group: [Sequelize.fn('DATE_FORMAT', Sequelize.col('created_at'), '%Y-%m-%d')],
        raw: true
      }),
      // 上一周期新增文章数（环比基准）
      Article.count({
        where: {
          ...articleWhere,
          createdAt: { [Op.gte]: prevPeriodStart, [Op.lt]: periodStart }
        }
      }),
      // 近 84 天发布热力矩阵
      Article.findAll({
        attributes: [
          [Sequelize.fn('DATE_FORMAT', Sequelize.col('created_at'), '%Y-%m-%d'), 'day'],
          [Sequelize.fn('COUNT', Sequelize.col('id')), 'cnt']
        ],
        where: { ...articleWhere, createdAt: { [Op.gte]: heatmapStart } },
        group: [Sequelize.fn('DATE_FORMAT', Sequelize.col('created_at'), '%Y-%m-%d')],
        raw: true
      }),
      // 评论总数
      isAllScope
        ? Comment.count({ where: { status: 1 } })
        : Comment.count({
            where: { status: 1 },
            include: [
              {
                model: Article,
                as: 'article',
                attributes: [],
                where: { userId: String(userId) },
                required: true
              }
            ]
          }),
      // 当前周期评论趋势
      Comment.findAll({
        attributes: [
          [Sequelize.fn('DATE_FORMAT', Sequelize.col('comment.created_at'), '%Y-%m-%d'), 'day'],
          [Sequelize.fn('COUNT', Sequelize.col('comment.id')), 'cnt']
        ],
        where: { status: 1, createdAt: { [Op.gte]: periodStart } },
        ...(isAllScope
          ? {}
          : {
              include: [
                {
                  model: Article,
                  as: 'article',
                  attributes: [],
                  where: { userId: String(userId) },
                  required: true
                }
              ]
            }),
        group: [Sequelize.fn('DATE_FORMAT', Sequelize.col('comment.created_at'), '%Y-%m-%d')],
        raw: true
      }),
      // 上一周期评论数
      isAllScope
        ? Comment.count({
            where: {
              status: 1,
              createdAt: { [Op.gte]: prevPeriodStart, [Op.lt]: periodStart }
            }
          })
        : Comment.count({
            where: {
              status: 1,
              createdAt: { [Op.gte]: prevPeriodStart, [Op.lt]: periodStart }
            },
            include: [
              {
                model: Article,
                as: 'article',
                attributes: [],
                where: { userId: String(userId) },
                required: true
              }
            ]
          }),
      // 最新评论互动动态 Top 6
      Comment.findAll({
        attributes: ['id', 'articleId', 'content', 'createdAt'],
        where: { status: 1 },
        include: [
          { model: User, as: 'user', attributes: ['id', 'username', 'avatar'], required: false },
          {
            model: Article,
            as: 'article',
            attributes: ['id', 'title'],
            ...(isAllScope
              ? { required: false }
              : { where: { userId: String(userId) }, required: true })
          }
        ],
        order: [['createdAt', 'DESC']],
        limit: 6
      }),
      // 关注/粉丝统计
      isAllScope
        ? UserFollow.count()
        : UserFollow.count({ where: { followingId: String(userId) } }),
      isAllScope
        ? UserFollow.count({ where: { createdAt: { [Op.gte]: periodStart } } })
        : UserFollow.count({
            where: { followingId: String(userId), createdAt: { [Op.gte]: periodStart } }
          }),
      isAllScope
        ? UserFollow.count({
            where: { createdAt: { [Op.gte]: prevPeriodStart, [Op.lt]: periodStart } }
          })
        : UserFollow.count({
            where: {
              followingId: String(userId),
              createdAt: { [Op.gte]: prevPeriodStart, [Op.lt]: periodStart }
            }
          }),
      UserFollow.findAll({
        attributes: [
          [Sequelize.fn('DATE_FORMAT', Sequelize.col('created_at'), '%Y-%m-%d'), 'day'],
          [Sequelize.fn('COUNT', Sequelize.col('id')), 'cnt']
        ],
        where: {
          ...(isAllScope ? {} : { followingId: String(userId) }),
          createdAt: { [Op.gte]: periodStart }
        },
        group: [Sequelize.fn('DATE_FORMAT', Sequelize.col('created_at'), '%Y-%m-%d')],
        raw: true
      })
    ]);

    // 2. 角色专属深度数据聚合（超管全站视图 vs 创作者个人视图，物理隔离查询）
    let totalUsers = 0;
    let newUsersInPeriod = 0;
    let prevUsersCount = 0;
    let bannedUsers = 0;
    let lockedUsers = 0;
    let activeAnnouncements = 0;
    let userTrendRows = [];
    let dmTrendRows = [];
    let superAdminData = null;
    let creatorData = null;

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
        User.count(),
        User.count({ where: { createdAt: { [Op.gte]: periodStart } } }),
        User.count({ where: { createdAt: { [Op.gte]: prevPeriodStart, [Op.lt]: periodStart } } }),
        User.count({
          where: {
            banned: true,
            [Op.or]: [{ bannedUntil: null }, { bannedUntil: { [Op.gt]: now } }]
          }
        }),
        User.count({
          where: {
            isLocked: true,
            [Op.or]: [{ lockedUntil: null }, { lockedUntil: { [Op.gt]: now } }]
          }
        }),
        User.findAll({
          attributes: [
            [Sequelize.fn('DATE_FORMAT', Sequelize.col('created_at'), '%Y-%m-%d'), 'day'],
            [Sequelize.fn('COUNT', Sequelize.col('id')), 'cnt']
          ],
          where: { createdAt: { [Op.gte]: periodStart } },
          group: [Sequelize.fn('DATE_FORMAT', Sequelize.col('created_at'), '%Y-%m-%d')],
          raw: true
        }),
        Announcement.count({
          where: {
            status: 1,
            [Op.and]: [
              { [Op.or]: [{ startsAt: null }, { startsAt: { [Op.lte]: now } }] },
              { [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: now } }] }
            ]
          }
        }),
        // 最新 5 篇待审核文章
        Article.findAll({
          attributes: ['id', 'title', 'createdAt', 'wordCount'],
          where: { status: 3 },
          include: [
            { model: User, as: 'user', attributes: ['id', 'username', 'avatar'], required: false },
            { model: Category, as: 'category', attributes: ['id', 'name'], required: false }
          ],
          order: [['createdAt', 'DESC']],
          limit: 5
        }),
        // 社区优质创作者榜 Top 5
        Article.findAll({
          attributes: [
            'userId',
            [Sequelize.fn('COUNT', Sequelize.col('article.id')), 'articleCount'],
            [Sequelize.literal('CAST(SUM(COALESCE(view_count, 0)) AS UNSIGNED)'), 'totalViews'],
            [
              Sequelize.literal('CAST(SUM(COALESCE(favorite_count, 0)) AS UNSIGNED)'),
              'totalFavorites'
            ]
          ],
          where: { status: 1, userId: { [Op.ne]: null } },
          include: [
            {
              model: User,
              as: 'user',
              attributes: ['id', 'username', 'avatar'],
              required: true
            }
          ],
          group: ['article.user_id', 'user.id', 'user.username', 'user.avatar'],
          order: [
            [Sequelize.literal('totalViews'), 'DESC'],
            [Sequelize.literal('articleCount'), 'DESC']
          ],
          limit: 5
        }),
        // 用户角色分布
        User.findAll({
          attributes: ['roleId', [Sequelize.fn('COUNT', Sequelize.col('user.id')), 'userCount']],
          include: [
            {
              model: Role,
              as: 'roleInfo',
              attributes: ['id', 'name', 'code'],
              required: false
            }
          ],
          group: ['user.role_id', 'roleInfo.id', 'roleInfo.name', 'roleInfo.code']
        }),
        // 私聊活跃统计
        DmMessage.count(),
        DmMessage.count({ where: { createdAt: { [Op.gte]: periodStart } } }),
        DmConversation.count(),
        DmMessage.findAll({
          attributes: [
            [Sequelize.fn('DATE_FORMAT', Sequelize.col('created_at'), '%Y-%m-%d'), 'day'],
            [Sequelize.fn('COUNT', Sequelize.col('id')), 'cnt']
          ],
          where: { createdAt: { [Op.gte]: periodStart } },
          group: [Sequelize.fn('DATE_FORMAT', Sequelize.col('created_at'), '%Y-%m-%d')],
          raw: true
        }),
        // 近 24h 审计安全概览
        OperationLog.findOne({
          attributes: [
            [Sequelize.fn('COUNT', Sequelize.col('id')), 'total24h'],
            [Sequelize.literal('SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END)'), 'success24h'],
            [Sequelize.literal('SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END)'), 'failed24h'],
            [Sequelize.literal('COALESCE(ROUND(AVG(duration_ms), 0), 0)'), 'avgDurationMs']
          ],
          where: { createdAt: { [Op.gte]: oneDayAgo } },
          raw: true
        }),
        // 最新 6 条关键操作审计流
        OperationLog.findAll({
          attributes: [
            'id',
            'operatorName',
            'module',
            'action',
            'description',
            'status',
            'durationMs',
            'createdAt'
          ],
          order: [['createdAt', 'DESC']],
          limit: 6,
          raw: true
        }),
        collectSystemHealth()
      ]);

      totalUsers = Number(uTotal || 0);
      newUsersInPeriod = Number(uNewPeriod || 0);
      prevUsersCount = Number(uPrevPeriod || 0);
      bannedUsers = Number(uBanned || 0);
      lockedUsers = Number(uLocked || 0);
      activeAnnouncements = Number(annActive || 0);
      userTrendRows = uTrend;
      dmTrendRows = dmTrend;

      // 批量查询 Top 5 创作者的粉丝数，避免 N+1
      const creatorIds = topCreatorRows
        .map((row) => String(row.get('userId') || ''))
        .filter(Boolean);
      const followerCountsMap = new Map();
      if (creatorIds.length > 0) {
        const followerRows = await UserFollow.findAll({
          attributes: ['followingId', [Sequelize.fn('COUNT', Sequelize.col('id')), 'cnt']],
          where: { followingId: { [Op.in]: creatorIds } },
          group: ['following_id'],
          raw: true
        });
        followerRows.forEach((r) => {
          followerCountsMap.set(String(r.followingId), Number(r.cnt || 0));
        });
      }

      const total24h = Number(auditSummaryRow?.total24h || 0);
      const success24h = Number(auditSummaryRow?.success24h || 0);
      const failed24h = Number(auditSummaryRow?.failed24h || 0);
      const successRate = total24h > 0 ? Number(((success24h / total24h) * 100).toFixed(1)) : 100;

      superAdminData = {
        pendingArticles: pendingArticleRows.map((row) => {
          const plain = row.get({ plain: true });
          return {
            id: String(plain.id),
            title: plain.title,
            wordCount: Number(plain.wordCount || 0),
            authorName: plain.user?.username || '未知作者',
            authorAvatar: plain.user?.avatar || '',
            categoryName: plain.category?.name || '未分类',
            createdAt: plain.createdAt
          };
        }),
        topCreators: topCreatorRows.map((row) => {
          const plain = row.get({ plain: true });
          const uid = String(plain.userId);
          return {
            userId: uid,
            username: plain.user?.username || '创作者',
            avatar: plain.user?.avatar || '',
            articleCount: Number(plain.articleCount || 0),
            totalViews: Number(plain.totalViews || 0),
            totalFavorites: Number(plain.totalFavorites || 0),
            followerCount: followerCountsMap.get(uid) || 0
          };
        }),
        roleDistribution: roleDistRows.map((row) => {
          const plain = row.get({ plain: true });
          return {
            roleId: String(plain.roleId),
            roleCode: plain.roleInfo?.code || 'unknown',
            roleName: plain.roleInfo?.name || '未分配角色',
            count: Number(plain.userCount || 0)
          };
        }),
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
      // 创作者个人视图专属聚合（普管默认视角 / 超管主动切换个人视图）
      const [followingCount, actionableRows] = await Promise.all([
        UserFollow.count({ where: { followerId: String(userId) } }),
        Article.findAll({
          attributes: ['id', 'title', 'status', 'reviewRemark', 'updatedAt', 'createdAt'],
          where: {
            userId: String(userId),
            status: { [Op.in]: [4, 3, 0] }
          },
          order: [
            [Sequelize.literal('FIELD(status, 4, 3, 0)'), 'ASC'],
            ['updatedAt', 'DESC']
          ],
          limit: 6,
          raw: true
        })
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

    // 3. 拼装时间序列与热力矩阵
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

    const result = {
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
      articleGroupInfo: articleGroupRows.map((row) => row.get({ plain: true })),
      tagGroupInfo: tagGroupInfo.map((row) => ({
        ...row,
        id: String(row.id),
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
      recentComments: recentCommentRows.map((row) => {
        const plain = row.get({ plain: true });
        return {
          id: String(plain.id),
          articleId: String(plain.articleId),
          articleTitle: plain.article?.title || '未知文章',
          username: plain.user?.username || '匿名用户',
          avatar: plain.user?.avatar || '',
          content: String(plain.content || '').slice(0, 100),
          createdAt: plain.createdAt
        };
      }),
      superAdmin: superAdminData,
      creator: creatorData,
      categoryCount,
      tagCount
    };

    try {
      if (redisClient && redisClient.isOpen) {
        await redisClient.set(cacheKey, JSON.stringify(result), {
          EX: DASHBOARD_CACHE_TTL_SECONDS
        });
      }
    } catch (err) {
      logger.warn({ err: err?.message, cacheKey }, 'dashboard_cache_write_failed');
    }

    return result;
  }
}

const dashboardService = new DashboardService();
dashboardService.buildRecentDates = buildRecentDates;
dashboardService.calcDelta = calcDelta;
dashboardService.normalizeScore = normalizeScore;
dashboardService.resolveDashboardOptions = resolveDashboardOptions;

module.exports = dashboardService;
