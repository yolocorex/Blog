/*
 * @Description: 站内通知领域服务（支持 6 类互动与系统通知、自操作过滤、Redis 未读汇总缓存与 Pub/Sub 实时推送）
 */
const { Op, fn, col, literal } = require('sequelize');
const {
  notification: Notification,
  user: User,
  article: Article,
  dmConversation: DmConversation,
  announcement: Announcement,
  announcementRead: AnnouncementRead
} = require('../model/index');
const { redisClient } = require('../db/redis');
const { parsePagination } = require('../common/pagination');
const logger = require('../common/logger');

/** 未读汇总 Redis 缓存 TTL（秒） */
const UNREAD_SUMMARY_CACHE_TTL_SEC = 60;

/** 构造用户未读汇总 Redis Key */
function getUnreadSummaryCacheKey(userId) {
  return `unread:summary:${String(userId)}`;
}

/**
 * 主动失效指定用户的未读汇总 Redis 缓存（Fail-Open）
 */
async function invalidateUnreadSummaryCache(userId) {
  if (!userId) return;
  try {
    if (!redisClient || !redisClient.isOpen) return;
    await redisClient.del(getUnreadSummaryCacheKey(userId));
  } catch (err) {
    logger.warn({ err: err?.message, userId }, 'unread_cache_invalidate_failed');
  }
}

/** 通知类型常量 */
const NOTIFICATION_TYPE = Object.freeze({
  COMMENT_ARTICLE: 1,
  REPLY_COMMENT: 2,
  FAVORITE_ARTICLE: 3,
  LIKE_COMMENT: 4,
  DIRECT_MESSAGE: 5,
  SYSTEM_ANNOUNCEMENT: 6,
  FOLLOW_USER: 7
});

/** 目标实体类型常量 */
const TARGET_TYPE = Object.freeze({
  ARTICLE: 1,
  COMMENT: 2,
  DM_CONVERSATION: 3,
  ANNOUNCEMENT: 4,
  USER: 5
});

/**
 * 纯函数判断是否为自操作（避免给自己发送互动通知）
 */
function shouldSkipSelfNotification(fromUserId, toUserId) {
  if (!toUserId) return true;
  if (!fromUserId) return false;
  return String(fromUserId) === String(toUserId);
}

/**
 * 安全向 Redis Pub/Sub 发布实时消息（Fail-Open，绝不阻断主链路）
 */
async function publishRealtimeEvent(channel, payload) {
  try {
    if (!redisClient || !redisClient.isOpen) return;
    await redisClient.publish(channel, JSON.stringify(payload));
  } catch (err) {
    logger.warn({ err: err?.message, channel }, 'realtime_publish_failed');
  }
}

class NotificationService {
  /**
   * 写入一条站内通知并异步推送给在线用户（自动忽略自操作）
   */
  async createNotification({
    fromUserId = null,
    toUserId,
    articleId = null,
    commentId = null,
    type,
    title = '',
    content = '',
    targetType,
    targetId,
    extra = null
  }) {
    if (shouldSkipSelfNotification(fromUserId, toUserId)) {
      return null;
    }

    try {
      const created = await Notification.create({
        fromUserId: fromUserId ? String(fromUserId) : null,
        toUserId: String(toUserId),
        articleId: articleId ? String(articleId) : null,
        commentId: commentId ? String(commentId) : null,
        type,
        title: String(title || '').slice(0, 120),
        content: String(content || '').slice(0, 500),
        targetType,
        targetId: String(targetId),
        extra,
        isRead: 0
      });

      await invalidateUnreadSummaryCache(String(toUserId));
      const summary = await service.getUnreadSummary(String(toUserId), { bypassCache: true });
      await publishRealtimeEvent(`notify:${String(toUserId)}`, {
        type: 'NEW_NOTIFICATION',
        notification: {
          id: String(created.id),
          type: created.type,
          title: created.title,
          content: created.content,
          articleId: created.articleId,
          commentId: created.commentId,
          targetType: created.targetType,
          targetId: created.targetId,
          extra: created.extra,
          createdAt: created.createdAt
        },
        summary
      });

      return created;
    } catch (err) {
      logger.warn({ err: err?.message, toUserId, type, targetId }, 'create_notification_failed');
      return null;
    }
  }

