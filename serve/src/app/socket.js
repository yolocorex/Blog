/*
 * @Description: 企业级 WebSocket 实时通道（评论、站内通知、一对一私聊、系统公告广播与单点踢下线）
 */
const WebSocket = require('ws');
const jwt = require('jsonwebtoken');
const logger = require('../common/logger');
const { redisClient } = require('../db/redis.js');
const notificationService = require('../service/notification.service.js');

const disableRealtimeSocial = process.env.ENABLE_COMMENT_MODULE === 'false';

/** 维护文章监听连接集合：Map<articleId, Set<WebSocket>> */
const articleClientsMap = new Map();
/** 维护在线用户连接集合：Map<userId, Set<WebSocket>> */
const userClientsMap = new Map();

let heartbeatTimer = null;
let wssInstance = null;

function cleanupWebSocket(ws) {
  if (!ws) return;

  if (ws.articleId && articleClientsMap.has(ws.articleId)) {
    const set = articleClientsMap.get(ws.articleId);
    set.delete(ws);
    if (set.size === 0) articleClientsMap.delete(ws.articleId);
  }

  if (ws.userId && userClientsMap.has(ws.userId)) {
    const set = userClientsMap.get(ws.userId);
    set.delete(ws);
    if (set.size === 0) userClientsMap.delete(ws.userId);
  }
}

/** 单用户最大并发 WS 连接数（防止多标签/异常重连耗尽内存） */
const MAX_CONNECTIONS_PER_USER = 5;

/** 单连接待发送缓冲区背压阈值（1MB，防止慢客户端积压拖垮事件循环） */
const MAX_BUFFERED_BYTES = 1024 * 1024;

function safeSend(ws, payloadObj) {
  if (ws && ws.readyState === WebSocket.OPEN && ws.bufferedAmount < MAX_BUFFERED_BYTES) {
    ws.send(JSON.stringify(payloadObj));
  }
}

function safeSendRaw(ws, rawText) {
  if (ws && ws.readyState === WebSocket.OPEN && ws.bufferedAmount < MAX_BUFFERED_BYTES) {
    ws.send(rawText);
  }
}

/**
 * 初始化 WebSocket 服务、心跳检测与 Redis Pub/Sub 实时订阅
 */
