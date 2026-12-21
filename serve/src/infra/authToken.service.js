/*
 * @Description: 企业级双 Token 鉴权基础设施（AccessToken 短效内存 + RefreshToken HttpOnly Cookie 轮换与重放检测）
 */
const jwt = require('jsonwebtoken');
const { randomUUID } = require('crypto');

const { redisClient } = require('../db/redis.js');
const { disconnectWs } = require('../app/socket.js');
const { AppError } = require('../common/AppError.js');

/** RefreshToken Cookie 名称 */
const REFRESH_COOKIE_NAME = 'refresh_token';

/** 已消费 RefreshToken 重放检测窗口（秒） */
const REFRESH_USED_TTL_SECONDS = 5 * 60;

/**
 * 解析 RefreshToken 过期天数（默认 7 天）
 *
 * @returns {number} 有效天数
 */
function getRefreshTtlDays() {
  const days = Number(process.env.REDIS_TOKEN_CACHE_TTL);
  return Number.isFinite(days) && days > 0 ? days : 7;
}

/**
 * 解析登出 AccessToken 黑名单保留分钟数（默认 15 分钟）
 *
 * @returns {number} 保留分钟数
 */
function getBlacklistTtlMinutes() {
  const minutes = Number(process.env.BLACK_JTI_CACHE_TTL);
  return Number.isFinite(minutes) && minutes > 0 ? minutes : 15;
}

/**
 * 构造 RefreshToken 的 HttpOnly Cookie 属性
 *
 * @param {boolean} [clear=false] 是否为清除 Cookie（maxAge 置 0）
 * @returns {import('cookies').SetOption} Koa cookies.set 配置项
 */
function getRefreshCookieOptions(clear = false) {
  const isProd = process.env.NODE_ENV === 'production';
  const cookiePath = process.env.AUTH_COOKIE_PATH || '/';
  const maxAgeMs = clear ? 0 : 1000 * 60 * 60 * 24 * getRefreshTtlDays();

  return {
    httpOnly: true, // 前端 JS 不可读取，阻断 XSS 窃取长效凭据
    secure: isProd, // 生产 HTTPS 强制加密传输；本地 HTTP 开发为 false
    sameSite: 'lax', // 防 CSRF 同时兼容正常站外导航跳转
    path: cookiePath,
    maxAge: maxAgeMs
  };
}

/**
 * 签发双 Token、写入 Redis 会话并将 RefreshToken 写入 HttpOnly Cookie
 *
 * @param {import('koa').Context} ctx Koa 请求上下文
 * @param {object} userInfo 登录用户关键信息
 * @param {number|string} userInfo.userId 用户 ID
 * @param {string} userInfo.username 用户名
 * @param {string} userInfo.email 邮箱
 * @param {string} [userInfo.avatar] 头像地址
 * @param {string} [userInfo.roleId] 角色雪花 ID
 * @param {string} [userInfo.roleCode] 角色编码（如 super_admin / admin / user）
 * @param {string} [userInfo.roleName] 角色名称
 * @param {number} userInfo.role 角色等级（1 超管 / 2 普管 / 3 普通用户）
 * @param {string[]} [userInfo.permissions] 权限编码集合
 * @param {boolean} userInfo.banned 是否禁言
 * @param {string} [userInfo.sessionId] 复用既有会话 ID；首次登录自动生成
 * @returns {Promise<{ accessToken: string, refreshToken: string, jti: string, sessionId: string }>} 签发结果
 */
async function issueSessionTokens(ctx, userInfo) {
  const { ACCESS_EXPIRE = '15m', REFRESH_EXPIRE = '7d', JWT_SECRET } = process.env;
  const jti = randomUUID();
  const sessionId = userInfo.sessionId || randomUUID();

  const basePayload = {
    userId: String(userInfo.userId),
    username: userInfo.username,
    email: userInfo.email,
    avatar: userInfo.avatar || '',
    roleId: userInfo.roleId ? String(userInfo.roleId) : String(userInfo.role || 3),
    roleCode:
      userInfo.roleCode ||
      (userInfo.role === 1 ? 'super_admin' : userInfo.role === 2 ? 'admin' : 'user'),
    roleName: userInfo.roleName || '',
    role: userInfo.role,
    banned: Boolean(userInfo.banned),
    jti,
    sessionId
  };

  // 短效 AccessToken（前端仅驻留内存，零 Storage 落盘）
  const accessToken = jwt.sign({ ...basePayload, tokenType: 'access' }, JWT_SECRET, {
    expiresIn: ACCESS_EXPIRE
  });

  // 长效 RefreshToken（仅存 HttpOnly Cookie，参与单次使用轮换）
  const refreshToken = jwt.sign({ ...basePayload, tokenType: 'refresh' }, JWT_SECRET, {
    expiresIn: REFRESH_EXPIRE
  });

  // Redis v5 必须使用对象语法 { EX } 且显式 await，防止写入失败静默丢失
  const ttlSeconds = 60 * 60 * 24 * getRefreshTtlDays();
  await redisClient.set(`refresh_token:user:${userInfo.userId}`, jti, { EX: ttlSeconds });

  ctx.cookies.set(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions(false));

  return { accessToken, refreshToken, jti, sessionId };
}

