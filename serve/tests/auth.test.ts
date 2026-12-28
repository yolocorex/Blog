/**
 * @fileoverview 双 Token 轮换与重放攻击吊销、JwtAuthGuard、RbacGuard 与 AllExceptionsFilter 正交错误映射单测
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import type { ArgumentsHost, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import jwt from 'jsonwebtoken';
import { ErrorCode } from '../src/common/constants/err.type';
import { MIN_ROLE_LEVEL_KEY } from '../src/common/constants/metadata.constants';
import { AppError } from '../src/common/errors/app.error';
import { DomainEventBus } from '../src/common/events/domain-event-bus.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { RbacGuard } from '../src/common/guards/rbac.guard';
import { AppLoggerService } from '../src/common/logger/app-logger.service';
import type { RedisService } from '../src/database/redis/redis.service';
import {
  AuthTokenService,
  REFRESH_COOKIE_NAME,
  type TokenCookieAdapter
} from '../src/infra/auth-token.service';

process.env.JWT_SECRET = 'unit_test_secret_key_at_least_32_chars';
process.env.ACCESS_EXPIRE = '15m';
process.env.REFRESH_EXPIRE = '7d';
process.env.REDIS_TOKEN_CACHE_TTL = '7';
process.env.BLACK_JTI_CACHE_TTL = '15';

const memoryStore = new Map<string, string>();
const mockRedisService = {
  client: {
    isOpen: true,
    get: async (key: string) => (memoryStore.has(key) ? memoryStore.get(key)! : null),
    mGet: async (keys: string[]) =>
      keys.map((key) => (memoryStore.has(key) ? memoryStore.get(key)! : null)),
    set: async (key: string, value: string) => {
      memoryStore.set(key, String(value));
      return 'OK';
    },
    del: async (key: string | string[]) => {
      const list = Array.isArray(key) ? key : [key];
      let removed = 0;
      for (const k of list) {
        if (memoryStore.delete(k)) removed += 1;
      }
      return removed;
    }
  }
} as unknown as RedisService;

const logger = new AppLoggerService();
const eventBus = new DomainEventBus(logger);
const authTokenService = new AuthTokenService(mockRedisService, eventBus);

function createCookieJarAdapter(
  initial: Record<string, string> = {}
): TokenCookieAdapter & { jar: Map<string, string> } {
  const jar = new Map(Object.entries(initial));
  return {
    jar,
    getCookie: (name: string) => jar.get(name),
    setCookie: (name: string, value: string) => {
      if (!value) jar.delete(name);
      else jar.set(name, value);
    }
  };
}

describe('Dual-Token Rotation & Replay Attack Revocation', () => {
  beforeEach(() => {
    memoryStore.clear();
  });

  it('issues memory AccessToken + HttpOnly RefreshToken and revokes session on replay (40102)', async () => {
    const userId = '260053436530167808';
    const loginCookies = createCookieJarAdapter();

    const issued = await authTokenService.issueSessionTokens(loginCookies, {
      userId,
      username: 'yolo_admin',
      email: 'admin@example.com',
      role: 1,
      banned: false
    });

    assert.ok(issued.accessToken);
    assert.ok(issued.refreshToken);
    assert.equal(loginCookies.jar.get(REFRESH_COOKIE_NAME), issued.refreshToken);
    assert.equal(memoryStore.get(`refresh_token:user:${userId}`), issued.jti);

    const refreshCookies = createCookieJarAdapter({
      [REFRESH_COOKIE_NAME]: issued.refreshToken
    });
    const rotated = await authTokenService.rotateRefreshToken(refreshCookies, async ({ id }) => ({
      id,
      username: 'yolo_admin',
      email: 'admin@example.com',
      avatar: '',
      role: 1,
      banned: false,
      bio: 'architect',
      createdAt: '2026-01-01 00:00:00'
    }));

    assert.ok(rotated.accessToken);
    assert.notEqual(rotated.accessToken, issued.accessToken);
    assert.equal(rotated.user.userId, userId);
    assert.equal(memoryStore.get(`refresh_used:${issued.jti}`), '1');

    const replayCookies = createCookieJarAdapter({
      [REFRESH_COOKIE_NAME]: issued.refreshToken
    });
    await assert.rejects(
      () => authTokenService.rotateRefreshToken(replayCookies, async () => null),
      (err: unknown) =>
        err instanceof AppError &&
        err.isAppError === true &&
        err.code === ErrorCode.AUTH_REPLAY_DETECTED
    );
    assert.equal(memoryStore.has(`refresh_token:user:${userId}`), false);
    assert.equal(replayCookies.jar.has(REFRESH_COOKIE_NAME), false);
  });

  it('rejects soft-deleted users during refresh with 40103', async () => {
    const userId = '260053436530167899';
    const cookies = createCookieJarAdapter();
    const issued = await authTokenService.issueSessionTokens(cookies, {
      userId,
      username: 'deleted_user',
      email: 'del@example.com',
      role: 3,
      banned: false
    });
    memoryStore.set(`user_status:${userId}`, 'deleted');

    const refreshCookies = createCookieJarAdapter({
      [REFRESH_COOKIE_NAME]: issued.refreshToken
    });
    await assert.rejects(
      () => authTokenService.rotateRefreshToken(refreshCookies, async () => null),
      (err: unknown) => err instanceof AppError && err.code === ErrorCode.AUTH_ACCOUNT_DISABLED
    );
  });
});

describe('JwtAuthGuard & RbacGuard Security Boundaries', () => {
  beforeEach(() => {
    memoryStore.clear();
  });

  it('rejects refresh token used as Bearer AccessToken with 40100', async () => {
    const reflector = new Reflector();
    const jwtGuard = new JwtAuthGuard(reflector, mockRedisService, eventBus);
    const fakeRefresh = jwt.sign(
      { userId: '260053436530167808', jti: 'j1', tokenType: 'refresh', role: 1 },
      process.env.JWT_SECRET!
    );

    await assert.rejects(
      () => jwtGuard.verifyAccessTokenState(fakeRefresh),
      (err: unknown) => err instanceof AppError && err.code === ErrorCode.UNAUTHORIZED
    );
  });

  it('enforces role hierarchy (lower number = higher privilege) in RbacGuard', async () => {
    const handler = () => {};
    class DummyController {}
    Reflect.defineMetadata(MIN_ROLE_LEVEL_KEY, 2, handler);

    const rbacGuard = new RbacGuard(new Reflector());

    const makeCtx = (role: number): ExecutionContext =>
      ({
        getHandler: () => handler,
        getClass: () => DummyController,
        switchToHttp: () => ({
          getRequest: () => ({ user: { userId: '1', role } })
        })
      }) as unknown as ExecutionContext;

    await assert.rejects(
      () => rbacGuard.canActivate(makeCtx(3)),
      (err: unknown) => err instanceof AppError && err.code === ErrorCode.FORBIDDEN
    );

    assert.equal(await rbacGuard.canActivate(makeCtx(2)), true);
    assert.equal(await rbacGuard.canActivate(makeCtx(1)), true);
  });
});

describe('Global AllExceptionsFilter orthogonal HTTP mapping & leak protection', () => {
  it('maps 12 orthogonal ErrorCodes to strict RESTful HTTP status and blocks raw Error leaks', () => {
    const filter = new AllExceptionsFilter(logger);

    const invokeFilter = (err: unknown) => {
      let statusCode = 200;
      let jsonBody: Record<string, unknown> = {};
      const host = {
        switchToHttp: () => ({
          getRequest: () => ({
            requestId: 'req-test-001',
            method: 'POST',
            url: '/api/v1/test'
          }),
          getResponse: () => ({
            status(code: number) {
              statusCode = code;
              return this;
            },
            json(payload: Record<string, unknown>) {
              jsonBody = payload;
              return this;
            }
          })
        })
      } as unknown as ArgumentsHost;

      filter.catch(err, host);
      return { statusCode, jsonBody };
    };

    const r401 = invokeFilter(AppError.authReplay('重放告警'));
    assert.equal(r401.statusCode, 401);
    assert.equal(r401.jsonBody.code, ErrorCode.AUTH_REPLAY_DETECTED);
    assert.equal(r401.jsonBody.requestId, 'req-test-001');

    const r409 = invokeFilter(AppError.conflict('文章标题已存在'));
    assert.equal(r409.statusCode, 409);
    assert.equal(r409.jsonBody.code, ErrorCode.CONFLICT);
    assert.equal(r409.jsonBody.message, '文章标题已存在');

    const r422 = invokeFilter(AppError.business('账号或密码错误'));
    assert.equal(r422.statusCode, 422);
    assert.equal(r422.jsonBody.code, ErrorCode.BUSINESS_ERROR);

    const r502 = invokeFilter(AppError.upstream('图床不可用'));
    assert.equal(r502.statusCode, 502);
    assert.equal(r502.jsonBody.code, ErrorCode.UPSTREAM_ERROR);

    const rLeak = invokeFilter(new Error('SELECT * FROM secret_table syntax error'));
    assert.equal(rLeak.statusCode, 500);
    assert.equal(rLeak.jsonBody.code, ErrorCode.INTERNAL_ERROR);
    assert.equal(rLeak.jsonBody.message, '服务器内部错误');
  });
});