async function setupWebSocket(server, subClient) {
  const wss = new WebSocket.Server({ server });
  wssInstance = wss;

  wss.on('connection', async (ws, req) => {
    const url = req.url || '';
    const queryString = url.split('?')[1];
    const params = new URLSearchParams(queryString);
    const token = params.get('token');
    const { JWT_SECRET } = process.env;

    if (!token) {
      ws.close(1008, 'Missing token');
      return;
    }

    try {
      const user = jwt.verify(token, JWT_SECRET);
      if (user.tokenType === 'refresh') {
        ws.close(1008, 'Invalid token type');
        return;
      }

      const [activeJti, deletedStatus, lockedStatus] = await redisClient.mGet([
        `refresh_token:user:${user.userId}`,
        `user_status:${user.userId}`,
        `user_lock:${user.userId}`
      ]);
      if (deletedStatus === 'deleted' || lockedStatus === 'locked') {
        ws.close(4001, lockedStatus === 'locked' ? '账号已被锁定，请联系管理员' : '账号已停用');
        return;
      }
      if (!activeJti || activeJti !== user.jti) {
        ws.close(1008, '登录状态已失效，请重新登录');
        return;
      }

      ws.user = user;
      const uid = String(user.userId);
      if (!userClientsMap.has(uid)) userClientsMap.set(uid, new Set());
      const userSockets = userClientsMap.get(uid);
      while (userSockets.size >= MAX_CONNECTIONS_PER_USER) {
        const oldest = userSockets.values().next().value;
        if (!oldest) break;
        cleanupWebSocket(oldest);
        try {
          oldest.close(1008, '连接数超过上限，已释放较早连接');
        } catch {
          oldest.terminate();
        }
      }
      userSockets.add(ws);
      ws.userId = uid;

      // 连接建立后主动下发一次实时未读汇总
      if (!disableRealtimeSocial) {
        try {
          const summary = await notificationService.getUnreadSummary(uid);
          safeSend(ws, { type: 'UNREAD_SUMMARY', summary });
        } catch (err) {
          logger.warn({ err: err?.message, userId: uid }, 'ws_initial_unread_failed');
        }
      }
    } catch {
      ws.close(1008, '登录状态已失效，请重新登录');
      return;
    }

    ws.on('message', async (msg) => {
      try {
        const data = JSON.parse(String(msg));

        if (data.type === 'PING') {
          safeSend(ws, { type: 'PONG' });
          return;
        }

        if (data.type === 'INIT_USER') {
          const userId = String(ws.user.userId);
          if (!disableRealtimeSocial) {
            const summary = await notificationService.getUnreadSummary(userId);
            safeSend(ws, { type: 'UNREAD_SUMMARY', summary });
          }
        } else if (!disableRealtimeSocial && data.type === 'WATCH_ARTICLE' && data.articleId) {
          const articleId = String(data.articleId);
          if (!articleClientsMap.has(articleId)) articleClientsMap.set(articleId, new Set());
          articleClientsMap.get(articleId).add(ws);
          ws.articleId = articleId;
        } else if (!disableRealtimeSocial && data.type === 'UNWATCH_ARTICLE') {
          if (ws.articleId && articleClientsMap.has(ws.articleId)) {
            const set = articleClientsMap.get(ws.articleId);
            set.delete(ws);
            if (set.size === 0) articleClientsMap.delete(ws.articleId);
          }
          ws.articleId = null;
        }
      } catch (err) {
        logger.warn({ err: err?.message }, 'ws_message_parse_failed');
      }
    });

    ws.on('close', () => cleanupWebSocket(ws));
    ws.on('error', (err) => {
      cleanupWebSocket(ws);
      logger.error({ err: err?.message }, 'ws_client_error');
    });

    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });
  });

  // 订阅评论、通知、私聊与系统公告广播频道
  if (!disableRealtimeSocial && subClient) {
    await subClient.pSubscribe('comment:*', (message, channel) => {
      try {
        const articleId = channel.split(':')[1];
        const clients = articleClientsMap.get(articleId);
        if (!clients) return;
        for (const client of clients) {
          safeSendRaw(client, message);
        }
      } catch (err) {
        logger.error({ err: err?.message }, 'ws_comment_channel_error');
      }
    });

    await subClient.pSubscribe('notify:*', (message, channel) => {
      try {
        const userId = channel.split(':')[1];
        const clients = userClientsMap.get(userId);
        if (!clients) return;
        for (const client of clients) {
          safeSendRaw(client, message);
        }
      } catch (err) {
        logger.error({ err: err?.message }, 'ws_notify_channel_error');
      }
    });

    await subClient.pSubscribe('dm:*', (message, channel) => {
      try {
        const userId = channel.split(':')[1];
        const clients = userClientsMap.get(userId);
        if (!clients) return;
        for (const client of clients) {
          safeSendRaw(client, message);
        }
      } catch (err) {
        logger.error({ err: err?.message }, 'ws_dm_channel_error');
      }
    });

    await subClient.subscribe('announcement:broadcast', (message) => {
      try {
        wss.clients.forEach((client) => {
          safeSendRaw(client, message);
        });
      } catch (err) {
        logger.error({ err: err?.message }, 'ws_announcement_channel_error');
      }
    });
  }

  wss.on('error', (err) => {
    logger.error({ err: err?.message }, 'ws_server_error');
  });

  heartbeatTimer = setInterval(() => {
    wss.clients.forEach((client) => {
      if (!client.isAlive) {
        cleanupWebSocket(client);
        client.terminate();
        return;
      }
      client.isAlive = false;
      client.ping();
    });
  }, 30000);
}

function closeWebSocket() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  articleClientsMap.clear();
  userClientsMap.clear();

  if (!wssInstance) return Promise.resolve();
  return new Promise((resolve) => {
    wssInstance.close(() => {
      wssInstance = null;
      resolve();
    });
  });
}

async function disconnectWs(userId, sessionId = null, type = 'tokenInvalid') {
  const key = String(userId);
  const messageMap = {
    tokenInvalid: '登录状态失效，请重新登录',
    tokenReplay: '检测到登录凭据异常，已强制下线',
    userDeleted: '账号已被删除，无法继续使用',
    userKicked: '账号已在其他设备登录',
    userLogout: '用户已登出',
    passwordReset: '密码已重置，请重新登录',
    passwordChanged: '密码已修改，请重新登录',
    sessionRevoked: '登录会话已失效，请重新登录',
    accountLocked: '账号已被管理员锁定，强制下线'
  };
  const message = messageMap[type] || messageMap.tokenInvalid;

  const clients = userClientsMap.get(key);
  if (!clients || clients.size === 0) return;

  const disconnectAll =
    !sessionId ||
    type === 'userDeleted' ||
    type === 'passwordReset' ||
    type === 'passwordChanged' ||
    type === 'tokenReplay' ||
    type === 'accountLocked';

  for (const client of Array.from(clients)) {
    if (client.readyState !== WebSocket.OPEN) continue;

    const clientSessionId = client.user?.sessionId;
    if (disconnectAll || clientSessionId === sessionId) {
      client.send(JSON.stringify({ type: 'LOGOUT', message }));
      client.close(4001, message);
      cleanupWebSocket(client);
    }
  }
}

/**
 * 获取当前内存 WebSocket 实时在线用户数与连接数（供超管系统健康看板展示）
 *
 * @returns {{ onlineUsers: number, onlineConnections: number }}
 */
function getOnlineStats() {
  let onlineConnections = 0;
  for (const clients of userClientsMap.values()) {
    onlineConnections += clients.size;
  }
  return {
    onlineUsers: userClientsMap.size,
    onlineConnections
  };
}

module.exports = {
  setupWebSocket,
  closeWebSocket,
  disconnectWs,
  getOnlineStats
};