/**
 * 清除浏览器中的 RefreshToken Cookie
 *
 * @param {import('koa').Context} ctx Koa 请求上下文
 */
function clearRefreshCookie(ctx) {
  ctx.cookies.set(REFRESH_COOKIE_NAME, '', getRefreshCookieOptions(true));
}

/**
 * 吊销指定用户的全部在线会话（用于密码修改/重置、删除用户、重放攻击处置）
 *
 * @param {number|string} userId 用户 ID
 * @param {object} [options] 附加选项
 * @param {string} [options.jti] 当前需立即拉黑的 AccessToken jti
 * @param {string} [options.sessionId] 需断开的 WebSocket 会话 ID
 * @param {string} [options.reason='sessionRevoked'] 断开原因标识
 * @returns {Promise<void>}
 */
async function revokeAllUserSessions(userId, options = {}) {
  const { jti, sessionId, reason = 'sessionRevoked' } = options;
  const tasks = [redisClient.del(`refresh_token:user:${userId}`)];

  if (jti) {
    tasks.push(
      redisClient.set(`blacklist:${userId}:${jti}`, 'invalid', {
        EX: 60 * getBlacklistTtlMinutes()
      })
    );
  }

  await Promise.all(tasks);
  // 无论是否传入特定 sessionId，均通知 WS 断开（未传 sessionId 时断开该用户全部在线连接）
  await disconnectWs(userId, sessionId || null, reason);
}

/**
 * 退出当前会话并清除 HttpOnly Cookie 与 Redis 会话态
 *
 * @param {import('koa').Context} ctx Koa 请求上下文
 * @param {object|null} [userState] 当前已解析的用户态（AccessToken 过期时允许为空，仍可按 Cookie 吊销）
 * @returns {Promise<void>}
 */
async function revokeCurrentSession(ctx, userState) {
  const { JWT_SECRET } = process.env;
  let targetUserId = userState?.userId || null;
  const targetJti = userState?.jti || null;
  let targetSessionId = userState?.sessionId || null;

  // 若 AccessToken 已过期但 Cookie 仍有效，则从 RefreshToken 兜底提取用户身份完成吊销
  if (!targetUserId) {
    const cookieToken = ctx.cookies.get(REFRESH_COOKIE_NAME);
    if (cookieToken) {
      try {
        const decoded = jwt.verify(cookieToken, JWT_SECRET);
        targetUserId = decoded.userId;
        targetSessionId = decoded.sessionId || null;
      } catch {
        // 无效或过期 Cookie 直接清除即可
      }
    }
  }

  clearRefreshCookie(ctx);

  if (targetUserId) {
    await revokeAllUserSessions(targetUserId, {
      jti: targetJti,
      sessionId: targetSessionId,
      reason: 'userLogout'
    });
  }
}

/**
 * 执行 RefreshToken 单次轮换（Rotation）并检测重放攻击
 *
 * 核心不变量：
 * 1. 每个 RefreshToken 仅允许消费一次；消费后旧 jti 写入短期 `refresh_used:{jti}` 标记；
 * 2. 若旧 jti 被二次提交，判定为凭据泄露/重放攻击，立即吊销该用户全会话并清除 Cookie；
 * 3. 轮换成功后基于数据库最新用户资料重新签发双 Token，防止角色/禁言状态滞后。
 *
 * @param {import('koa').Context} ctx Koa 请求上下文
 * @param {(query: { id: number|string }) => Promise<object|null>} loadUserById 查询数据库最新用户信息函数
 * @returns {Promise<{ accessToken: string, user: object }>} 新签发的内存 AccessToken 与最新用户资料
 * @throws {object} 业务认证错误对象（tokenInvalidError / tokenReplayError / userOfflineError / userKickedError）
 */
