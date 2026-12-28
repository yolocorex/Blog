/**
 * @fileoverview 操作审计日志系统单测（敏感字段递归脱敏、超长正文截断、OperationLogInterceptor 成功/异常采集、Fail-Open 容错与 DTO 校验）
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { firstValueFrom, of, throwError } from 'rxjs';
import { ErrorCode } from '../src/common/constants/err.type';
import { AUDIT_LOG_KEY } from '../src/common/constants/metadata.constants';
import { AppError } from '../src/common/errors/app.error';
import {
  OperationLogInterceptor,
  sanitizeAuditPayload,
  type OperationLogWriteEntry
} from '../src/common/interceptors/operation-log.interceptor';
import { AppLoggerService } from '../src/common/logger/app-logger.service';
import {
  GetOperationLogsQueryDto,
  PruneOperationLogsDto
} from '../src/modules/operation-log/operation-log.module';
import { validateDto } from './helpers/dto-test.helper';

function flushImmediate(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

describe('OperationLog sanitizeAuditPayload', () => {
  it('redacts sensitive credentials deeply and truncates long article content', () => {
    const longMarkdown = 'A'.repeat(500);
    const snapshot = sanitizeAuditPayload({
      params: { id: '260053436530167808' },
      query: { token: 'secret-query-token' },
      body: {
        username: 'yolo',
        password: 'PlainPassword123',
        oldPassword: 'OldPassword123',
        newPassword: 'NewPassword456',
        code: '123456',
        nested: { accessToken: 'jwt-value', keep: 'visible' },
        content: longMarkdown
      }
    }) as {
      query: Record<string, string>;
      body: Record<string, unknown> & { nested: Record<string, string>; content: string };
    };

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

describe('OperationLogInterceptor AOP', () => {
  it('records successful operation with operator, targetId, and redacted payload asynchronously', async () => {
    const entries: OperationLogWriteEntry[] = [];
    const handler = () => {};
    class CategoryTestController {}
    Reflect.defineMetadata(
      AUDIT_LOG_KEY,
      {
        module: 'category',
        action: 'create',
        description: '创建文章分类',
        targetType: 'category'
      },
      handler
    );

    const interceptor = new OperationLogInterceptor(
      new Reflector(),
      new AppLoggerService(),
      async (entry) => {
        entries.push(entry);
      }
    );

    const context = {
      getHandler: () => handler,
      getClass: () => CategoryTestController,
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'POST',
          path: '/api/v1/categories',
          ip: '127.0.0.1',
          requestId: 'req-audit-ok',
          user: { userId: '260053436530167808', username: 'admin', role: 1 },
          params: {},
          query: {},
          headers: { 'user-agent': 'unit-test-agent' },
          body: { name: '前端工程', slug: 'frontend' }
        })
      })
    } as unknown as ExecutionContext;

    const next: CallHandler = {
      handle: () => of({ code: '200', data: { id: '260053436530999999' } })
    };

    await firstValueFrom(interceptor.intercept(context, next));
    await flushImmediate();

    assert.equal(entries.length, 1);
    assert.equal(entries[0]!.status, 1);
    assert.equal(entries[0]!.requestId, 'req-audit-ok');
    assert.equal(entries[0]!.operatorId, '260053436530167808');
    assert.equal(entries[0]!.operatorName, 'admin');
    assert.equal(entries[0]!.targetId, '260053436530999999');
    assert.equal(entries[0]!.errorCode, null);
  });

  it('captures AppError failures cleanly and remains fail-open when writer fails', async () => {
    const entries: OperationLogWriteEntry[] = [];
    const handler = () => {};
    class AuthTestController {}
    Reflect.defineMetadata(
      AUDIT_LOG_KEY,
      {
        module: 'auth',
        action: 'login',
        description: '用户登录',
        targetType: 'user'
      },
      handler
    );

    const interceptor = new OperationLogInterceptor(
      new Reflector(),
      new AppLoggerService(),
      async (entry) => {
        entries.push(entry);
        throw new Error('DB temporarily unavailable');
      }
    );

    const context = {
      getHandler: () => handler,
      getClass: () => AuthTestController,
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'POST',
          path: '/api/v1/auth/login',
          ip: '10.0.0.1',
          requestId: 'req-audit-fail',
          params: {},
          query: {},
          headers: { 'user-agent': 'unit-test-agent' },
          body: { username: 'hacker', password: 'wrong-password' }
        })
      })
    } as unknown as ExecutionContext;

    const next: CallHandler = {
      handle: () => throwError(() => AppError.business('账号或密码错误'))
    };

    await assert.rejects(
      () => firstValueFrom(interceptor.intercept(context, next)),
      (err: unknown) => err instanceof AppError && err.code === ErrorCode.BUSINESS_ERROR
    );
    await flushImmediate();

    assert.equal(entries.length, 1);
    assert.equal(entries[0]!.status, 0);
    assert.equal(entries[0]!.errorCode, ErrorCode.BUSINESS_ERROR);
    assert.equal(entries[0]!.errorMessage, '账号或密码错误');
    assert.equal(entries[0]!.operatorName, 'hacker');
    assert.equal(
      (entries[0]!.requestParams as Record<string, Record<string, unknown>>).body!.password,
      '***'
    );
  });
});

describe('OperationLog DTO Validators', () => {
  it('enforces minimum 30-day retention on prune and validates query filters', () => {
    assert.equal(validateDto(PruneOperationLogsDto, { beforeDays: 7 }).hasError, true);
    assert.equal(validateDto(PruneOperationLogsDto, { beforeDays: 90 }).hasError, false);

    assert.equal(
      validateDto(GetOperationLogsQueryDto, {
        pageNum: 1,
        pageSize: 20,
        module: 'auth',
        status: '0',
        startDate: '2026-01-01',
        endDate: '2026-12-31'
      }).hasError,
      false
    );
    assert.equal(validateDto(GetOperationLogsQueryDto, { startDate: '2026/01/01' }).hasError, true);
  });
});
