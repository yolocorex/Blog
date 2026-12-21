/*
 * @Description: 操作审计日志系统单测（敏感字段深度脱敏、超长正文截断、AOP 成功/异常采集、Fail-Open 容错与参数校验）
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { auditLog, sanitizeAuditPayload } = require('../src/middleware/operationLog.middleware');
const {
  getOperationLogsSchema,
  pruneOperationLogsSchema
} = require('../src/validators/operationLog.validator');
const { AppError, ErrorCode } = require('../src/common/AppError');

function flushImmediate() {
  return new Promise((resolve) => setImmediate(resolve));
}

describe('OperationLog sanitizeAuditPayload', () => {
  it('redacts sensitive credentials deeply and truncates long article content', () => {
    const longMarkdown = 'A'.repeat(500);
    const snapshot = sanitizeAuditPayload({
      params: { id: '260053436530167808' },
      query: { token: 'secret-query-token' },
      request: {
        body: {
          username: 'yolo',
          password: 'PlainPassword123',
          oldPassword: 'OldPassword123',
          newPassword: 'NewPassword456',
          code: '123456',
          nested: { accessToken: 'jwt-value', keep: 'visible' },
          content: longMarkdown
        }
      }
    });

    assert.equal(snapshot.query.token, '***');
    assert.equal(snapshot.body.username, 'yolo');
    assert.equal(snapshot.body.password, '***');
    assert.equal(snapshot.body.oldPassword, '***');
    assert.equal(snapshot.body.newPassword, '***');
    assert.equal(snapshot.body.code, '***');
    assert.equal(snapshot.body.nested.accessToken, '***');
    assert.equal(snapshot.body.nested.keep, 'visible');
    assert.match(snapshot.body.content, /\.\.\.\(truncated:500\)$/);
  });
});

describe('OperationLog auditLog AOP middleware', () => {
  it('records successful operation with operator, targetId, and redacted payload asynchronously', async () => {
    const entries = [];
    const mw = auditLog({
      module: 'category',
      action: 'create',
      description: '创建文章分类',
      targetType: 'category',
      writer: async (entry) => {
        entries.push(entry);
      }
    });

    const ctx = {
      method: 'POST',
      path: '/api/v1/categories',
      ip: '127.0.0.1',
      status: 200,
      params: {},
      query: {},
      state: {
        requestId: 'req-audit-ok',
        user: { userId: '260053436530167808', username: 'admin', role: 1 }
      },
      request: {
        ip: '127.0.0.1',
        headers: { 'user-agent': 'unit-test-agent' },
        body: { name: '前端工程', slug: 'frontend' }
      },
      body: null
    };

    await mw(ctx, async () => {
      ctx.body = { code: '200', data: { id: '260053436530999999' } };
    });
    await flushImmediate();

    assert.equal(entries.length, 1);
    assert.equal(entries[0].status, 1);
    assert.equal(entries[0].requestId, 'req-audit-ok');
    assert.equal(entries[0].operatorId, '260053436530167808');
    assert.equal(entries[0].operatorName, 'admin');
    assert.equal(entries[0].targetId, '260053436530999999');
    assert.equal(entries[0].errorCode, null);
  });

  it('captures AppError failures cleanly and remains fail-open when writer fails', async () => {
    const entries = [];
    const mw = auditLog({
      module: 'auth',
      action: 'login',
      description: '用户登录',
      targetType: 'user',
      writer: async (entry) => {
        entries.push(entry);
        throw new Error('DB temporarily unavailable');
      }
    });

    const ctx = {
      method: 'POST',
      path: '/api/v1/auth/login',
      ip: '10.0.0.1',
      params: {},
      query: {},
      state: { requestId: 'req-audit-fail' },
      request: {
        ip: '10.0.0.1',
        headers: { 'user-agent': 'unit-test-agent' },
        body: { username: 'hacker', password: 'wrong-password' }
      }
    };

    await assert.rejects(
      () =>
        mw(ctx, async () => {
          throw AppError.business('账号或密码错误');
        }),
      (err) => err?.isAppError === true && err.code === ErrorCode.BUSINESS_ERROR
    );
    await flushImmediate();

    assert.equal(entries.length, 1);
    assert.equal(entries[0].status, 0);
    assert.equal(entries[0].errorCode, ErrorCode.BUSINESS_ERROR);
    assert.equal(entries[0].errorMessage, '账号或密码错误');
    assert.equal(entries[0].operatorName, 'hacker');
    assert.equal(entries[0].requestParams.body.password, '***');
  });
});

describe('OperationLog Validators', () => {
  it('enforces minimum 30-day retention on prune and validates query filters', () => {
    assert.ok(pruneOperationLogsSchema.validate({ beforeDays: 7 }).error);
    assert.equal(pruneOperationLogsSchema.validate({ beforeDays: 90 }).error, undefined);

    assert.equal(
      getOperationLogsSchema.validate({
        pageNum: 1,
        pageSize: 20,
        module: 'auth',
        status: '0',
        startDate: '2026-01-01',
        endDate: '2026-12-31'
      }).error,
      undefined
    );
    assert.ok(getOperationLogsSchema.validate({ startDate: '2026/01/01' }).error);
  });
});
