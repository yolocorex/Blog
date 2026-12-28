/**
 * @fileoverview 全局默认安全 JWT 鉴权守卫（JwtAuthGuard — Default-Deny 架构）
 * @description
 *   多人协同安全核心保障：
 *   - 默认拦截全站所有接口，唯有显式标注 `@Public()`（完全公开）或 `@OptionalAuth()`（游客降级）才豁免；
 *   - 杜绝团队成员新增管理后台接口时因遗忘挂载鉴权中间件导致的未授权裸奔漏洞；
 *   - 仅校验短效内存 AccessToken，严禁接受 RefreshToken 混用，刷新续期统一收敛至 `/api/v1/auth/refresh`；
 *   - 单次 Redis `MGET` 合并读取 `user_status`、`user_lock`、`blacklist` 与 `refresh_token:user`，将 4 次网络 RTT 压缩为 1 次！
 */
import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import jwt from 'jsonwebtoken';
import { IS_OPTIONAL_AUTH_KEY, IS_PUBLIC_KEY } from '../constants/metadata.constants';
import { AppError } from '../errors/app.error';
import { DomainEventBus } from '../events/domain-event-bus.service';
import type { AuthenticatedRequest, AuthUserClaims } from '../types';
import { RedisService } from '../../database/redis/redis.service';

/**
 * 从 HTTP `Authorization: Bearer <token>` 请求头提取原始 AccessToken
 */
export function extractBearerToken(authorizationHeader?: string): string {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    return '';
  }
  return authorizationHeader.slice(7).trim();
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redisService: RedisService,
    private readonly eventBus: DomainEventBus
  ) {}

  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (isPublic) {
      return true;
    }

    const isOptional = this.reflector.getAllAndOverride<boolean>(IS_OPTIONAL_AUTH_KEY, [
      context.getHandler(),
      context.getClass()
    ]);

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const accessToken = extractBearerToken(req.headers.authorization);

    if (isOptional) {
      if (!accessToken) {
        req.user = null;
        return true;
      }
      try {
        req.user = await this.verifyAccessTokenState(accessToken);
      } catch {
        req.user = null;
      }
      return true;
    }

    req.user = await this.verifyAccessTokenState(accessToken);
    return true;
  }

  /**
   * 核验 AccessToken 签名及 Redis 会话族有效态（高并发优化：优先使用单次 mGet 批量读取 4 个状态键）
   *
   * @param accessToken Bearer AccessToken 字符串
   * @returns 校验通过的完整用户身份声明
   * @throws {AppError} `40100` 未登录/过期 | `40101` 单点互踢 | `40103` 账号被删除或锁定
   */
  public async verifyAccessTokenState(accessToken: string): Promise<AuthUserClaims> {
    if (!accessToken) {
      throw AppError.unauthorized();
    }

    const secret = process.env.JWT_SECRET || '';
    let decoded: AuthUserClaims;
    try {
      decoded = jwt.verify(accessToken, secret) as AuthUserClaims;
    } catch {
      throw AppError.unauthorized();
    }

    // 安全红线：严禁拿长效 RefreshToken 充当 Bearer AccessToken 调用业务 API
    if (decoded.tokenType === 'refresh') {
      throw AppError.unauthorized();
    }

    const userId = String(decoded.userId);
    const jti = String(decoded.jti || '');
    const sessionId = decoded.sessionId;

    const statusKey = `user_status:${userId}`;
    const lockKey = `user_lock:${userId}`;
    const blacklistKey = `blacklist:${userId}:${jti}`;
    const activeJtiKey = `refresh_token:user:${userId}`;

    let deletedStatus: string | null = null;
    let lockedStatus: string | null = null;
    let blacklisted: string | null = null;
    let activeJti: string | null = null;

    const client = this.redisService.client;
    if (typeof client.mGet === 'function' && client.isOpen) {
      const [delVal, lockVal, blkVal, jtiVal] = await client.mGet([
        statusKey,
        lockKey,
        blacklistKey,
        activeJtiKey
      ]);
      deletedStatus = delVal ?? null;
      lockedStatus = lockVal ?? null;
      blacklisted = blkVal ?? null;
      activeJti = jtiVal ?? null;
    } else {
      // 兼容单元测试仅覆写 client.get 的轻量内存 Mock
      [deletedStatus, lockedStatus, blacklisted, activeJti] = await Promise.all([
        client.get(statusKey),
        client.get(lockKey),
        client.get(blacklistKey),
        client.get(activeJtiKey)
      ]);
    }

    if (deletedStatus === 'deleted') {
      if (sessionId) {
        await this.eventBus.emitAndWait('auth.session.disconnect', {
          userId,
          sessionId,
          reason: 'userDeleted'
        });
      }
      throw AppError.accountDisabled();
    }

    if (lockedStatus === 'locked') {
      if (sessionId) {
        await this.eventBus.emitAndWait('auth.session.disconnect', {
          userId,
          sessionId,
          reason: 'accountLocked'
        });
      }
      throw AppError.accountDisabled('账号已被锁定，请联系管理员');
    }

    if (blacklisted === 'invalid') {
      throw AppError.unauthorized();
    }

    if (!activeJti || activeJti !== jti) {
      if (sessionId) {
        await this.eventBus.emitAndWait('auth.session.disconnect', {
          userId,
          sessionId,
          reason: 'userKicked'
        });
      }
      throw AppError.authKicked();
    }

    return {
      ...decoded,
      userId,
      sessionId
    };
  }
}
