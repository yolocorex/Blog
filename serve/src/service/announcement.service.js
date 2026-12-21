/*
 * @Description: 企业级系统公告领域服务（草稿/发布/下线、置顶、横幅+弹窗生效检索、已读回执与全站 WS 广播）
 */
const { Op, fn, col } = require('sequelize');
const {
  announcement: Announcement,
  announcementRead: AnnouncementRead,
  user: User
} = require('../model/index');
const { parsePagination } = require('../common/pagination');
const { AppError } = require('../common/AppError');
const notificationService = require('./notification.service');

const ANNOUNCEMENT_STATUS = Object.freeze({
  DRAFT: 0,
  PUBLISHED: 1,
  OFFLINE: 2
});

function serializeAnnouncement(row, readSet = new Set(), readCountMap = null) {
  const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row;
  const id = String(plain.id);
  const now = Date.now();
  const startsMs = plain.startsAt ? new Date(plain.startsAt).getTime() : null;
  const expiresMs = plain.expiresAt ? new Date(plain.expiresAt).getTime() : null;
  const isExpired = Boolean(expiresMs && expiresMs <= now);
  const isScheduled = Boolean(
    Number(plain.status) === ANNOUNCEMENT_STATUS.PUBLISHED && startsMs && startsMs > now
  );
  return {
    id,
    title: plain.title,
    summary: plain.summary || String(plain.content || '').slice(0, 100),
    content: plain.content,
    level: plain.level || 'info',
    displayMode: plain.displayMode || 'banner',
    isPinned: Boolean(plain.isPinned),
    status: Number(plain.status ?? 0),
    publishedAt: plain.publishedAt || null,
    startsAt: plain.startsAt || null,
    expiresAt: plain.expiresAt || null,
    isScheduled,
    isExpired,
    readCount: readCountMap ? Number(readCountMap.get(id) || 0) : undefined,
    publisherId: plain.publisherId ? String(plain.publisherId) : null,
    publisherName: plain.publisher?.username || '系统管理员',
    isRead: readSet.has(id),
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt
  };
}

class AnnouncementService {
  async _getReadState(announcementIds, userId) {
    if (!userId || !announcementIds.length) {
      return { readSet: new Set(), deletedSet: new Set() };
    }
    const rows = await AnnouncementRead.findAll({
      attributes: ['announcementId', 'isDeleted'],
      where: {
        userId: String(userId),
        announcementId: { [Op.in]: announcementIds.map(String) }
      },
      raw: true
    });
    const readSet = new Set();
    const deletedSet = new Set();
    for (const r of rows) {
      const id = String(r.announcementId);
      readSet.add(id);
      if (r.isDeleted) deletedSet.add(id);
    }
    return { readSet, deletedSet };
  }

  async _getDeletedAnnouncementIds(userId) {
    if (!userId) return [];
    const rows = await AnnouncementRead.findAll({
      attributes: ['announcementId'],
      where: { userId: String(userId), isDeleted: true },
      raw: true
    });
    return rows.map((r) => String(r.announcementId));
  }

