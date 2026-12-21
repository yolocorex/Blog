/*
 * @Description: 企业级一对一用户私聊领域服务（规范会话对、未读计数同步、实时推送与防自聊校验）
 */
const { Op, literal } = require('sequelize');
const {
  dmConversation: DmConversation,
  dmMessage: DmMessage,
  user: User
} = require('../model/index');
const { withTransaction } = require('../common/transaction');
const { parsePagination } = require('../common/pagination');
const { AppError } = require('../common/AppError');
const notificationService = require('./notification.service');
const userService = require('./user.service');

/**
 * 纯函数规范化会话双方雪花 ID（使用 BigInt 严格比较，保证 userLowId < userHighId）
 */
function canonicalUserPair(userIdA, userIdB) {
  const a = BigInt(String(userIdA));
  const b = BigInt(String(userIdB));
  if (a === b) {
    throw AppError.business('不能与自己发起私聊');
  }
  return a < b
    ? { userLowId: String(a), userHighId: String(b) }
    : { userLowId: String(b), userHighId: String(a) };
}

function serializeConversation(row, currentUserId) {
  const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row;
  const uid = String(currentUserId);
  const isLow = String(plain.userLowId) === uid;
  const peer = isLow ? plain.userHigh : plain.userLow;
  const peerId = isLow ? String(plain.userHighId) : String(plain.userLowId);
  return {
    id: String(plain.id),
    peerUser: peer
      ? {
          id: String(peer.id),
          username: peer.username,
          avatar: peer.avatar || ''
        }
      : { id: peerId, username: '已注销用户', avatar: '' },
    lastMessagePreview: plain.lastMessagePreview || '',
    lastMessageAt: plain.lastMessageAt || plain.updatedAt,
    unreadCount: isLow ? Number(plain.userLowUnread || 0) : Number(plain.userHighUnread || 0)
  };
}

class DmService {
  /**
   * 按用户名模糊搜索可发起私聊的用户（排除当前用户与已软删除账号）
   */
  async searchUsersForDm(keyword, currentUserId, limit = 10) {
    const trimmed = String(keyword || '').trim();
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 20);
    const where = {
      id: { [Op.ne]: String(currentUserId) }
    };
    if (trimmed) {
      where.username = { [Op.like]: `%${trimmed}%` };
    }

    const rows = await User.findAll({
      attributes: ['id', 'username', 'avatar', 'bio'],
      where,
      order: [['createdAt', 'DESC']],
      limit: safeLimit
    });

