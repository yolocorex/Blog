/*
 * @Description: 鉴权与权限校验中间件（职责单一：仅校验内存 AccessToken，Refresh 轮换交由 /auth/refresh）
 */
const jwt = require('jsonwebtoken');

const { redisClient } = require('../db/redis.js');
const { disconnectWs } = require('../app/socket.js');
const { AppError } = require('../common/AppError.js');
const { checkTagsUsage } = require('../service/articleTag.service');
const { isSystemTag } = require('../service/tag.service.js');
const { getRolePermissionCodes } = require('../service/user.service.js');

/**
 * 从请求头提取 Bearer AccessToken
 *
 * @param {import('koa').Context} ctx Koa 上下文
 * @returns {string} 提取出的原始 Token 字符串，未携带则返回空字符串
 */
function extractBearerToken(ctx) {
  const { authorization = '' } = ctx.request.headers;
  if (!authorization.startsWith('Bearer ')) return '';
  return authorization.slice(7).trim();
}

/**
 * 校验 AccessToken 签名及 Redis 在线会话/删除态/黑名单状态
 *
 * @param {string} accessToken Bearer AccessToken
 * @returns {Promise<object>} 校验通过的完整用户声明对象
 * @throws {AppError} 认证异常（40100 / 40101 / 40103）
 */
async function verifyAccessTokenState(accessToken) {
  if (!accessToken) {
    throw AppError.unauthorized();
  }

  let user;
  try {
    user = jwt.verify(accessToken, process.env.JWT_SECRET);
  } catch {
    throw AppError.unauthorized();
  }

  // 禁止拿 RefreshToken 当 AccessToken 访问业务接口
  if (user.tokenType === 'refresh') {
    throw AppError.unauthorized();
  }

  const { sessionId } = user;

  // 1. 检查账号是否已被软删除或被管理员锁定
  const [deletedStatus, lockedStatus] = await Promise.all([
    redisClient.get(`user_status:${user.userId}`),
    redisClient.get(`user_lock:${user.userId}`)
  ]);
  if (deletedStatus === 'deleted') {
    if (sessionId) await disconnectWs(user.userId, sessionId, 'userDeleted');
    throw AppError.accountDisabled();
  }
  if (lockedStatus === 'locked') {
    if (sessionId) await disconnectWs(user.userId, sessionId, 'accountLocked');
    throw AppError.accountDisabled('账号已被锁定，请联系管理员');
  }

  // 2. 检查当前 AccessToken jti 是否已被登出拉黑
  const blacklisted = await redisClient.get(`blacklist:${user.userId}:${user.jti}`);
  if (blacklisted === 'invalid') {
    throw AppError.unauthorized();
  }

  // 3. 核验 Redis 中当前活跃会话 jti（单点互踢保护）
  const activeJti = await redisClient.get(`refresh_token:user:${user.userId}`);
  if (!activeJti || activeJti !== user.jti) {
    if (sessionId) await disconnectWs(user.userId, sessionId, 'userKicked');
    throw AppError.authKicked();
  }

  return {
    ...user,
    sessionId
  };
}

/**
 * 强制鉴权中间件：仅校验短效 AccessToken，失效统一抛出 401 交由前端单飞刷新
 */
const auth = async (ctx, next) => {
  const accessToken = extractBearerToken(ctx);
  ctx.state.user = await verifyAccessTokenState(accessToken);
  await next();
};

/**
 * 可选鉴权中间件：携带有效 AccessToken 时挂载 ctx.state.user，未登录或失效时静默降级为游客态
 */
const optionalAuth = async (ctx, next) => {
  const accessToken = extractBearerToken(ctx);
  if (accessToken) {
    try {
      ctx.state.user = await verifyAccessTokenState(accessToken);
    } catch {
      ctx.state.user = null;
    }
  } else {
    ctx.state.user = null;
  }
  await next();
};

/**
 * 角色编码校验中间件（RBAC 推荐用法，如 requireRole('super_admin')）
 */
const requireRole = (...allowedCodes) => {
  const codeSet = new Set(allowedCodes);
  return async (ctx, next) => {
    const user = ctx.state.user;
    if (!user || !codeSet.has(user.roleCode)) {
      throw AppError.forbidden();
    }
    await next();
  };
};

/**
 * 权限编码校验中间件（超管直接放行，其余角色实时校验 role_routes 绑定权限）
 */
const requirePermission = (...requiredCodes) => {
  return async (ctx, next) => {
    const user = ctx.state.user;
    if (!user) throw AppError.unauthorized();
    if (user.roleCode === 'super_admin') {
      await next();
      return;
    }
    const permCodes = await getRolePermissionCodes(user.roleId);
    const permSet = new Set(permCodes);
    const matched = requiredCodes.every((code) => permSet.has(code));
    if (!matched) {
      throw AppError.forbidden();
    }
    await next();
  };
};

/**
 * 角色权限等级校验中间件工厂（数值越小权限越高：1 超管 / 2 普管 / 3 普通用户 / 4 游客）
 */
const hadAdminPermission = (level) => {
  return async (ctx, next) => {
    if (!ctx.state.user || ctx.state.user.role > level) {
      throw AppError.forbidden();
    }
    await next();
  };
};

/**
 * 校验标签修改/删除操作权限：超管全权；普管仅可操作非内置且未被文章引用的标签
 */
const checkTagPermission = async (ctx, next) => {
  const { role } = ctx.state.user || {};
  const { ids } = ctx.request.body || {};
  const { id } = ctx.params || ctx.request.params || {};

  if (role === 1) {
    await next();
    return;
  }

  if (role === 2) {
    const isBuiltin = await isSystemTag(id || ids);
    if (isBuiltin) {
      throw AppError.forbidden('内置标签仅超级管理员可操作');
    }

    const isUsed = await checkTagsUsage(id || ids);
    if (isUsed) {
      throw AppError.conflict('标签已被使用，无法修改或删除');
    }

    await next();
    return;
  }

  throw AppError.forbidden();
};

module.exports = {
  auth,
  optionalAuth,
  requireRole,
  requirePermission,
  hadAdminPermission,
  checkTagPermission
};