async function rotateRefreshToken(ctx, loadUserById) {
  const { JWT_SECRET } = process.env;
  const rawRefreshToken = ctx.cookies.get(REFRESH_COOKIE_NAME);

  if (!rawRefreshToken) {
    throw AppError.unauthorized();
  }

  let decoded;
  try {
    decoded = jwt.verify(rawRefreshToken, JWT_SECRET);
  } catch {
    clearRefreshCookie(ctx);
    throw AppError.unauthorized();
  }

  // 禁止拿 AccessToken 冒充 RefreshToken
  if (decoded.tokenType === 'access') {
    clearRefreshCookie(ctx);
    throw AppError.unauthorized();
  }

  const { userId, jti, sessionId } = decoded;

  // 1. 拦截已软删除或已锁定用户
  const [deletedStatus, lockedStatus] = await Promise.all([
    redisClient.get(`user_status:${userId}`),
    redisClient.get(`user_lock:${userId}`)
  ]);
  if (deletedStatus === 'deleted') {
    clearRefreshCookie(ctx);
    await revokeAllUserSessions(userId, { sessionId, reason: 'userDeleted' });
    throw AppError.accountDisabled();
  }
  if (lockedStatus === 'locked') {
    clearRefreshCookie(ctx);
    await revokeAllUserSessions(userId, { sessionId, reason: 'accountLocked' });
    throw AppError.accountDisabled('账号已被锁定，请联系管理员');
  }

  // 2. 重放攻击检测：若该 jti 已被消费过，说明 RefreshToken 可能被窃取，立刻强制全会话下线
  const alreadyUsed = await redisClient.get(`refresh_used:${jti}`);
  if (alreadyUsed) {
    clearRefreshCookie(ctx);
    await revokeAllUserSessions(userId, { sessionId, reason: 'tokenReplay' });
    throw AppError.authReplay();
  }

  // 3. 核验 Redis 中当前活跃会话 jti（单点互踢保护）
  const activeJti = await redisClient.get(`refresh_token:user:${userId}`);
  if (!activeJti || activeJti !== jti) {
    clearRefreshCookie(ctx);
    if (sessionId) {
      await disconnectWs(userId, sessionId, 'userKicked');
    }
    throw AppError.authKicked();
  }

  // 4. 从数据库加载最新用户状态，防止角色变更、锁定或禁言后继续持旧声明刷新
  const latestUser = await loadUserById({ id: userId });
  if (!latestUser) {
    clearRefreshCookie(ctx);
    await revokeAllUserSessions(userId, { sessionId, reason: 'userDeleted' });
    throw AppError.accountDisabled();
  }
  if (latestUser.isLocked) {
    clearRefreshCookie(ctx);
    await revokeAllUserSessions(userId, { sessionId, reason: 'accountLocked' });
    throw AppError.accountDisabled('账号已被锁定，请联系管理员');
  }

  // 5. 标记旧 jti 已消费（用于检测后续重放），并轮换签发全新双 Token
  await redisClient.set(`refresh_used:${jti}`, '1', { EX: REFRESH_USED_TTL_SECONDS });

  const freshUserInfo = {
    userId: String(latestUser.id),
    username: latestUser.username,
    email: latestUser.email,
    avatar: latestUser.avatar || '',
    roleId: latestUser.roleId ? String(latestUser.roleId) : String(latestUser.role || 3),
    roleCode: latestUser.roleCode || 'user',
    roleName: latestUser.roleName || '普通用户',
    role: latestUser.role,
    banned: Boolean(latestUser.banned),
    bio: latestUser.bio || '',
    lastLoginAt: latestUser.lastLoginAt || null,
    createdAt: latestUser.createdAt
  };

  const { accessToken } = await issueSessionTokens(ctx, { ...freshUserInfo, sessionId });

  return {
    accessToken,
    user: freshUserInfo
  };
}

module.exports = {
  REFRESH_COOKIE_NAME,
  getRefreshCookieOptions,
  issueSessionTokens,
  clearRefreshCookie,
  revokeAllUserSessions,
  revokeCurrentSession,
  rotateRefreshToken
};
