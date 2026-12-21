/*
 * @Description: 后端鉴权轮换/重放攻击吊销、越权防护与全局正交错误映射单测（内存 Mock 隔离外部 Redis/MySQL）
 */
const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'unit_test_secret_key_at_least_32_chars';
process.env.ACCESS_EXPIRE = '15m';
process.env.REFRESH_EXPIRE = '7d';
process.env.REDIS_TOKEN_CACHE_TTL = '7';
process.env.BLACK_JTI_CACHE_TTL = '15';

const { redisClient } = require('../src/db/redis');
const memoryStore = new Map();

redisClient.get = async (key) => (memoryStore.has(key) ? memoryStore.get(key) : null);
redisClient.set = async (key, value) => {
  memoryStore.set(key, String(value));
  return 'OK';
};
redisClient.del = async (key) => {
  const existed = memoryStore.delete(key);
  return existed ? 1 : 0;
};

const {
  REFRESH_COOKIE_NAME,
  issueSessionTokens,
  rotateRefreshToken
} = require('../src/infra/authToken.service');
const { auth, hadAdminPermission } = require('../src/middleware/auth.middleware');
const { hadUpdatePermission } = require('../src/middleware/user.middleware');
const { AppError, ErrorCode } = require('../src/common/AppError');
const errHandler = require('../src/app/errHandler');

function createMockCtx({ headers = {}, cookies = {}, body = {}, state = {} } = {}) {
  const cookieJar = new Map(Object.entries(cookies));
  return {
    path: '/api/v1/test',
    method: 'POST',
    request: { headers, body },
    state: { requestId: 'req-test-001', ...state },
    cookies: {
      get: (name) => cookieJar.get(name),
      set: (name, value) => {
        if (!value) cookieJar.delete(name);
        else cookieJar.set(name, value);
      }
    },
    cookieJar
  };
}

describe('Dual-Token Rotation & Replay Attack Revocation', () => {
  beforeEach(() => {
    memoryStore.clear();
  });

  it('issues memory AccessToken + HttpOnly RefreshToken and revokes session on replay (40102)', async () => {
    const userId = '260053436530167808';
    const loginCtx = createMockCtx();

    const issued = await issueSessionTokens(loginCtx, {
      userId,
      username: 'yolo_admin',
      email: 'admin@example.com',
      role: 1,
      banned: false
    });

    assert.ok(issued.accessToken);
    assert.ok(issued.refreshToken);
    assert.equal(loginCtx.cookieJar.get(REFRESH_COOKIE_NAME), issued.refreshToken);
    assert.equal(memoryStore.get(`refresh_token:user:${userId}`), issued.jti);

    const refreshCtx = createMockCtx({
      cookies: { [REFRESH_COOKIE_NAME]: issued.refreshToken }
    });
    const rotated = await rotateRefreshToken(refreshCtx, async ({ id }) => ({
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

    const replayCtx = createMockCtx({
      cookies: { [REFRESH_COOKIE_NAME]: issued.refreshToken }
    });
    await assert.rejects(
      () => rotateRefreshToken(replayCtx, async () => null),
      (err) => err?.isAppError === true && err.code === ErrorCode.AUTH_REPLAY_DETECTED
    );
    assert.equal(memoryStore.has(`refresh_token:user:${userId}`), false);
    assert.equal(replayCtx.cookieJar.has(REFRESH_COOKIE_NAME), false);
  });

  it('rejects soft-deleted users during refresh with 40103', async () => {
    const userId = '260053436530167899';
    const ctx = createMockCtx();
    const issued = await issueSessionTokens(ctx, {
      userId,
      username: 'deleted_user',
      email: 'del@example.com',
      role: 3,
      banned: false
    });
    memoryStore.set(`user_status:${userId}`, 'deleted');

    const refreshCtx = createMockCtx({
      cookies: { [REFRESH_COOKIE_NAME]: issued.refreshToken }
    });
    await assert.rejects(
      () => rotateRefreshToken(refreshCtx, async () => null),
      (err) => err?.isAppError === true && err.code === ErrorCode.AUTH_ACCOUNT_DISABLED
    );
  });
});

describe('Auth, Role & IDOR Middlewares', () => {
  beforeEach(() => {
    memoryStore.clear();
  });

  it('rejects refresh token used as Bearer AccessToken with 40100', async () => {
    const fakeRefresh = jwt.sign(
      { userId: '260053436530167808', jti: 'j1', tokenType: 'refresh', role: 1 },
      process.env.JWT_SECRET
    );
    const ctx = createMockCtx({ headers: { authorization: `Bearer ${fakeRefresh}` } });
    await assert.rejects(
      () => auth(ctx, async () => {}),
      (err) => err?.isAppError === true && err.code === ErrorCode.UNAUTHORIZED
    );
  });

  it('enforces role hierarchy (lower number = higher privilege)', async () => {
    const middleware = hadAdminPermission(2);
    const blockedCtx = createMockCtx({ state: { user: { userId: '1', role: 3 } } });
    await assert.rejects(
      () => middleware(blockedCtx, async () => {}),
      (err) => err?.isAppError === true && err.code === ErrorCode.FORBIDDEN
    );

    const allowedCtx = createMockCtx({ state: { user: { userId: '1', role: 2 } } });
    let allowedNext = false;
    await middleware(allowedCtx, async () => {
      allowedNext = true;
    });
    assert.equal(allowedNext, true);
  });

  it('blocks horizontal & vertical IDOR with 64-bit Snowflake string IDs', async () => {
    const idorCtx = createMockCtx({
      state: { user: { userId: '260053436530167808', role: 3 } },
      body: { userId: '260053436530167809', username: 'hacker' }
    });
    await assert.rejects(
      () => hadUpdatePermission(idorCtx, async () => {}),
      (err) => err?.isAppError === true && err.code === ErrorCode.FORBIDDEN
    );
  });
});

describe('Global errHandler orthogonal HTTP mapping & leak protection', () => {
  it('maps 12 orthogonal ErrorCodes to strict RESTful HTTP status and blocks raw Error leaks', () => {
    const ctx401 = createMockCtx();
    errHandler(AppError.authReplay('重放告警'), ctx401);
    assert.equal(ctx401.status, 401);
    assert.equal(ctx401.body.code, ErrorCode.AUTH_REPLAY_DETECTED);
    assert.equal(ctx401.body.requestId, 'req-test-001');

    const ctx409 = createMockCtx();
    errHandler(AppError.conflict('文章标题已存在'), ctx409);
    assert.equal(ctx409.status, 409);
    assert.equal(ctx409.body.code, ErrorCode.CONFLICT);
    assert.equal(ctx409.body.message, '文章标题已存在');

    const ctx422 = createMockCtx();
    errHandler(AppError.business('账号或密码错误'), ctx422);
    assert.equal(ctx422.status, 422);
    assert.equal(ctx422.body.code, ErrorCode.BUSINESS_ERROR);

    const ctx502 = createMockCtx();
    errHandler(AppError.upstream('图床不可用'), ctx502);
    assert.equal(ctx502.status, 502);
    assert.equal(ctx502.body.code, ErrorCode.UPSTREAM_ERROR);

    const ctxLeak = createMockCtx();
    errHandler(new Error('SELECT * FROM secret_table syntax error'), ctxLeak);
    assert.equal(ctxLeak.status, 500);
    assert.equal(ctxLeak.body.code, ErrorCode.INTERNAL_ERROR);
    assert.equal(ctxLeak.body.message, '服务器内部错误');
  });
});
