/*
 * @Description: 企业级防暴力破解登录与账户锁定安全引擎（IP 失败护栏 + 账号阶梯式自动锁定 + Redis 快速拦截 + DB 持久化协同）
 */
const { redisClient } = require('../db/redis');
const { user: User } = require('../model/index');
const { AppError } = require('../common/AppError');
const logger = require('../common/logger');

/** 默认安全策略（支持通过环境变量覆盖调优） */
const LOGIN_MAX_ATTEMPTS = Math.max(3, Number(process.env.LOGIN_MAX_ATTEMPTS) || 5);
const LOGIN_WINDOW_SECONDS = Math.max(60, Number(process.env.LOGIN_WINDOW_SECONDS) || 15 * 60);
const LOGIN_IP_MAX_ATTEMPTS = Math.max(10, Number(process.env.LOGIN_IP_MAX_ATTEMPTS) || 20);
const LOGIN_IP_BLOCK_SECONDS = Math.max(60, Number(process.env.LOGIN_IP_BLOCK_SECONDS) || 30 * 60);
const LOCK_LEVEL_TTL_SECONDS = 24 * 60 * 60;

/** 阶梯锁定时长（分钟）：第 1 轮 15 分钟 -> 第 2 轮 30 分钟 -> 第 3 轮及以上 60 分钟 */
function getProgressiveLockMinutes(level) {
  const n = Math.max(1, Number(level) || 1);
  if (n === 1) return 15;
  if (n === 2) return 30;
  return 60;
}

/** 规范化登录标识符（用户名/邮箱统一小写去空格） */
function normalizeIdentifier(identifier) {
  return String(identifier || '')
    .trim()
    .toLowerCase();
}

/** 规范化 IP 地址 */
function normalizeIp(ip) {
  return String(ip || 'unknown')
    .trim()
    .replace(/^::ffff:/, '');
}

/** 格式化剩余锁定时长文案 */
function formatRemainingDuration(ms) {
  const totalSec = Math.max(1, Math.ceil(ms / 1000));
  if (totalSec < 60) return `${totalSec} 秒`;
  const mins = Math.ceil(totalSec / 60);
  if (mins < 60) return `${mins} 分钟`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) {
    return remMins > 0 ? `${hours} 小时 ${remMins} 分钟` : `${hours} 小时`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours > 0 ? `${days} 天 ${remHours} 小时` : `${days} 天`;
}

/**
 * 纯函数解析用户当前有效锁定状态（定时锁定到期自动视为已解锁）
 *
 * @param {object|null} user 用户记录（含 isLocked / lockType / lockedUntil / lockReason / failedLoginAttempts）
 * @param {number} [nowMs=Date.now()] 当前毫秒时间戳
 */
function resolveEffectiveLockState(user, nowMs = Date.now()) {
  if (!user || !user.isLocked) {
    return {
      isLocked: false,
      lockType: null,
      lockedUntil: null,
      lockReason: null,
      failedLoginAttempts: Number(user?.failedLoginAttempts || 0),
      expired: false
    };
  }

  const untilRaw = user.lockedUntil || null;
  if (untilRaw) {
    const untilMs = new Date(untilRaw).getTime();
    if (Number.isFinite(untilMs) && untilMs <= nowMs) {
      return {
        isLocked: false,
        lockType: null,
        lockedUntil: null,
        lockReason: null,
        failedLoginAttempts: 0,
        expired: true
      };
    }
  }

  return {
    isLocked: true,
    lockType: user.lockType || 'manual',
    lockedUntil: untilRaw,
    lockReason: user.lockReason || null,
    failedLoginAttempts: Number(user.failedLoginAttempts || 0),
    expired: false
  };
}

/** 生成账号维度规范化键段：命中真实用户时统一按 uid:<id> 聚合，防止交替使用用户名与邮箱绕过次数阈值 */
function getAccountKeyPart(identifier, user) {
  if (user?.id) {
    return `uid:${String(user.id)}`;
  }
  return normalizeIdentifier(identifier);
}

/** 构造 Redis 键名 */
function keysFor(identifier, ip, user = null) {
  const acct = getAccountKeyPart(identifier, user);
  const cleanIp = normalizeIp(ip);
  return {
    ipFail: `login:fail:ip:${cleanIp}`,
    ipBlock: `login:block:ip:${cleanIp}`,
    acctFail: `login:fail:acct:${acct}`,
    acctLock: `login:lock:acct:${acct}`,
    acctLevel: `login:lock_level:acct:${acct}`
  };
}

function userLockCacheKey(userId) {
  return `user_lock:${String(userId)}`;
}

/**
 * 同步写入用户快速锁定拦截缓存（供 auth.middleware 与 refresh 毫秒级拦截）
 */
