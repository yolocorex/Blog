/**
 * @fileoverview 企业级防暴力破解登录与阶梯式账户锁定安全引擎
 * @description
 *   三道协同防线：
 *   1. IP 维度异常阈值封禁（防撞库工具高频扫号）；
 *   2. 账号维度 `uid:<id>` 聚合计数（防止攻击者交替使用同一用户的 `username` 与 `email` 绕过 5 次失败上限）；
 *   3. 阶梯式自动锁定时长（15m -> 30m -> 60m）+ Redis `user_lock:<uid>` 毫秒级网关拦截 + PostgreSQL 持久化。
 */
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { AppError } from '../common/errors/app.error';
import { AppLoggerService } from '../common/logger/app-logger.service';
import type { EntityId } from '../common/types';
import { UserEntity } from '../database/entities';
import { RedisService } from '../database/redis/redis.service';

export const LOGIN_MAX_ATTEMPTS = Math.max(3, Number(process.env.LOGIN_MAX_ATTEMPTS) || 5);
export const LOGIN_WINDOW_SECONDS = Math.max(
  60,
  Number(process.env.LOGIN_WINDOW_SECONDS) || 15 * 60
);
export const LOGIN_IP_MAX_ATTEMPTS = Math.max(10, Number(process.env.LOGIN_IP_MAX_ATTEMPTS) || 20);
export const LOGIN_IP_BLOCK_SECONDS = Math.max(
  60,
  Number(process.env.LOGIN_IP_BLOCK_SECONDS) || 30 * 60
);
const LOCK_LEVEL_TTL_SECONDS = 24 * 60 * 60;

export interface LockableUserSnapshot {
  id?: EntityId;
  isLocked?: boolean;
  lockType?: 'auto' | 'manual' | string | null;
  lockedUntil?: Date | string | null;
  lockReason?: string | null;
  failedLoginAttempts?: number;
}

export interface EffectiveLockState {
  readonly isLocked: boolean;
  readonly lockType: 'auto' | 'manual' | string | null;
  readonly lockedUntil: Date | string | null;
  readonly lockReason: string | null;
  readonly failedLoginAttempts: number;
  readonly expired: boolean;
}

/**
 * 纯函数：计算第 N 轮自动锁定的惩罚分钟数（15m -> 30m -> 60m）
 */
export function getProgressiveLockMinutes(level: number): number {
  const n = Math.max(1, Number(level) || 1);
  if (n === 1) return 15;
  if (n === 2) return 30;
  return 60;
}

/**
 * 纯函数：规范化登录账号标识（去首尾空格并转小写）
 */
export function normalizeIdentifier(identifier: unknown): string {
  return String(identifier || '')
    .trim()
    .toLowerCase();
}

function normalizeIp(ip: unknown): string {
  return String(ip || 'unknown')
    .trim()
    .replace(/^::ffff:/, '');
}

/**
 * 纯函数：将剩余毫秒数格式化为友好的中文时长提示（如 `45 秒`、`15 分钟`、`1 小时 30 分钟`）
 */
