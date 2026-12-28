/**
 * @fileoverview 用户定时/永久禁言状态判定与惰性自动解禁安全服务（跨模块共享基础设施）
 */
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { AppError } from '../common/errors/app.error';
import type { EntityId } from '../common/types';
import { UserEntity } from '../database/entities';

export interface BanCheckSnapshot {
  banned?: boolean;
  bannedUntil?: Date | string | null;
  banReason?: string | null;
}

export interface EffectiveBanState {
  readonly banned: boolean;
  readonly bannedUntil: Date | string | null;
  readonly banReason: string | null;
  readonly expired: boolean;
}

/**
 * 纯函数：解析用户当前有效禁言状态（若定时禁言已过当前时间，返回 `banned: false, expired: true`）
 */
export function resolveEffectiveBanState(
  user: BanCheckSnapshot | null | undefined,
  nowMs: number = Date.now()
): EffectiveBanState {
  if (!user || !user.banned) {
    return { banned: false, bannedUntil: null, banReason: null, expired: false };
  }
  const untilRaw = user.bannedUntil ?? null;
  if (untilRaw) {
    const untilMs = new Date(untilRaw).getTime();
    if (Number.isFinite(untilMs) && untilMs <= nowMs) {
      return { banned: false, bannedUntil: null, banReason: null, expired: true };
    }
  }
  return {
    banned: true,
    bannedUntil: untilRaw,
    banReason: user.banReason || null,
    expired: false
  };
}

@Injectable()
export class BanSecurityService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>
  ) {}

  /**
   * 实时校验操作者是否处于禁言期（定时禁言若已到期则惰性回写数据库自动解禁；未到期抛出 `40300`）
   *
   * @param userId 操作者雪花 ID
   * @param actionLabel 受限动作提示语（如 `'发表评论'`、`'发送私聊'`）
   * @throws {AppError} `40300` 账号处于有效禁言状态
   */
  public async assertUserNotBanned(userId: EntityId, actionLabel = '执行该操作'): Promise<void> {
    const row = await this.userRepo.findOne({
      select: ['id', 'banned', 'bannedUntil', 'banReason'],
      where: { id: String(userId) }
    });
    if (!row) return;

    const state = resolveEffectiveBanState(row);
    if (state.expired) {
      await this.userRepo.update(
        { id: String(userId) },
        { banned: false, bannedUntil: null, banReason: null }
      );
      return;
    }

    if (state.banned) {
      const untilText = state.bannedUntil
        ? `至 ${new Date(state.bannedUntil).toLocaleString('zh-CN', { hour12: false })}`
        : '（永久禁言）';
      const reasonText = state.banReason ? `，原因：${state.banReason}` : '';
      throw AppError.forbidden(`您的账号已被禁言${untilText}${reasonText}，暂时无法${actionLabel}`);
    }
  }
}