    return rows.map((row) => {
      const plain = row.get({ plain: true });
      return {
        id: String(plain.id),
        username: plain.username,
        avatar: plain.avatar || '',
        bio: plain.bio || ''
      };
    });
  }

  /**
   * 查找或创建当前用户与目标用户之间的一对一规范会话（并发唯一键冲突自动幂等回查）
   */
  async getOrCreateConversation(currentUserId, peerUserId) {
    const { userLowId, userHighId } = canonicalUserPair(currentUserId, peerUserId);

    const peerUser = await User.findByPk(String(peerUserId), {
      attributes: ['id', 'username', 'avatar']
    });
    if (!peerUser) {
      throw AppError.notFound('目标用户不存在');
    }

    const includeUsers = [
      { model: User, as: 'userLow', attributes: ['id', 'username', 'avatar'], required: false },
      { model: User, as: 'userHigh', attributes: ['id', 'username', 'avatar'], required: false }
    ];

    let conv = await DmConversation.findOne({
      where: { userLowId, userHighId },
      include: includeUsers
    });

    if (!conv) {
      try {
        const created = await DmConversation.create({
          userLowId,
          userHighId,
          lastMessagePreview: '',
          lastMessageAt: new Date(),
          userLowUnread: 0,
          userHighUnread: 0
        });
        conv = await DmConversation.findByPk(String(created.id), { include: includeUsers });
      } catch (err) {
        if (err?.name === 'SequelizeUniqueConstraintError') {
          conv = await DmConversation.findOne({
            where: { userLowId, userHighId },
            include: includeUsers
          });
        } else {
          throw err;
        }
      }
    }

    return serializeConversation(conv, currentUserId);
  }

  /**
   * 获取当前用户的全部私聊会话列表（自动过滤已被本人单边删除且之后无新消息的会话）
   */
  async listConversations(currentUserId) {
    const uid = String(currentUserId);
    const rows = await DmConversation.findAll({
      where: {
        [Op.or]: [{ userLowId: uid }, { userHighId: uid }]
      },
      include: [
        { model: User, as: 'userLow', attributes: ['id', 'username', 'avatar'], required: false },
        { model: User, as: 'userHigh', attributes: ['id', 'username', 'avatar'], required: false }
      ],
      order: [
        ['lastMessageAt', 'DESC'],
        ['updatedAt', 'DESC']
      ]
    });

    return rows
      .filter((row) => {
        const isLow = String(row.userLowId) === uid;
        const clearedAt = isLow ? row.userLowClearedAt : row.userHighClearedAt;
        if (!clearedAt) return true;
        if (!row.lastMessageAt) return false;
        return new Date(row.lastMessageAt).getTime() > new Date(clearedAt).getTime();
      })
      .map((row) => serializeConversation(row, uid));
  }

  /**
   * 分页/游标查询会话消息明细（支持 beforeId 雪花游标防深分页，进入会话自动清零未读并推送已读回执）
   */
  async listMessages(conversationId, currentUserId, { pageNum = 1, pageSize = 20, beforeId } = {}) {
    const uid = String(currentUserId);
    const conv = await DmConversation.findByPk(String(conversationId));
    if (!conv || (String(conv.userLowId) !== uid && String(conv.userHighId) !== uid)) {
      throw AppError.forbidden('无权访问该私聊会话');
    }

    const {
      offset,
      limit,
      pageNum: safePage,
      pageSize: safeSize
    } = parsePagination({ pageNum, pageSize }, { defaultSize: 20, maxSize: 50 });

    // 打开会话即清零当前用户的未读计数并标记接收消息已读
    const isLow = String(conv.userLowId) === uid;
    const peerId = isLow ? String(conv.userHighId) : String(conv.userLowId);
    const hadUnread = isLow
      ? Number(conv.userLowUnread || 0) > 0
      : Number(conv.userHighUnread || 0) > 0;
    if (hadUnread) {
      const readAt = new Date();
      await withTransaction(async (transaction) => {
        await DmConversation.update(isLow ? { userLowUnread: 0 } : { userHighUnread: 0 }, {
          where: { id: String(conversationId) },
          transaction
        });
        await DmMessage.update(
          { isRead: true, readAt },
          {
            where: {
              conversationId: String(conversationId),
              receiverId: uid,
              isRead: false
            },
            transaction
          }
        );
      });

      await notificationService.invalidateUnreadSummaryCache(uid);
      const summary = await notificationService.getUnreadSummary(uid, { bypassCache: true });
      void notificationService.publishRealtimeEvent(`notify:${uid}`, {
        type: 'UNREAD_SUMMARY',
        summary
      });
      void notificationService.publishRealtimeEvent(`dm:${peerId}`, {
        type: 'DM_READ_RECEIPT',
        conversationId: String(conversationId),
        readerId: uid,
        readAt: readAt.toISOString()
      });
    }

    const serializeMsg = (row) => {
      const plain = row.get({ plain: true });
      return {
        id: String(plain.id),
        conversationId: String(plain.conversationId),
        senderId: String(plain.senderId),
        receiverId: String(plain.receiverId),
        content: plain.content,
        isRead: Boolean(plain.isRead),
        readAt: plain.readAt || null,
        createdAt: plain.createdAt,
        sender: plain.sender
          ? {
              id: String(plain.sender.id),
              username: plain.sender.username,
              avatar: plain.sender.avatar || ''
            }
          : null
      };
    };

    const clearedAt = isLow ? conv.userLowClearedAt : conv.userHighClearedAt;
    const baseMsgWhere = {
      conversationId: String(conversationId),
      [Op.or]: [
        { senderId: uid, deletedBySender: false },
        { receiverId: uid, deletedByReceiver: false }
      ],
      ...(clearedAt ? { createdAt: { [Op.gt]: new Date(clearedAt) } } : {})
    };

    // 游标模式（高并发推荐）：基于单调递增雪花 ID 做范围扫描，避免 OFFSET 全扫描与翻页漂移
    if (beforeId) {
      const rows = await DmMessage.findAll({
        where: {
          ...baseMsgWhere,
          id: { [Op.lt]: String(beforeId) }
        },
        include: [
          { model: User, as: 'sender', attributes: ['id', 'username', 'avatar'], required: false }
        ],
        order: [['id', 'DESC']],
        limit: limit + 1
      });

      const hasMore = rows.length > limit;
      const sliced = hasMore ? rows.slice(0, limit) : rows;
      const list = sliced.map(serializeMsg).reverse();
      return {
        list,
        total: null,
        hasMore,
        nextBeforeId: list.length > 0 ? list[0].id : null,
        pageNum: 1,
        pageSize: safeSize
      };
    }

    const { count, rows } = await DmMessage.findAndCountAll({
      where: baseMsgWhere,
      include: [
        { model: User, as: 'sender', attributes: ['id', 'username', 'avatar'], required: false }
      ],
      order: [['id', 'DESC']],
      offset,
      limit
    });

    const list = rows.map(serializeMsg).reverse();
    const hasMore = offset + rows.length < count;

    return {
      list,
      total: count,
      hasMore,
      nextBeforeId: list.length > 0 ? list[0].id : null,
      pageNum: safePage,
      pageSize: safeSize
    };
  }

  /**
   * 发送一条私聊消息（事务更新会话预览与对方未读数 + 实时推送 DM_MESSAGE 与未读汇总）
   */
  async sendMessage(conversationId, content, operator) {
    await userService.assertUserNotBanned(operator.userId, '发送私聊');

    const senderId = String(operator.userId);
    const conv = await DmConversation.findByPk(String(conversationId));
    if (!conv || (String(conv.userLowId) !== senderId && String(conv.userHighId) !== senderId)) {
      throw AppError.forbidden('无权向该会话发送消息');
    }

    const receiverIsLow = String(conv.userLowId) !== senderId;
    const receiverId = receiverIsLow ? String(conv.userLowId) : String(conv.userHighId);
    const trimmed = String(content).trim();
    const preview = trimmed.slice(0, 120);

    const createdMsg = await withTransaction(async (transaction) => {
      const msg = await DmMessage.create(
        {
          conversationId: String(conversationId),
          senderId,
          receiverId,
          content: trimmed,
          isRead: false
        },
        { transaction }
      );

      const updateFields = {
        lastMessageId: String(msg.id),
        lastMessagePreview: preview,
        lastMessageAt: msg.createdAt || new Date()
      };
      // SQL 原子自增，消除高并发多条私聊同时写入导致的未读计数丢失
      if (receiverIsLow) {
        updateFields.userLowUnread = literal('user_low_unread + 1');
      } else {
        updateFields.userHighUnread = literal('user_high_unread + 1');
      }

      await DmConversation.update(updateFields, {
        where: { id: String(conversationId) },
        transaction
      });

      return msg;
    });

    const payloadMsg = {
      id: String(createdMsg.id),
      conversationId: String(conversationId),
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

    // 失效接收方未读缓存并向接收方推送实时私聊事件 + 未读汇总
    await notificationService.invalidateUnreadSummaryCache(receiverId);
    const summary = await notificationService.getUnreadSummary(receiverId, { bypassCache: true });
    void notificationService.publishRealtimeEvent(`dm:${receiverId}`, {
      type: 'DM_MESSAGE',
      message: payloadMsg,
      summary
    });
    void notificationService.publishRealtimeEvent(`notify:${receiverId}`, {
      type: 'UNREAD_SUMMARY',
      summary
    });

    return payloadMsg;
  }

  /**
   * 单边删除私聊会话（清零本人未读数并记录 clearedAt，不影响对方记录；后续对方再发消息时自动重新浮现）
   */
  async deleteConversation(conversationId, currentUserId) {
    const uid = String(currentUserId);
    const conv = await DmConversation.findByPk(String(conversationId));
    if (!conv || (String(conv.userLowId) !== uid && String(conv.userHighId) !== uid)) {
      throw AppError.forbidden('无权操作该私聊会话');
    }

    const isLow = String(conv.userLowId) === uid;
    const now = new Date();
    await withTransaction(async (transaction) => {
      await DmConversation.update(
        isLow
          ? { userLowUnread: 0, userLowClearedAt: now }
          : { userHighUnread: 0, userHighClearedAt: now },
        { where: { id: String(conversationId) }, transaction }
      );
      await DmMessage.update(
        { isRead: true, readAt: now },
        {
          where: {
            conversationId: String(conversationId),
            receiverId: uid,
            isRead: false
          },
          transaction
        }
      );
    });

    await notificationService.invalidateUnreadSummaryCache(uid);
    const summary = await notificationService.getUnreadSummary(uid, { bypassCache: true });
    return { conversationId: String(conversationId), summary };
  }

  /**
   * 单边删除单条私聊消息（仅对当前用户隐藏，不影响对方聊天记录）
   */
  async deleteMessage(messageId, currentUserId) {
    const uid = String(currentUserId);
    const msg = await DmMessage.findByPk(String(messageId));
    if (!msg) throw AppError.notFound('私聊消息不存在');

    const isSender = String(msg.senderId) === uid;
    const isReceiver = String(msg.receiverId) === uid;
    if (!isSender && !isReceiver) {
      throw AppError.forbidden('无权删除该私聊消息');
    }

    await withTransaction(async (transaction) => {
      const patch = {};
      if (isSender) patch.deletedBySender = true;
      if (isReceiver) {
        patch.deletedByReceiver = true;
        if (!msg.isRead) {
          patch.isRead = true;
          patch.readAt = new Date();
        }
      }
      await DmMessage.update(patch, { where: { id: String(messageId) }, transaction });

      if (isReceiver && !msg.isRead) {
        const conv = await DmConversation.findByPk(String(msg.conversationId), { transaction });
        if (conv) {
          const isLow = String(conv.userLowId) === uid;
          await DmConversation.update(
            isLow
              ? { userLowUnread: literal('GREATEST(user_low_unread - 1, 0)') }
              : { userHighUnread: literal('GREATEST(user_high_unread - 1, 0)') },
            { where: { id: String(msg.conversationId) }, transaction }
          );
        }
      }
    });

    await notificationService.invalidateUnreadSummaryCache(uid);
    const summary = await notificationService.getUnreadSummary(uid, { bypassCache: true });
    return { messageId: String(messageId), summary };
  }
}

const service = new DmService();
service.canonicalUserPair = canonicalUserPair;

module.exports = service;