export function formatRemainingDuration(ms: number): string {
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
 * 纯函数：解析用户当前有效锁定状态（若定时锁定已超过 `nowMs` 则标记 `expired: true` 供惰性自动解锁）
 */
export function resolveEffectiveLockState(
  user: LockableUserSnapshot | null | undefined,
  nowMs: number = Date.now()
): EffectiveLockState {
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

  const untilRaw = user.lockedUntil ?? null;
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

/**
 * 纯函数：命中真实用户时统一按 `uid:<id>` 聚合计数键，防止用户名/邮箱交替爆破绕过
 */
export function getAccountKeyPart(identifier: string, user?: { id?: EntityId } | null): string {
  if (user?.id) {
    return `uid:${String(user.id)}`;
  }
  return normalizeIdentifier(identifier);
}

function userLockCacheKey(userId: EntityId): string {
  return `user_lock:${String(userId)}`;
}

function buildLockedError(lockState: EffectiveLockState): AppError {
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

@Injectable()
export class LoginSecurityService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
    private readonly redisService: RedisService,
    private readonly logger: AppLoggerService
  ) {}

  private keysFor(identifier: string, ip: string, user?: { id?: EntityId } | null) {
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

  /**
   * 同步更新 Redis `user_lock:<userId>` 快速拦截键
   */
  public async syncUserLockCache(
    userId: EntityId,
    lockedUntil: Date | string | null = null
  ): Promise<void> {
    if (!userId || !this.redisService.client.isOpen) return;
    try {
      const key = userLockCacheKey(userId);
      if (lockedUntil) {
        const ttlSec = Math.max(
          1,
          Math.ceil((new Date(lockedUntil).getTime() - Date.now()) / 1000)
        );
        await this.redisService.client.set(key, 'locked', { EX: ttlSec });
      } else {
        await this.redisService.client.set(key, 'locked');
      }
    } catch (err: unknown) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err), userId },
        'sync_user_lock_cache_failed'
      );
    }
  }

  /**
   * 清除 Redis `user_lock:<userId>` 快速拦截键
   */
  public async clearUserLockCache(userId: EntityId): Promise<void> {
    if (!userId || !this.redisService.client.isOpen) return;
    try {
      await this.redisService.client.del(userLockCacheKey(userId));
    } catch (err: unknown) {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err), userId },
        'clear_user_lock_cache_failed'
      );
    }
  }

  /**
   * 登录前置安全护栏：校验 IP 封禁、PostgreSQL 持久化锁定（含到期惰性解锁）与 Redis 临时锁定
   */
  public async assertLoginAllowed(params: {
    identifier: string;
    ip: string;
    user: UserEntity | null;
  }): Promise<void> {
    const { identifier, ip, user } = params;
    const k = this.keysFor(identifier, ip, user);
    const client = this.redisService.client;

    if (client.isOpen) {
      try {
        const ipBlocked = await client.get(k.ipBlock);
        if (ipBlocked) {
          const ttl = await client.ttl(k.ipBlock);
          const remText = formatRemainingDuration((ttl > 0 ? ttl : LOGIN_IP_BLOCK_SECONDS) * 1000);
          throw AppError.tooManyRequests(`当前网络登录异常尝试过多，请 ${remText} 后再试`);
        }
      } catch (err: unknown) {
        if (err instanceof AppError) throw err;
        this.logger.warn(
          { err: err instanceof Error ? err.message : String(err) },
          'login_ip_block_check_degraded'
        );
      }
    }

    if (user) {
      const lockState = resolveEffectiveLockState(user);
      if (lockState.expired) {
        await this.userRepo.update(
          { id: String(user.id) },
          {
            isLocked: false,
            lockType: null,
            lockedUntil: null,
            lockReason: null,
            failedLoginAttempts: 0
          }
        );
        await this.clearUserLockCache(user.id);
      } else if (lockState.isLocked) {
        throw buildLockedError(lockState);
      }
    }

    if (client.isOpen) {
      try {
        const redisLocked = await client.get(k.acctLock);
        if (redisLocked) {
          const ttl = await client.ttl(k.acctLock);
          const remText = formatRemainingDuration((ttl > 0 ? ttl : 900) * 1000);
          throw AppError.tooManyRequests(
            `登录失败次数过多，账号已临时锁定，请 ${remText} 后重试或联系管理员解锁`
          );
        }
      } catch (err: unknown) {
        if (err instanceof AppError) throw err;
        this.logger.warn(
          { err: err instanceof Error ? err.message : String(err) },
          'login_acct_lock_check_degraded'
        );
      }
    }
  }

  /**
   * 记录一次登录密码校验失败：累加计数并在达到阈值时触发阶梯式自动锁定
   */
  public async recordLoginFailure(params: {
    identifier: string;
    ip: string;
    user: UserEntity | null;
  }): Promise<{
    locked: boolean;
    remainingAttempts: number;
    lockMinutes: number;
    lockedUntil: Date | null;
  }> {
    const { identifier, ip, user } = params;
    const k = this.keysFor(identifier, ip, user);
    const client = this.redisService.client;
    let acctFailures = 1;

    if (client.isOpen) {
      try {
        const { current: ipFails } = await this.redisService.atomicFixedWindowIncr(
          k.ipFail,
          LOGIN_WINDOW_SECONDS
        );
        if (ipFails >= LOGIN_IP_MAX_ATTEMPTS) {
          await client.set(k.ipBlock, '1', { EX: LOGIN_IP_BLOCK_SECONDS });
          this.logger.warn({ ip: normalizeIp(ip), ipFails }, 'login_ip_blocked_bruteforce');
        }

        const { current } = await this.redisService.atomicFixedWindowIncr(
          k.acctFail,
          LOGIN_WINDOW_SECONDS
        );
        acctFailures = current;
      } catch (err: unknown) {
        this.logger.warn(
          { err: err instanceof Error ? err.message : String(err) },
          'login_failure_redis_degraded'
        );
        acctFailures = Number(user?.failedLoginAttempts || 0) + 1;
      }
    } else {
      acctFailures = Number(user?.failedLoginAttempts || 0) + 1;
    }

    if (acctFailures >= LOGIN_MAX_ATTEMPTS) {
      let lockLevel = 1;
      if (client.isOpen) {
        try {
          const { current } = await this.redisService.atomicFixedWindowIncr(
            k.acctLevel,
            LOCK_LEVEL_TTL_SECONDS
          );
          lockLevel = current;
        } catch {
          lockLevel = 1;
        }
      }

      const lockMinutes = getProgressiveLockMinutes(lockLevel);
      const lockSeconds = lockMinutes * 60;
      const lockedUntil = new Date(Date.now() + lockSeconds * 1000);
      const lockReason = `连续 ${acctFailures} 次登录失败触发防暴力破解保护（第 ${lockLevel} 轮）`;

      if (client.isOpen) {
        try {
          await Promise.all([
            client.set(k.acctLock, 'auto', { EX: lockSeconds }),
            client.del(k.acctFail)
          ]);
        } catch (err: unknown) {
          this.logger.warn(
            { err: err instanceof Error ? err.message : String(err) },
            'login_autolock_redis_write_failed'
          );
        }
      }

      if (user?.id) {
        await this.userRepo.update(
          { id: String(user.id) },
          {
            isLocked: true,
            lockType: 'auto',
            lockedUntil,
            lockReason,
            failedLoginAttempts: acctFailures
          }
        );
        await this.syncUserLockCache(user.id, lockedUntil);
      }

      this.logger.warn(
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

    if (user?.id) {
      await this.userRepo
        .update({ id: String(user.id) }, { failedLoginAttempts: acctFailures })
        .catch((err: unknown) => {
          this.logger.warn(
            { err: err instanceof Error ? err.message : String(err), userId: user.id },
            'update_failed_attempts_error'
          );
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
   * 清理指定账号的防暴破失败计数与锁定状态（用于登录成功、找回密码成功或超管解锁）
   */
  public async clearLoginSecurityState(params: {
    identifiers?: string[];
    userId?: EntityId | null;
    clearManualLock?: boolean;
  }): Promise<void> {
    const { identifiers = [], userId = null, clearManualLock = false } = params;
    const uniqueIds = Array.from(new Set(identifiers.map(normalizeIdentifier).filter(Boolean)));
    if (userId) {
      uniqueIds.push(`uid:${String(userId)}`);
    }

    const client = this.redisService.client;
    if (client.isOpen) {
      const keysToDelete: string[] = [];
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
          await client.del(keysToDelete);
        } catch (err: unknown) {
          this.logger.warn(
            { err: err instanceof Error ? err.message : String(err) },
            'clear_login_security_redis_failed'
          );
        }
      }
    }

    if (userId) {
      if (clearManualLock) {
        await this.userRepo.update(
          { id: String(userId) },
          {
            isLocked: false,
            lockType: null,
            lockedUntil: null,
            lockReason: null,
            failedLoginAttempts: 0
          }
        );
        await this.clearUserLockCache(userId);
      } else {
        const autoRes = await this.userRepo.update(
          { id: String(userId), lockType: 'auto' },
          {
            isLocked: false,
            lockType: null,
            lockedUntil: null,
            lockReason: null,
            failedLoginAttempts: 0
          }
        );
        await this.userRepo.update({ id: String(userId) }, { failedLoginAttempts: 0 });
        if ((autoRes.affected ?? 0) > 0) {
          await this.clearUserLockCache(userId);
        }
      }
    }
  }
}
