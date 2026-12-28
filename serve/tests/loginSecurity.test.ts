/**
 * @fileoverview 登录防暴力破解与账户锁定安全引擎单元测试
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatRemainingDuration,
  getAccountKeyPart,
  getProgressiveLockMinutes,
  normalizeIdentifier,
  resolveEffectiveLockState
} from '../src/infra/login-security.service';
import { AdminListUsersQueryDto, LockUserDto } from '../src/modules/auth-user/dto/auth-user.dto';
import { validateDto } from './helpers/dto-test.helper';

test('getProgressiveLockMinutes: 阶梯式自动锁定时长 15m -> 30m -> 60m', () => {
  assert.equal(getProgressiveLockMinutes(1), 15);
  assert.equal(getProgressiveLockMinutes(2), 30);
  assert.equal(getProgressiveLockMinutes(3), 60);
  assert.equal(getProgressiveLockMinutes(8), 60);
});

test('resolveEffectiveLockState: 准确区分正常、永久锁定、有效定时锁定与已过期定时锁定', () => {
  const now = Date.parse('2026-12-22T00:00:00Z');

  assert.equal(resolveEffectiveLockState({ isLocked: false }, now).isLocked, false);

  const perm = resolveEffectiveLockState(
    { isLocked: true, lockType: 'manual', lockedUntil: null, lockReason: '违规操作' },
    now
  );
  assert.equal(perm.isLocked, true);
  assert.equal(perm.lockType, 'manual');
  assert.equal(perm.lockedUntil, null);
  assert.equal(perm.expired, false);

  const activeTimed = resolveEffectiveLockState(
    {
      isLocked: true,
      lockType: 'auto',
      lockedUntil: '2026-12-22T00:15:00Z',
      lockReason: '连续 5 次失败',
      failedLoginAttempts: 5
    },
    now
  );
  assert.equal(activeTimed.isLocked, true);
  assert.equal(activeTimed.lockType, 'auto');
  assert.equal(activeTimed.failedLoginAttempts, 5);
  assert.equal(activeTimed.expired, false);

  const expiredTimed = resolveEffectiveLockState(
    {
      isLocked: true,
      lockType: 'auto',
      lockedUntil: '2026-12-21T23:59:00Z',
      failedLoginAttempts: 5
    },
    now
  );
  assert.equal(expiredTimed.isLocked, false);
  assert.equal(expiredTimed.expired, true);
  assert.equal(expiredTimed.failedLoginAttempts, 0);
});

test('getAccountKeyPart: 命中真实用户时用户名与邮箱共享同一 uid 计数键，防止交替绕过阈值', () => {
  const user = { id: '260163438876037120', username: 'alice', email: 'alice@example.com' };
  assert.equal(getAccountKeyPart('alice', user), 'uid:260163438876037120');
  assert.equal(getAccountKeyPart('alice@example.com', user), 'uid:260163438876037120');
  assert.equal(getAccountKeyPart('Unknown@Test.COM', null), 'unknown@test.com');
});

test('normalizeIdentifier & formatRemainingDuration: 规范化与友好时长文案', () => {
  assert.equal(normalizeIdentifier('  Admin@Example.COM '), 'admin@example.com');
  assert.equal(formatRemainingDuration(45 * 1000), '45 秒');
  assert.equal(formatRemainingDuration(15 * 60 * 1000), '15 分钟');
  assert.equal(formatRemainingDuration(90 * 60 * 1000), '1 小时 30 分钟');
});

test('LockUserDto & AdminListUsersQueryDto: 校验锁定参数与 lockStatus 筛选', () => {
  assert.equal(
    validateDto(LockUserDto, {
      lockedUntil: '2026-12-23T00:00:00.000Z',
      lockReason: '检测到异常登录'
    }).hasError,
    false
  );
  assert.equal(validateDto(LockUserDto, { lockedUntil: null, lockReason: '' }).hasError, false);
  assert.equal(validateDto(LockUserDto, { lockedUntil: 'not-a-date' }).hasError, true);

  assert.equal(
    validateDto(AdminListUsersQueryDto, { lockStatus: 'locked', pageNum: 1 }).hasError,
    false
  );
  assert.equal(validateDto(AdminListUsersQueryDto, { lockStatus: 'normal' }).hasError, false);
  assert.equal(validateDto(AdminListUsersQueryDto, { lockStatus: 'invalid_val' }).hasError, true);
});