async function syncUserLockCache(userId, lockedUntil = null) {
  if (!userId || !redisClient || !redisClient.isOpen) return;
  try {
    const key = userLockCacheKey(userId);
    if (lockedUntil) {
      const ttlSec = Math.max(1, Math.ceil((new Date(lockedUntil).getTime() - Date.now()) / 1000));
      await redisClient.set(key, 'locked', { EX: ttlSec });
    } else {
      // 永久锁定写入无过期标记（解锁时显式删除）
      await redisClient.set(key, 'locked');
    }
  } catch (err) {
    logger.warn({ err: err?.message, userId }, 'sync_user_lock_cache_failed');
  }
}

/**
 * 清除用户快速锁定拦截缓存
 */
async function clearUserLockCache(userId) {
  if (!userId || !redisClient || !redisClient.isOpen) return;
  try {
    await redisClient.del(userLockCacheKey(userId));
  } catch (err) {
    logger.warn({ err: err?.message, userId }, 'clear_user_lock_cache_failed');
  }
}

/**
 * 构造拒绝登录的清晰错误文案
 */
function buildLockedError(lockState) {
  const isManual = lockState.lockType === 'manual';
  const reasonPart = lockState.lockReason ? `，原因：${lockState.lockReason}` : '';
  if (lockState.lockedUntil) {
    const remMs = new Date(lockState.lockedUntil).getTime() - Date.now();
    const remText = formatRemainingDuration(remMs);
    if (isManual) {
      return AppError.forbidden(
        `账号已被管理员锁定禁止登录，预计 ${remText} 后自动解锁${reasonPart}`
      );
    }
    return AppError.tooManyRequests(
      `登录失败次数过多，账号已临时锁定，请 ${remText} 后重试或通过找回密码/联系管理员解锁`
    );
  }
  return AppError.forbidden(`账号已被管理员永久锁定禁止登录${reasonPart}，请联系管理员解除锁定`);
}

/**
 * 登录前置安全护栏：依次校验 IP 封禁态、DB 持久化锁定态（含定时到期惰性解锁）与 Redis 自动锁定态
 */