  /**
   * 统计当前用户未读消息汇总（Redis Cache-Aside + SQL 聚合计数，避免高并发下全表扫行）
   */
  async getUnreadSummary(userId, { bypassCache = false } = {}) {
    const uid = String(userId);
    const cacheKey = getUnreadSummaryCacheKey(uid);

    if (!bypassCache && redisClient && redisClient.isOpen) {
      try {
        const cached = await redisClient.get(cacheKey);
        if (cached) {
          return JSON.parse(cached);
        }
      } catch (err) {
        logger.warn({ err: err?.message, userId: uid }, 'unread_cache_read_failed');
      }
    }

    const now = new Date();
    const [groupedNotices, dmAggRows, activeAnnouncements] = await Promise.all([
      Notification.findAll({
        attributes: ['type', [fn('COUNT', col('id')), 'cnt']],
        where: { toUserId: uid, isRead: 0 },
        group: ['type'],
        raw: true
      }),
      DmConversation.findAll({
        attributes: [
          [
            fn(
              'SUM',
              literal(
                `CASE WHEN user_low_id = ${DmConversation.sequelize.escape(uid)} THEN user_low_unread ELSE user_high_unread END`
              )
            ),
            'totalDmUnread'
          ]
        ],
        where: {
          [Op.or]: [{ userLowId: uid }, { userHighId: uid }]
        },
        raw: true
      }),
      Announcement.findAll({
        attributes: ['id'],
        where: {
          status: 1,
          [Op.and]: [
            { [Op.or]: [{ startsAt: null }, { startsAt: { [Op.lte]: now } }] },
            { [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: now } }] }
          ]
        },
        raw: true
      })
    ]);

    const byType = { comment: 0, reply: 0, favorite: 0, like: 0, dm: 0, system: 0, follow: 0 };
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
    }

    const dmUnread = Number(dmAggRows?.[0]?.totalDmUnread || 0);

    let announcementUnread = 0;
    if (activeAnnouncements.length > 0) {
      const activeIds = activeAnnouncements.map((a) => String(a.id));
      const readCount = await AnnouncementRead.count({
        where: {
          userId: uid,
          announcementId: { [Op.in]: activeIds }
        }
      });
      announcementUnread = Math.max(0, activeIds.length - readCount);
    }

    const interactionUnread =
      byType.comment + byType.reply + byType.favorite + byType.like + byType.follow;
    const totalUnread = interactionUnread + dmUnread + byType.system;

    const summary = {
      totalUnread,
      interactionUnread,
      dmUnread,
      systemUnread: byType.system,
      announcementUnread,
      byType
    };

    if (redisClient && redisClient.isOpen) {
      try {
        await redisClient.set(cacheKey, JSON.stringify(summary), {
          EX: UNREAD_SUMMARY_CACHE_TTL_SEC
        });
      } catch (err) {
        logger.warn({ err: err?.message, userId: uid }, 'unread_cache_write_failed');
      }
    }

    return summary;
  }

  /**
   * 兼容旧版 socket.js 未读总数查询入口
   */
  async findUnreadNotice(userId) {
    const summary = await service.getUnreadSummary(userId);
    return summary.totalUnread;
  }

  /**
   * 分页查询当前用户的站内通知列表（支持按分类与已读状态筛选）
   */
  async listNotifications(userId, { pageNum = 1, pageSize = 15, category = 'all', isRead } = {}) {
    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination({ pageNum, pageSize }, { defaultSize: 15, maxSize: 50 });
    const where = { toUserId: String(userId) };

    if (category === 'comment') {
      where.type = {
        [Op.in]: [NOTIFICATION_TYPE.COMMENT_ARTICLE, NOTIFICATION_TYPE.REPLY_COMMENT]
      };
    } else if (category === 'like') {
      where.type = NOTIFICATION_TYPE.LIKE_COMMENT;
    } else if (category === 'favorite') {
      where.type = NOTIFICATION_TYPE.FAVORITE_ARTICLE;
    } else if (category === 'dm') {
      where.type = NOTIFICATION_TYPE.DIRECT_MESSAGE;
    } else if (category === 'system') {
      where.type = NOTIFICATION_TYPE.SYSTEM_ANNOUNCEMENT;
    } else if (category === 'interaction') {
      where.type = {
        [Op.in]: [
          NOTIFICATION_TYPE.COMMENT_ARTICLE,
          NOTIFICATION_TYPE.REPLY_COMMENT,
          NOTIFICATION_TYPE.FAVORITE_ARTICLE,
          NOTIFICATION_TYPE.LIKE_COMMENT,
          NOTIFICATION_TYPE.FOLLOW_USER
        ]
      };
    }

    if (isRead !== undefined && isRead !== '') {
      where.isRead = Number(isRead) === 1 || isRead === true || isRead === 'true' ? 1 : 0;
    }

    const { count, rows } = await Notification.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'sender',
          attributes: ['id', 'username', 'avatar'],
          required: false
        },
        {
          model: Article,
          as: 'article',
          attributes: ['id', 'title'],
          required: false
        }
      ],
      order: [
        ['isRead', 'ASC'],
        ['createdAt', 'DESC'],
        ['id', 'DESC']
      ],
      offset,
      limit
    });

    const list = rows.map((row) => {
      const plain = row.get({ plain: true });
      return {
        id: String(plain.id),
        type: plain.type,
        title: plain.title || '',
        content: plain.content || '',
        targetType: plain.targetType,
        targetId: String(plain.targetId),
        articleId: plain.articleId ? String(plain.articleId) : null,
        commentId: plain.commentId ? String(plain.commentId) : null,
        extra: plain.extra || null,
        isRead: Number(plain.isRead) === 1,
        readAt: plain.readAt || null,
        createdAt: plain.createdAt,
        sender: plain.sender
          ? {
              id: String(plain.sender.id),
              username: plain.sender.username,
              avatar: plain.sender.avatar || ''
            }
          : null,
        article: plain.article
          ? {
              id: String(plain.article.id),
              title: plain.article.title
            }
          : null
      };
    });

    return {
      list,
      total: count,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 标记单条通知已读并实时推送最新未读汇总
   */
  async markAsRead(userId, notificationId) {
    const [updated] = await Notification.update(
      { isRead: 1, readAt: new Date() },
      { where: { id: String(notificationId), toUserId: String(userId), isRead: 0 } }
    );

    if (updated > 0) {
      await invalidateUnreadSummaryCache(String(userId));
    }
    const summary = await service.getUnreadSummary(String(userId), { bypassCache: updated > 0 });
    if (updated > 0) {
      await publishRealtimeEvent(`notify:${String(userId)}`, {
        type: 'UNREAD_SUMMARY',
        summary
      });
    }
    return summary;
  }

  /**
   * 批量标记当前用户全部或指定分类通知已读
   */
  async markAllAsRead(userId, category = 'all') {
    const where = { toUserId: String(userId), isRead: 0 };
    if (category === 'interaction') {
      where.type = {
        [Op.in]: [
          NOTIFICATION_TYPE.COMMENT_ARTICLE,
          NOTIFICATION_TYPE.REPLY_COMMENT,
          NOTIFICATION_TYPE.FAVORITE_ARTICLE,
          NOTIFICATION_TYPE.LIKE_COMMENT,
          NOTIFICATION_TYPE.FOLLOW_USER
        ]
      };
    } else if (category === 'comment') {
      where.type = {
        [Op.in]: [NOTIFICATION_TYPE.COMMENT_ARTICLE, NOTIFICATION_TYPE.REPLY_COMMENT]
      };
    } else if (category === 'like') {
      where.type = NOTIFICATION_TYPE.LIKE_COMMENT;
    } else if (category === 'favorite') {
      where.type = NOTIFICATION_TYPE.FAVORITE_ARTICLE;
    } else if (category === 'system') {
      where.type = NOTIFICATION_TYPE.SYSTEM_ANNOUNCEMENT;
    }

    await Notification.update({ isRead: 1, readAt: new Date() }, { where });
    await invalidateUnreadSummaryCache(String(userId));
    const summary = await service.getUnreadSummary(String(userId), { bypassCache: true });
    await publishRealtimeEvent(`notify:${String(userId)}`, {
      type: 'UNREAD_SUMMARY',
      summary
    });
    return summary;
  }

  /**
   * 软删除单条属于当前用户的通知
   */
  async deleteNotification(userId, notificationId) {
    const deleted = await Notification.destroy({
      where: { id: String(notificationId), toUserId: String(userId) }
    });
    if (deleted > 0) {
      await invalidateUnreadSummaryCache(String(userId));
    }
    const summary = await service.getUnreadSummary(String(userId), { bypassCache: deleted > 0 });
    if (deleted > 0) {
      await publishRealtimeEvent(`notify:${String(userId)}`, {
        type: 'UNREAD_SUMMARY',
        summary
      });
    }
    return { deleted: deleted > 0, summary };
  }
}

const service = new NotificationService();
service.NOTIFICATION_TYPE = NOTIFICATION_TYPE;
service.TARGET_TYPE = TARGET_TYPE;
service.shouldSkipSelfNotification = shouldSkipSelfNotification;
service.publishRealtimeEvent = publishRealtimeEvent;
service.invalidateUnreadSummaryCache = invalidateUnreadSummaryCache;
service.getUnreadSummaryCacheKey = getUnreadSummaryCacheKey;

module.exports = service;
