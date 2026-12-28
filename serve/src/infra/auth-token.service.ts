/**
 * @fileoverview 企业级零 Storage 双 Token 会话签发、单次轮换（Rotation）与重放窃取检测服务（ADR-001）
 * @description
 *   安全不变量（Invariants）：
 *   1. 短效 `AccessToken`（默认 15m）仅通过响应体返回前端闭包内存，严禁落盘 Storage；
 *   2. 长效 `RefreshToken`（默认 7d）仅写入 `HttpOnly; SameSite=Lax` Cookie，前端 JS 不可读；
 *   3. 每次刷新执行单次使用轮换（Rotation）：旧 `jti` 记入 5 分钟 `refresh_used:<jti>` 窗口；
 *      一旦检测到已消费 `jti` 被二次提交，立即判定为 Token 窃取重放，强制吊销该用户整条会话族并返回 `40102`。
 */
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { AppError } from '../common/errors/app.error';
import { DomainEventBus, type DomainEventMap } from '../common/events/domain-event-bus.service';
import type { AuthUserClaims, EntityId, RoleCode, RoleLevel } from '../common/types';
import { RedisService } from '../database/redis/redis.service';

export const REFRESH_COOKIE_NAME = 'refresh_token';
const REFRESH_USED_TTL_SECONDS = 5 * 60;

/** 兼容 Express Request/Response 对或单元测试轻量 Cookie 上下文的适配器接口 */
export interface TokenCookieAdapter {
  getCookie(name: string): string | undefined;
  setCookie(name: string, value: string, options: CookieOptions): void;
}

export interface IssueTokenUserPayload {
  userId: EntityId;
  username: string;
  email: string;
  avatar?: string | null;
  roleId?: EntityId;
  roleCode?: RoleCode;
  roleName?: string;
  role: RoleLevel;
  permissions?: string[];
  banned: boolean;
  bio?: string | null;
  lastLoginAt?: Date | string | null;
  createdAt?: Date | string;
  sessionId?: string;
}

export interface FreshLoadedUser {
  id: EntityId;
  username: string;
  email: string;
  avatar?: string | null;
  roleId?: EntityId;
  roleCode?: RoleCode;
  roleName?: string;
  role: RoleLevel;
  banned: boolean;
  isLocked?: boolean;
  bio?: string | null;
  githubUrl?: string | null;
  giteeUrl?: string | null;
  lastLoginAt?: Date | string | null;
  createdAt?: Date | string;
}

/**
 * 将 Express `(req, res)` 包装为统一的 `TokenCookieAdapter`
 */
export function createExpressCookieAdapter(req: Request, res: Response): TokenCookieAdapter {
  return {
    getCookie(name: string): string | undefined {
      const cookies = (req as Request & { cookies?: Record<string, string> }).cookies;
      return cookies?.[name];
    },
    setCookie(name: string, value: string, options: CookieOptions): void {
      res.cookie(name, value, options);
    }
  };
}

/**
 * 构造 RefreshToken 的 HttpOnly Cookie 安全选项
 */
export function getRefreshCookieOptions(clear = false): CookieOptions {
  const isProd = process.env.NODE_ENV === 'production';
  const cookiePath = process.env.AUTH_COOKIE_PATH || '/';
  const days = Number(process.env.REDIS_TOKEN_CACHE_TTL);
  const validDays = Number.isFinite(days) && days > 0 ? days : 7;
  const maxAgeMs = clear ? 0 : 1000 * 60 * 60 * 24 * validDays;

  return {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: cookiePath,
    maxAge: maxAgeMs
  };
}

@Injectable()
export class AuthTokenService {
  constructor(
    private readonly redisService: RedisService,
    private readonly eventBus: DomainEventBus
  ) {}

  private getRefreshTtlDays(): number {
    const days = Number(process.env.REDIS_TOKEN_CACHE_TTL);
    return Number.isFinite(days) && days > 0 ? days : 7;
  }

  private getBlacklistTtlMinutes(): number {
    const minutes = Number(process.env.BLACK_JTI_CACHE_TTL);
    return Number.isFinite(minutes) && minutes > 0 ? minutes : 15;
  }