async function assertLoginAllowed({ identifier, ip, user }) {
  const k = keysFor(identifier, ip, user);

  // 1. 检查 IP 临时封禁
  if (redisClient && redisClient.isOpen) {
    try {
      const ipBlocked = await redisClient.get(k.ipBlock);
      if (ipBlocked) {
        const ttl = await redisClient.ttl(k.ipBlock);
        const remText = formatRemainingDuration((ttl > 0 ? ttl : LOGIN_IP_BLOCK_SECONDS) * 1000);
        throw AppError.tooManyRequests(`当前网络登录异常尝试过多，请 ${remText} 后再试`);
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      logger.warn({ err: err?.message }, 'login_ip_block_check_degraded');
    }
  }

  // 2. 检查 DB 持久化账户锁定状态（优先保障管理员手动锁定与跨重启自动锁定）
  if (user) {
    const lockState = resolveEffectiveLockState(user);
    if (lockState.expired) {
      await User.update(
        {
          isLocked: false,
          lockType: null,
          lockedUntil: null,
          lockReason: null,
          failedLoginAttempts: 0
        },
        { where: { id: String(user.id) } }
      );
      await clearUserLockCache(user.id);
    } else if (lockState.isLocked) {
      throw buildLockedError(lockState);
    }
  }

  // 3. 检查 Redis 标识符维度自动锁定（对不存在的账号同样生效，防止账号枚举）
  if (redisClient && redisClient.isOpen) {
    try {
      const redisLocked = await redisClient.get(k.acctLock);
      if (redisLocked) {
        const ttl = await redisClient.ttl(k.acctLock);
        const remText = formatRemainingDuration((ttl > 0 ? ttl : 900) * 1000);
        throw AppError.tooManyRequests(
          `登录失败次数过多，账号已临时锁定，请 ${remText} 后重试或联系管理员解锁`
        );
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      logger.warn({ err: err?.message }, 'login_acct_lock_check_degraded');
    }
  }
}

/**
 * 记录一次登录密码校验失败：累加 IP/账号计数并在达到阈值时触发阶梯式自动锁定
 */
async function recordLoginFailure({ identifier, ip, user }) {
  const k = keysFor(identifier, ip, user);
  let acctFailures = 1;

  if (redisClient && redisClient.isOpen) {
    try {
      // 累加 IP 失败桶
      const ipFails = await redisClient.incr(k.ipFail);
      if (ipFails === 1) {
        await redisClient.expire(k.ipFail, LOGIN_WINDOW_SECONDS);
      }
      if (ipFails >= LOGIN_IP_MAX_ATTEMPTS) {
        await redisClient.set(k.ipBlock, '1', { EX: LOGIN_IP_BLOCK_SECONDS });
        logger.warn({ ip: normalizeIp(ip), ipFails }, 'login_ip_blocked_bruteforce');
      }

      // 累加账号标识失败桶
      acctFailures = await redisClient.incr(k.acctFail);
      if (acctFailures === 1) {
        await redisClient.expire(k.acctFail, LOGIN_WINDOW_SECONDS);
      }
    } catch (err) {
      logger.warn({ err: err?.message }, 'login_failure_redis_degraded');
      acctFailures = Number(user?.failedLoginAttempts || 0) + 1;
    }
  } else {
    acctFailures = Number(user?.failedLoginAttempts || 0) + 1;
  }

  // 达到阈值：触发阶梯式自动锁定
  if (acctFailures >= LOGIN_MAX_ATTEMPTS) {
    let lockLevel = 1;
    if (redisClient && redisClient.isOpen) {
      try {
        lockLevel = await redisClient.incr(k.acctLevel);
        if (lockLevel === 1) {
          await redisClient.expire(k.acctLevel, LOCK_LEVEL_TTL_SECONDS);
        }
      } catch {
        lockLevel = 1;
      }
    }

    const lockMinutes = getProgressiveLockMinutes(lockLevel);
    const lockSeconds = lockMinutes * 60;
    const lockedUntil = new Date(Date.now() + lockSeconds * 1000);
    const lockReason = `连续 ${acctFailures} 次登录失败触发防暴力破解保护（第 ${lockLevel} 轮）`;

    if (redisClient && redisClient.isOpen) {
      try {
        await Promise.all([
          redisClient.set(k.acctLock, 'auto', { EX: lockSeconds }),
          redisClient.del(k.acctFail)
        ]);
      } catch (err) {
        logger.warn({ err: err?.message }, 'login_autolock_redis_write_failed');
      }
    }

    if (user?.id) {
      await User.update(
        {
          isLocked: true,
          lockType: 'auto',
          lockedUntil,
          lockReason,
          failedLoginAttempts: acctFailures
        },
        { where: { id: String(user.id) } }
      );
      await syncUserLockCache(user.id, lockedUntil);
    }

    logger.warn(
      {
        identifier: normalizeIdentifier(identifier),
        userId: user?.id ? String(user.id) : null,
        ip: normalizeIp(ip),
        lockLevel,
        lockMinutes
      },
      'login_account_auto_locked'
    );

    return {
      locked: true,
      remainingAttempts: 0,
      lockMinutes,
      lockedUntil
    };
  }

  // 未达阈值：同步真实用户失败次数至 DB 供后台风险展示
  if (user?.id) {
    await User.update(
      { failedLoginAttempts: acctFailures },
      { where: { id: String(user.id) } }
    ).catch((err) => {
      logger.warn({ err: err?.message, userId: user.id }, 'update_failed_attempts_error');
    });
  }

  return {
    locked: false,
    remainingAttempts: Math.max(0, LOGIN_MAX_ATTEMPTS - acctFailures),
    lockMinutes: 0,
    lockedUntil: null
  };
}

/**
 * 清理指定账号的防暴破失败计数与锁定缓存（用于登录成功、重置密码或管理员一键解锁）
 *
 * @param {{ identifiers?: string[], userId?: string|null, clearManualLock?: boolean }} params
 */
async function clearLoginSecurityState({
  identifiers = [],
  userId = null,
  clearManualLock = false
}) {
  const uniqueIds = [...new Set(identifiers.map(normalizeIdentifier).filter(Boolean))];
  if (userId) {
    uniqueIds.push(`uid:${String(userId)}`);
  }

  if (redisClient && redisClient.isOpen) {
    const keysToDelete = [];
    for (const id of uniqueIds) {
      keysToDelete.push(
        `login:fail:acct:${id}`,
        `login:lock:acct:${id}`,
        `login:lock_level:acct:${id}`
      );
    }
    if (userId && clearManualLock) {
      keysToDelete.push(userLockCacheKey(userId));
    }
    if (keysToDelete.length > 0) {
      try {
        await redisClient.del(keysToDelete);
      } catch (err) {
        logger.warn({ err: err?.message }, 'clear_login_security_redis_failed');
      }
    }
  }

  if (userId) {
    if (clearManualLock) {
      await User.update(
        {
          isLocked: false,
          lockType: null,
          lockedUntil: null,
          lockReason: null,
          failedLoginAttempts: 0
        },
        { where: { id: String(userId) } }
      );
      await clearUserLockCache(userId);
    } else {
      // 仅清零失败次数与防暴破自动锁（保留管理员手动锁定，且绝不误删手动锁的 Redis 快速拦截键）
      const [autoUnlocked] = await User.update(
        {
          isLocked: false,
          lockType: null,
          lockedUntil: null,
          lockReason: null,
          failedLoginAttempts: 0
        },
        { where: { id: String(userId), lockType: 'auto' } }
      );
      await User.update({ failedLoginAttempts: 0 }, { where: { id: String(userId) } });
      if (autoUnlocked > 0) {
        await clearUserLockCache(userId);
      }
    }
  }
}

module.exports = {
  LOGIN_MAX_ATTEMPTS,
  LOGIN_WINDOW_SECONDS,
  LOGIN_IP_MAX_ATTEMPTS,
  LOGIN_IP_BLOCK_SECONDS,
  getProgressiveLockMinutes,
  getAccountKeyPart,
  normalizeIdentifier,
  formatRemainingDuration,
  resolveEffectiveLockState,
  syncUserLockCache,
  clearUserLockCache,
  assertLoginAllowed,
  recordLoginFailure,
  clearLoginSecurityState
};
