/**
 * @fileoverview 好友模块（FriendModule）纯函数不变量与 DTO 校验单元测试
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ErrorCode } from '../src/common/constants/err.type';
import { NOTIFICATION_TYPE } from '../src/common/constants/notification.constants';
import { AppError } from '../src/common/errors/app.error';
import { DomainEventBus } from '../src/common/events/domain-event-bus.service';
import type { AppLoggerService } from '../src/common/logger/app-logger.service';
import { buildContainsLikePattern, escapeLikePattern } from '../src/common/utils/pagination.util';
import { resolveTrustProxySetting } from '../src/config/env.validation';
import type { TransactionService } from '../src/database/transaction.service';
import type { BanSecurityService } from '../src/infra/ban-security.service';
import {
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  UpdateMyPasswordDto
} from '../src/modules/auth-user/dto/auth-user.dto';
import {
  canonicalFriendPair,
  CreateFriendRequestDto,
  FRIEND_REQUEST_STATUS,
  FriendService,
  isExactEmailQuery,
  ListFriendRequestsQueryDto,
  resolveFriendRelation,
  UpdateFriendRemarkDto
} from '../src/modules/friend/friend.module';
import { GetOperationLogsQueryDto } from '../src/modules/operation-log/operation-log.module';
import { validateDto } from './helpers/dto-test.helper';

describe('FriendModule: canonical pair & relation state machine', () => {
  it('orders 64-bit Snowflake IDs canonically and rejects self-friending', () => {
    assert.deepEqual(canonicalFriendPair('260053436530167809', '260053436530167808'), {
      userLowId: '260053436530167808',
      userHighId: '260053436530167809'
    });
    assert.deepEqual(canonicalFriendPair('10', '2'), {
      userLowId: '2',
      userHighId: '10'
    });
    assert.throws(
      () => canonicalFriendPair('1001', '1001'),
      (err: unknown) => err instanceof AppError && err.code === ErrorCode.BUSINESS_ERROR
    );
  });

  it('resolves all 5 friend relation states accurately', () => {
    assert.deepEqual(resolveFriendRelation('1', '1', false, null), {
      status: 'self',
      pendingRequestId: null
    });
    assert.deepEqual(resolveFriendRelation('1', '2', true, null), {
      status: 'friend',
      pendingRequestId: null
    });
    assert.deepEqual(
      resolveFriendRelation('1', '2', false, { id: '99', fromUserId: '1', toUserId: '2' }),
      { status: 'pending_sent', pendingRequestId: '99' }
    );
    assert.deepEqual(
      resolveFriendRelation('1', '2', false, { id: '100', fromUserId: '2', toUserId: '1' }),
      { status: 'pending_received', pendingRequestId: '100' }
    );
    assert.deepEqual(resolveFriendRelation('1', '2', false, null), {
      status: 'none',
      pendingRequestId: null
    });
  });

  it('exposes expected notification types and request statuses', () => {
    assert.equal(NOTIFICATION_TYPE.FRIEND_REQUEST, 8);
    assert.equal(NOTIFICATION_TYPE.FRIEND_ACCEPTED, 9);
    assert.equal(FRIEND_REQUEST_STATUS.PENDING, 0);
    assert.equal(FRIEND_REQUEST_STATUS.ACCEPTED, 1);
    assert.equal(FRIEND_REQUEST_STATUS.REJECTED, 2);
    assert.equal(FRIEND_REQUEST_STATUS.CANCELED, 3);
  });
});

describe('FriendModule: DTO validation', () => {
  it('validates CreateFriendRequestDto targetUserId and message length', () => {
    const ok = validateDto(CreateFriendRequestDto, {
      targetUserId: '260053436530167808',
      message: ' 你好，交个朋友吧 '
    });
    assert.equal(ok.errors.length, 0);
    assert.equal(ok.value.message, '你好，交个朋友吧');

    const badId = validateDto(CreateFriendRequestDto, {
      targetUserId: 'not-a-snowflake',
      message: 'hi'
    });
    assert.ok(badId.errors.length > 0);

    const tooLong = validateDto(CreateFriendRequestDto, {
      targetUserId: '260053436530167808',
      message: 'a'.repeat(201)
    });
    assert.ok(tooLong.errors.length > 0);
  });

  it('validates UpdateFriendRemarkDto max length and trims whitespace', () => {
    const ok = validateDto(UpdateFriendRemarkDto, { remark: '  老朋友  ' });
    assert.equal(ok.errors.length, 0);
    assert.equal(ok.value.remark, '老朋友');

    const clearOk = validateDto(UpdateFriendRemarkDto, { remark: '' });
    assert.equal(clearOk.errors.length, 0);

    const tooLong = validateDto(UpdateFriendRemarkDto, { remark: '备'.repeat(33) });
    assert.ok(tooLong.errors.length > 0);
  });
});

describe('Security & Edge-Case Audit Regressions (SEC-01~04 & BUG-01~05)', () => {
  it('SEC-01: clamps trust proxy setting to prevent arbitrary X-Forwarded-For spoofing', () => {
    assert.equal(resolveTrustProxySetting(undefined), 1);
    assert.equal(resolveTrustProxySetting(''), 1);
    assert.equal(resolveTrustProxySetting('true'), 1);
    assert.equal(resolveTrustProxySetting('TRUE'), 1);
    assert.equal(resolveTrustProxySetting('2'), 2);
    assert.equal(resolveTrustProxySetting('false'), false);
    assert.equal(resolveTrustProxySetting('0'), false);
    assert.equal(resolveTrustProxySetting('loopback'), 'loopback');
  });

  it('SEC-02 & BUG-05: blocks partial email enumeration and escapes PostgreSQL ILIKE wildcards', () => {
    assert.equal(isExactEmailQuery('alice@example.com'), true);
    assert.equal(isExactEmailQuery('@example.com'), false);
    assert.equal(isExactEmailQuery('alice@'), false);
    assert.equal(isExactEmailQuery('alice@corp'), false);
    assert.equal(isExactEmailQuery('yolo_dev'), false);

    assert.equal(escapeLikePattern('100%_foo\\'), '100\\%\\_foo\\\\');
    assert.equal(buildContainsLikePattern(' foo\\ '), '%foo\\\\%');
    assert.equal(buildContainsLikePattern('%_'), '%\\%\\_%');
  });

  it('SEC-04 & BUG-01: enforces password length bounds and query integer/Snowflake types', () => {
    // 密码长度下界（防 1 位弱密码）与上界（防 Bcrypt 72 字节静默截断 / 超长哈希 DoS）
    assert.equal(
      validateDto(RegisterDto, {
        username: 'yolo_dev',
        email: 'yolo@example.com',
        code: '123456',
        password: '123'
      }).hasError,
      true
    );
    assert.equal(
      validateDto(ResetPasswordDto, {
        email: 'yolo@example.com',
        code: '123456',
        password: 'a'.repeat(65)
      }).hasError,
      true
    );
    assert.equal(
      validateDto(UpdateMyPasswordDto, {
        oldPassword: 'oldPassword123',
        newPassword: 'short'
      }).hasError,
      true
    );
    assert.equal(
      validateDto(UpdateMyPasswordDto, {
        oldPassword: 'oldPassword123',
        newPassword: 'ValidNewPassword123'
      }).hasError,
      false
    );
    assert.equal(
      validateDto(LoginDto, {
        username: 'yolo_dev',
        password: 'x'.repeat(129)
      }).hasError,
      true
    );

    // Query 过滤参数类型防穿透（拦截 NaN / 非雪花 operatorId 导致 PG 500）
    assert.equal(validateDto(ListFriendRequestsQueryDto, { status: 'abc' }).hasError, true);
    assert.equal(validateDto(ListFriendRequestsQueryDto, { status: '0' }).hasError, false);
    assert.equal(validateDto(GetOperationLogsQueryDto, { status: 'invalid' }).hasError, true);
    assert.equal(validateDto(GetOperationLogsQueryDto, { operatorId: 'admin' }).hasError, true);
    assert.equal(
      validateDto(GetOperationLogsQueryDto, { status: '1', operatorId: '260053436530167808' })
        .hasError,
      false
    );
  });

  it('BUG-02 & BUG-04: blocks banned users from sending friend requests and prevents cancel/accept TOCTOU race', async () => {
    const noopLogger = {
      info: () => undefined,
      warn: () => undefined,
      error: () => undefined,
      debug: () => undefined
    } as unknown as AppLoggerService;

    const bannedGuard = {
      assertUserNotBanned: async () => {
        throw AppError.forbidden('您的账号已被禁言，暂无法发送好友申请');
      }
    } as unknown as BanSecurityService;

    let simulatedAffected = 0;
    const mockReqRepo = {
      findOne: async () => ({
        id: '9001',
        fromUserId: '1001',
        toUserId: '1002',
        status: FRIEND_REQUEST_STATUS.PENDING
      }),
      update: async () => ({ affected: simulatedAffected })
    };

    const serviceWithBan = new FriendService(
      {} as never,
      mockReqRepo as never,
      {} as never,
      {} as TransactionService,
      bannedGuard,
      new DomainEventBus(noopLogger)
    );

    // 1. 禁言用户发送好友申请必须被 40300 拦截
    await assert.rejects(
      () =>
        serviceWithBan.sendRequest(
          {
            userId: '1001',
            username: 'spammer',
            email: 's@example.com',
            role: 3,
            banned: true
          },
          { targetUserId: '1002', message: 'spam harassment' }
        ),
      (err: unknown) => err instanceof AppError && err.code === ErrorCode.FORBIDDEN
    );

    // 2. 并发竞态：findOne 读到 status=0，但对方同一毫秒已同意（status 变为 1），条件 UPDATE 返回 affected=0 时必须抛 42200 而非静默覆写
    simulatedAffected = 0;
    await assert.rejects(
      () =>
        serviceWithBan.cancelRequest(
          {
            userId: '1001',
            username: 'alice',
            email: 'a@example.com',
            role: 3,
            banned: false
          },
          '9001'
        ),
      (err: unknown) => err instanceof AppError && err.code === ErrorCode.BUSINESS_ERROR
    );

    simulatedAffected = 1;
    const okCancel = await serviceWithBan.cancelRequest(
      {
        userId: '1001',
        username: 'alice',
        email: 'a@example.com',
        role: 3,
        banned: false
      },
      '9001'
    );
    assert.equal(okCancel.status, FRIEND_REQUEST_STATUS.CANCELED);
  });
});