  /**
   * 签发双 Token、写入 Redis 活跃会话并向客户端设置 HttpOnly `refresh_token` Cookie
   */
  public async issueSessionTokens(
    cookieAdapter: TokenCookieAdapter,
    userInfo: IssueTokenUserPayload
  ): Promise<{ accessToken: string; refreshToken: string; jti: string; sessionId: string }> {
    const accessExpire = (process.env.ACCESS_EXPIRE || '15m') as SignOptions['expiresIn'];
    const refreshExpire = (process.env.REFRESH_EXPIRE || '7d') as SignOptions['expiresIn'];
    const secret = process.env.JWT_SECRET || '';

    const jti = randomUUID();
    const sessionId = userInfo.sessionId || randomUUID();
    const userId = String(userInfo.userId);

    const basePayload = {
      userId,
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

    const accessToken = jwt.sign({ ...basePayload, tokenType: 'access' }, secret, {
      expiresIn: accessExpire
    });
    const refreshToken = jwt.sign({ ...basePayload, tokenType: 'refresh' }, secret, {
      expiresIn: refreshExpire
    });

    const ttlSeconds = 60 * 60 * 24 * this.getRefreshTtlDays();
    await this.redisService.client.set(`refresh_token:user:${userId}`, jti, { EX: ttlSeconds });

    cookieAdapter.setCookie(REFRESH_COOKIE_NAME, refreshToken, getRefreshCookieOptions(false));

    return { accessToken, refreshToken, jti, sessionId };
  }

  /**
   * 清除客户端浏览器中的 `refresh_token` HttpOnly Cookie
   */
  public clearRefreshCookie(cookieAdapter: TokenCookieAdapter): void {
    cookieAdapter.setCookie(REFRESH_COOKIE_NAME, '', getRefreshCookieOptions(true));
  }

  /**
   * 吊销指定用户的全端活跃会话（用于修改/重置密码、账号锁定、软删除、重放攻击熔断）
   */
  public async revokeAllUserSessions(
    userId: EntityId,
    options: {
      jti?: string | null;
      sessionId?: string | null;
      reason?: DomainEventMap['auth.session.disconnect']['reason'];
    } = {}
  ): Promise<void> {
    const uid = String(userId);
    const tasks: Promise<unknown>[] = [this.redisService.client.del(`refresh_token:user:${uid}`)];

    if (options.jti) {
      tasks.push(
        this.redisService.client.set(`blacklist:${uid}:${options.jti}`, 'invalid', {
          EX: 60 * this.getBlacklistTtlMinutes()
        })
      );
    }

    await Promise.all(tasks);
    await this.eventBus.emitAndWait('auth.session.disconnect', {
      userId: uid,
      sessionId: options.sessionId ?? null,
      reason: options.reason ?? 'userKicked'
    });
  }

  /**
   * 退出当前登录会话（兼容 AccessToken 已过期但仍携带 RefreshToken Cookie 的兜底登出）
   */
  public async revokeCurrentSession(
    cookieAdapter: TokenCookieAdapter,
    userState?: AuthUserClaims | null
  ): Promise<void> {
    const secret = process.env.JWT_SECRET || '';
    let targetUserId: EntityId | null = userState?.userId ? String(userState.userId) : null;
    const targetJti = userState?.jti ?? null;
    let targetSessionId = userState?.sessionId ?? null;

    if (!targetUserId) {
      const cookieToken = cookieAdapter.getCookie(REFRESH_COOKIE_NAME);
      if (cookieToken) {
        try {
          const decoded = jwt.verify(cookieToken, secret) as AuthUserClaims;
          targetUserId = String(decoded.userId);
          targetSessionId = decoded.sessionId ?? null;
        } catch {
          // 过期或损坏的 Cookie 仅做清除即可
        }
      }
    }

    this.clearRefreshCookie(cookieAdapter);

    if (targetUserId) {
      await this.revokeAllUserSessions(targetUserId, {
        jti: targetJti,
        sessionId: targetSessionId,
        reason: 'userLogout'
      });
    }
  }

  /**
   * 执行 RefreshToken 单次轮换（Rotation）并实施重放窃取检测
   *
   * @param cookieAdapter Cookie 读写适配器
   * @param loadUserById 从数据库回源读取最新用户记录的回调（确保角色/禁言/锁定状态实时生效）
   * @returns 新签发的内存 AccessToken 与最新用户快照
   * @throws {AppError} `40100` 无效/过期 | `40101` 单点互踢 | `40102` 重放窃取告警 | `40103` 软删或锁定
   */
  public async rotateRefreshToken(
    cookieAdapter: TokenCookieAdapter,
    loadUserById: (query: { id: EntityId }) => Promise<FreshLoadedUser | null>
  ): Promise<{ accessToken: string; user: Record<string, unknown> }> {
    const secret = process.env.JWT_SECRET || '';
    const rawRefreshToken = cookieAdapter.getCookie(REFRESH_COOKIE_NAME);

    if (!rawRefreshToken) {
      throw AppError.unauthorized();
    }

    let decoded: AuthUserClaims;
    try {
      decoded = jwt.verify(rawRefreshToken, secret) as AuthUserClaims;
    } catch {
      this.clearRefreshCookie(cookieAdapter);
      throw AppError.unauthorized();
    }

    if (decoded.tokenType === 'access') {
      this.clearRefreshCookie(cookieAdapter);
      throw AppError.unauthorized();
    }

    const userId = String(decoded.userId);
    const jti = String(decoded.jti || '');
    const sessionId = decoded.sessionId;

    // 1. 拦截已软删除或已锁定用户
    const [deletedStatus, lockedStatus] = await Promise.all([
      this.redisService.client.get(`user_status:${userId}`),
      this.redisService.client.get(`user_lock:${userId}`)
    ]);

    if (deletedStatus === 'deleted') {
      this.clearRefreshCookie(cookieAdapter);
      await this.revokeAllUserSessions(userId, { sessionId, reason: 'userDeleted' });
      throw AppError.accountDisabled();
    }

    if (lockedStatus === 'locked') {
      this.clearRefreshCookie(cookieAdapter);
      await this.revokeAllUserSessions(userId, { sessionId, reason: 'accountLocked' });
      throw AppError.accountDisabled('账号已被锁定，请联系管理员');
    }

    // 2. 重放攻击检测：若旧 jti 已被消费过，立刻吊销整条会话族并全端强制下线（40102）
    const alreadyUsed = await this.redisService.client.get(`refresh_used:${jti}`);
    if (alreadyUsed) {
      this.clearRefreshCookie(cookieAdapter);
      await this.revokeAllUserSessions(userId, { sessionId: null, reason: 'tokenReplay' });
      throw AppError.authReplay();
    }

    // 3. 核验活跃会话 jti（单点互踢 40101）
    const activeJti = await this.redisService.client.get(`refresh_token:user:${userId}`);
    if (!activeJti || activeJti !== jti) {
      this.clearRefreshCookie(cookieAdapter);
      if (sessionId) {
        await this.eventBus.emitAndWait('auth.session.disconnect', {
          userId,
          sessionId,
          reason: 'userKicked'
        });
      }
      throw AppError.authKicked();
    }

    // 4. 从 PostgreSQL 回源最新用户状态
    const latestUser = await loadUserById({ id: userId });
    if (!latestUser) {
      this.clearRefreshCookie(cookieAdapter);
      await this.revokeAllUserSessions(userId, { sessionId, reason: 'userDeleted' });
      throw AppError.accountDisabled();
    }
    if (latestUser.isLocked) {
      this.clearRefreshCookie(cookieAdapter);
      await this.revokeAllUserSessions(userId, { sessionId, reason: 'accountLocked' });
      throw AppError.accountDisabled('账号已被锁定，请联系管理员');
    }

    // 5. 记录旧 jti 已消费并轮换签发新双 Token
    await this.redisService.client.set(`refresh_used:${jti}`, '1', {
      EX: REFRESH_USED_TTL_SECONDS
    });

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
      githubUrl: latestUser.githubUrl || null,
      giteeUrl: latestUser.giteeUrl || null,
      lastLoginAt: latestUser.lastLoginAt || null,
      createdAt: latestUser.createdAt
    };

    const { accessToken } = await this.issueSessionTokens(cookieAdapter, {
      ...freshUserInfo,
      sessionId
    });

    return {
      accessToken,
      user: freshUserInfo
    };
  }
}