  /**
   * 获取前台当前生效的公告（过滤未到定时生效 starts_at、已过期 expires_at 与当前用户已删除的公告）
   */
  async getActiveAnnouncements(currentUserId = null) {
    const now = new Date();
    const rows = await Announcement.findAll({
      where: {
        status: ANNOUNCEMENT_STATUS.PUBLISHED,
        [Op.and]: [
          { [Op.or]: [{ startsAt: null }, { startsAt: { [Op.lte]: now } }] },
          { [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: now } }] }
        ]
      },
      include: [{ model: User, as: 'publisher', attributes: ['id', 'username'], required: false }],
      order: [
        ['isPinned', 'DESC'],
        ['publishedAt', 'DESC'],
        ['id', 'DESC']
      ],
      limit: 10
    });

    const { readSet, deletedSet } = await this._getReadState(
      rows.map((r) => String(r.id)),
      currentUserId
    );
    const list = rows
      .filter((r) => !deletedSet.has(String(r.id)))
      .map((r) => serializeAnnouncement(r, readSet));

    const banners = list.filter((a) => a.displayMode === 'banner' || a.displayMode === 'both');
    const modals = list.filter(
      (a) => (a.displayMode === 'modal' || a.displayMode === 'both') && !a.isRead
    );

    return { banners, modals };
  }

  /**
   * 前台/站内信分页查询已发布且已到达生效时间的公告列表（自动排除当前用户单边删除的公告）
   */
  async listPublicAnnouncements({ pageNum = 1, pageSize = 10, level } = {}, currentUserId = null) {
    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination({ pageNum, pageSize }, { defaultSize: 10, maxSize: 50 });

    const now = new Date();
    const deletedIds = await this._getDeletedAnnouncementIds(currentUserId);
    const where = {
      status: ANNOUNCEMENT_STATUS.PUBLISHED,
      [Op.or]: [{ startsAt: null }, { startsAt: { [Op.lte]: now } }]
    };
    if (level) where.level = level;
    if (deletedIds.length > 0) {
      where.id = { [Op.notIn]: deletedIds };
    }

    const { count, rows } = await Announcement.findAndCountAll({
      where,
      include: [{ model: User, as: 'publisher', attributes: ['id', 'username'], required: false }],
      order: [
        ['isPinned', 'DESC'],
        ['publishedAt', 'DESC'],
        ['id', 'DESC']
      ],
      offset,
      limit
    });

    const { readSet } = await this._getReadState(
      rows.map((r) => String(r.id)),
      currentUserId
    );

    return {
      list: rows.map((r) => serializeAnnouncement(r, readSet)),
      total: count,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 用户单边从本人站内信删除（隐藏）指定系统公告，同时标记已读并刷新未读汇总
   */
  async dismissAnnouncement(announcementId, userId) {
    const exists = await Announcement.findByPk(String(announcementId), { attributes: ['id'] });
    if (!exists) throw AppError.notFound('系统公告不存在');

    const uid = String(userId);
    const aid = String(announcementId);
    const record = await AnnouncementRead.findOne({
      where: { announcementId: aid, userId: uid }
    });
    if (record) {
      if (!record.isDeleted) {
        await record.update({ isDeleted: true });
      }
    } else {
      await AnnouncementRead.create({
        announcementId: aid,
        userId: uid,
        readAt: new Date(),
        isDeleted: true
      });
    }

    await notificationService.invalidateUnreadSummaryCache(uid);
    const summary = await notificationService.getUnreadSummary(uid, { bypassCache: true });
    return { announcementId: aid, dismissed: true, summary };
  }

  /**
   * 标记单条公告已读并失效当前用户未读缓存
   */
  async markAsRead(announcementId, userId) {
    const exists = await Announcement.findByPk(String(announcementId), { attributes: ['id'] });
    if (!exists) throw AppError.notFound('系统公告不存在');

    const record = await AnnouncementRead.findOne({
      where: { announcementId: String(announcementId), userId: String(userId) }
    });
    if (!record) {
      await AnnouncementRead.create({
        announcementId: String(announcementId),
        userId: String(userId),
        readAt: new Date()
      });
      await notificationService.invalidateUnreadSummaryCache(String(userId));
    }
    const summary = await notificationService.getUnreadSummary(String(userId), {
      bypassCache: !record
    });
    return { announcementId: String(announcementId), isRead: true, summary };
  }

  /**
   * 一键将当前所有生效公告标为已读
   */
  async markAllAsRead(userId) {
    const uid = String(userId);
    const now = new Date();
    const activeRows = await Announcement.findAll({
      attributes: ['id'],
      where: {
        status: ANNOUNCEMENT_STATUS.PUBLISHED,
        [Op.and]: [
          { [Op.or]: [{ startsAt: null }, { startsAt: { [Op.lte]: now } }] },
          { [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: now } }] }
        ]
      },
      raw: true
    });

    const activeIds = activeRows.map((r) => String(r.id));
    if (activeIds.length > 0) {
      const existing = await AnnouncementRead.findAll({
        attributes: ['announcementId'],
        where: { userId: uid, announcementId: { [Op.in]: activeIds } },
        raw: true
      });
      const existingSet = new Set(existing.map((r) => String(r.announcementId)));
      const missing = activeIds.filter((id) => !existingSet.has(id));
      if (missing.length > 0) {
        await AnnouncementRead.bulkCreate(
          missing.map((announcementId) => ({ announcementId, userId: uid, readAt: now })),
          { ignoreDuplicates: true }
        );
        await notificationService.invalidateUnreadSummaryCache(uid);
      }
    }

    const summary = await notificationService.getUnreadSummary(uid, { bypassCache: true });
    return { summary };
  }

  /**
   * 后台分页查询全部公告（含草稿、定时待生效、已过期与已下线，并批量聚合已读人数 readCount）
   */
  async listAdminAnnouncements({ pageNum = 1, pageSize = 15, keyword, level, status } = {}) {
    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination({ pageNum, pageSize }, { defaultSize: 15, maxSize: 100 });

    const where = {};
    if (keyword) {
      where[Op.or] = [
        { title: { [Op.like]: `%${String(keyword).trim()}%` } },
        { summary: { [Op.like]: `%${String(keyword).trim()}%` } }
      ];
    }
    if (level) where.level = level;
    if (status !== undefined && status !== '') where.status = Number(status);

    const { count, rows } = await Announcement.findAndCountAll({
      where,
      include: [{ model: User, as: 'publisher', attributes: ['id', 'username'], required: false }],
      order: [
        ['isPinned', 'DESC'],
        ['updatedAt', 'DESC'],
        ['id', 'DESC']
      ],
      offset,
      limit
    });

    const ids = rows.map((r) => String(r.id));
    const readCountMap = new Map();
    if (ids.length > 0) {
      const aggRows = await AnnouncementRead.findAll({
        attributes: ['announcementId', [fn('COUNT', col('id')), 'cnt']],
        where: { announcementId: { [Op.in]: ids } },
        group: ['announcementId'],
        raw: true
      });
      for (const agg of aggRows) {
        readCountMap.set(String(agg.announcementId), Number(agg.cnt || 0));
      }
    }

    return {
      list: rows.map((r) => serializeAnnouncement(r, new Set(), readCountMap)),
      total: count,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 后台创建系统公告（若直接以已发布且已到生效时间创建，立即触发全站 WS 广播）
   */
  async createAnnouncement(payload, operator) {
    const isPublishing = Number(payload.status) === ANNOUNCEMENT_STATUS.PUBLISHED;
    const startsAt = payload.startsAt || null;
    const created = await Announcement.create({
      title: payload.title.trim(),
      summary: (payload.summary || '').trim(),
      content: payload.content.trim(),
      level: payload.level || 'info',
      displayMode: payload.displayMode || 'banner',
      isPinned: Boolean(payload.isPinned),
      status: Number(payload.status ?? ANNOUNCEMENT_STATUS.DRAFT),
      publishedAt: isPublishing ? new Date() : null,
      startsAt,
      expiresAt: payload.expiresAt || null,
      publisherId: String(operator.userId)
    });

    const serialized = serializeAnnouncement(created);
    const isImmediatelyActive = !startsAt || new Date(startsAt).getTime() <= Date.now();
    if (isPublishing && isImmediatelyActive) {
      void notificationService.publishRealtimeEvent('announcement:broadcast', {
        type: 'ANNOUNCEMENT_PUBLISHED',
        announcement: serialized
      });
    }
    return serialized;
  }

  /**
   * 后台更新系统公告
   */
  async updateAnnouncement(id, payload) {
    const existing = await Announcement.findByPk(String(id));
    if (!existing) throw AppError.notFound('系统公告不存在');

    const wasPublished = Number(existing.status) === ANNOUNCEMENT_STATUS.PUBLISHED;
    const nextStatus =
      payload.status !== undefined ? Number(payload.status) : Number(existing.status);
    const becomingPublished = !wasPublished && nextStatus === ANNOUNCEMENT_STATUS.PUBLISHED;
    const nextStartsAt =
      payload.startsAt !== undefined ? payload.startsAt || null : existing.startsAt;

    const updateData = {
      ...(payload.title !== undefined ? { title: payload.title.trim() } : {}),
      ...(payload.summary !== undefined ? { summary: payload.summary.trim() } : {}),
      ...(payload.content !== undefined ? { content: payload.content.trim() } : {}),
      ...(payload.level !== undefined ? { level: payload.level } : {}),
      ...(payload.displayMode !== undefined ? { displayMode: payload.displayMode } : {}),
      ...(payload.isPinned !== undefined ? { isPinned: Boolean(payload.isPinned) } : {}),
      ...(payload.status !== undefined ? { status: nextStatus } : {}),
      ...(payload.startsAt !== undefined ? { startsAt: payload.startsAt || null } : {}),
      ...(payload.expiresAt !== undefined ? { expiresAt: payload.expiresAt || null } : {}),
      ...(becomingPublished ? { publishedAt: new Date() } : {})
    };

    await existing.update(updateData);
    const serialized = serializeAnnouncement(existing);

    const isImmediatelyActive = !nextStartsAt || new Date(nextStartsAt).getTime() <= Date.now();
    if (becomingPublished && isImmediatelyActive) {
      void notificationService.publishRealtimeEvent('announcement:broadcast', {
        type: 'ANNOUNCEMENT_PUBLISHED',
        announcement: serialized
      });
    }
    return serialized;
  }

  /**
   * 后台快捷发布/下线公告
   */
  async updateStatus(id, status) {
    return this.updateAnnouncement(id, { status: Number(status) });
  }

  /**
   * 后台删除公告（软删除）
   */
  async deleteAnnouncement(id) {
    const deleted = await Announcement.destroy({ where: { id: String(id) } });
    if (!deleted) throw AppError.notFound('系统公告不存在');
    return { id: String(id) };
  }
}

const service = new AnnouncementService();
service.ANNOUNCEMENT_STATUS = ANNOUNCEMENT_STATUS;

module.exports = service;
