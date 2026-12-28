/**
 * @fileoverview 基于 Redis Lua 单 RTT 原子脚本的高并发限流守卫（RateLimitGuard）
 * @description
 *   - 保护登录、刷新、验证码发送、文件上传、阅读上报等高频或敏感入口；
 *   - 自动注入标准 `X-RateLimit-Limit`、`X-RateLimit-Remaining` 与超限时的 `Retry-After` 响应头；
 *   - 遵循高可用 Fail-Open 策略：Redis 瞬断抖动时记录告警并降级放行，防止缓存故障引发全站雪崩。
 */
import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { RATE_LIMIT_KEY } from '../constants/metadata.constants';
import { AppError } from '../errors/app.error';
import { AppLoggerService } from '../logger/app-logger.service';
import type { AuthenticatedRequest, RateLimitMetadata } from '../types';
import { RedisService } from '../../database/redis/redis.service';

@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redisService: RedisService,
    private readonly logger: AppLoggerService
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.getAllAndOverride<RateLimitMetadata | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass()
    ]);

    if (!meta) {
      return true;
    }

    const http = context.switchToHttp();
    const req = http.getRequest<AuthenticatedRequest>();
    const res = http.getResponse<Response>();

    const windowSeconds = meta.windowSeconds ?? 60;
    const max = meta.max ?? 60;
    const ip = req.ip || 'unknown';

    let dimensionValue = ip;
    if (meta.dimension === 'user' && req.user?.userId) {
      dimensionValue = `u:${req.user.userId}`;
    } else if (meta.dimension === 'ip_and_path') {
      dimensionValue = `${ip}:${req.path}`;
    }

    const key = `ratelimit:${meta.prefix}:${dimensionValue}`;
    let exceeded = false;

    try {
      const { current, ttl } = await this.redisService.atomicFixedWindowIncr(key, windowSeconds);
      const remaining = Math.max(0, max - current);

      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', String(remaining));

      if (current > max) {
        res.setHeader('Retry-After', String(ttl > 0 ? ttl : windowSeconds));
        exceeded = true;
      }
    } catch (err: unknown) {
      this.logger.warn(
        { key, err: err instanceof Error ? err.message : String(err) },
        'rate_limit_redis_degraded'
      );
    }

    if (exceeded) {
      throw AppError.tooManyRequests();
    }

    return true;
  }
}
