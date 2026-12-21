/*
 * @Description: 基于 Redis 的分级接口限流中间件（防暴力破解、验证码轰炸与阅读量刷量）
 */
const { redisClient } = require('../db/redis.js');
const logger = require('../common/logger.js');
const { AppError } = require('../common/AppError.js');

/**
 * 创建固定时间窗口限流中间件（当 Redis 短暂异常时采用 fail-open 策略，避免限流组件拖垮主站）
 */
function createRateLimiter({ prefix, windowSeconds = 60, max = 60, keyGenerator }) {
  return async (ctx, next) => {
    const dimension = keyGenerator ? keyGenerator(ctx) : ctx.ip || 'unknown';
    const key = `ratelimit:${prefix}:${dimension}`;

    let exceeded = false;
    try {
      const current = await redisClient.incr(key);
      if (current === 1) {
        await redisClient.expire(key, windowSeconds);
      }

      const remaining = Math.max(0, max - current);
      ctx.set('X-RateLimit-Limit', String(max));
      ctx.set('X-RateLimit-Remaining', String(remaining));

      if (current > max) {
        const ttl = await redisClient.ttl(key);
        ctx.set('Retry-After', String(ttl > 0 ? ttl : windowSeconds));
        exceeded = true;
      }
    } catch (err) {
      // Redis 短暂抖动时降级放行，保障高可用，同时记录告警日志
      logger.warn({ err: err?.message, key }, 'rate_limit_redis_degraded');
    }

    if (exceeded) {
      throw AppError.tooManyRequests();
    }

    await next();
  };
}

module.exports = {
  createRateLimiter
};
