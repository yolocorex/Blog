/**
 * @fileoverview 企业级 NestJS 模块化架构、高并发缓存（Single-Flight）、领域事件解耦与横切 AOP 管道集成测试
 * @description
 *   覆盖重构新增的企业级高并发与低耦合核心基座：
 *   1. `CacheService.getOrSet`：Single-Flight 并发回源合并（防击穿）、空值短哨兵（防穿透）、TTL 随机抖动（防雪崩）、Redis 故障 Fail-Open 降级；
 *   2. `DomainEventBus`：强类型发布/订阅解耦（零 `forwardRef`）与单订阅者异常隔离；
 *   3. `@nestjs/testing` DI 容器与 AOP 管道：`ValidationPipe` 白名单剥离越权字段、`SnowflakeIdPipe` 类级/实例级双模式校验、
 *      `ResponseTransformInterceptor` 信封包装与 `@SkipEnvelope()` 豁免、`AllExceptionsFilter` PostgreSQL `23505` 冲突转换与未知 SQL 异常脱敏。
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  Controller,
  Get,
  HttpException,
  HttpStatus,
  type ArgumentsHost,
  type ExecutionContext
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { firstValueFrom, of } from 'rxjs';
import { ErrorCode } from '../src/common/constants/err.type';
import { ResponseMessage, SkipEnvelope } from '../src/common/decorators';
import { AppError } from '../src/common/errors/app.error';
import { DomainEventBus, DomainEventsModule } from '../src/common/events/domain-event-bus.service';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { PERMISSION_RESOLVER_TOKEN, RbacGuard } from '../src/common/guards/rbac.guard';
import { sanitizeAuditPayload } from '../src/common/interceptors/operation-log.interceptor';
import {
  ResponseTransformInterceptor,
  withDynamicMessage
} from '../src/common/interceptors/response-transform.interceptor';
import { AppLoggerService, LoggerModule } from '../src/common/logger/app-logger.service';
import { SnowflakeIdPipe } from '../src/common/pipes/snowflake-id.pipe';
import { createAppValidationPipe } from '../src/common/pipes/validation.pipe';
import { isValidEntityId } from '../src/common/snowflake/id-generator';
import { requiredSnowflakeTransformer } from '../src/database/entities/snowflake-base.entity';
import { CacheService } from '../src/database/redis/cache.service';
import type { RedisService } from '../src/database/redis/redis.service';
import {
  AuthTokenService,
  REFRESH_COOKIE_NAME,
  type TokenCookieAdapter
} from '../src/infra/auth-token.service';
import {
  OperationLogController,
  type OperationLogService
} from '../src/modules/operation-log/operation-log.module';

class ProfilePatchTestDto {
  @IsOptional()
  @IsString()
  @MaxLength(16)
  username?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  bio?: string;
}

@Controller('demo')
class DemoEnvelopeController {
  @Get('normal')
  @ResponseMessage('查询成功')
  public getNormal(): { ok: boolean } {
    return { ok: true };
  }

  @Get('stream')
  @SkipEnvelope()
  public getRawStream(): Buffer {
    return Buffer.from('markdown-export');
  }
}

function createSilenceLogger(): AppLoggerService {
  const noop = (): void => undefined;
  return {
    info: noop,
    warn: noop,
    error: noop,
    debug: noop
  } as unknown as AppLoggerService;
}

describe('Enterprise Architecture: High-Concurrency CacheService (Single-Flight & Penetration Guards)', () => {
  it('merges 50 concurrent cache-miss requests into exactly 1 PostgreSQL loader call (Single-Flight)', async () => {
    const store = new Map<string, { value: string; ttl: number }>();
    const mockRedis = {
      client: {
        isOpen: true,
        get: async (k: string) => store.get(k)?.value ?? null,
        set: async (k: string, v: string, opts?: { EX?: number }) => {
          store.set(k, { value: v, ttl: opts?.EX ?? 0 });
          return 'OK';
        },
        del: async (keys: string[]) => {
          for (const k of keys) store.delete(k);
          return keys.length;
        }
      }
    } as unknown as RedisService;

    const cacheService = new CacheService(mockRedis, createSilenceLogger());
    let dbQueryCount = 0;

    const loader = async (): Promise<{ routes: string[] }> => {
      dbQueryCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 25));
      return { routes: ['/dashboard', '/articles'] };
    };

    // 模拟热点缓存过期瞬间 50 个并发请求同时打入
    const concurrentResults = await Promise.all(
      Array.from({ length: 50 }, () =>
        cacheService.getOrSet('app:init:routes:guest', 120, loader, { jitterSeconds: 10 })
      )
    );

    assert.equal(dbQueryCount, 1, 'Single-Flight 应将 50 个并发回源请求合并为仅 1 次数据库查询');
    for (const res of concurrentResults) {
      assert.deepEqual(res, { routes: ['/dashboard', '/articles'] });
    }

    const cachedEntry = store.get('app:init:routes:guest');
    assert.ok(cachedEntry, '回源完成后应自动回填 Redis');
    assert.ok(
      cachedEntry.ttl >= 120 && cachedEntry.ttl <= 130,
      `TTL 抖动应落在 [120, 130] 区间内，实际为 ${cachedEntry.ttl}`
    );

    // 后续请求应直接命中 Redis 缓存，不再触发 loader
    const secondHit = await cacheService.getOrSet('app:init:routes:guest', 120, loader);
    assert.deepEqual(secondHit, { routes: ['/dashboard', '/articles'] });
    assert.equal(dbQueryCount, 1);
  });

  it('caches short-lived null sentinel to block malicious Snowflake ID cache penetration', async () => {
    const store = new Map<string, { value: string; ttl: number }>();
    const mockRedis = {
      client: {
        isOpen: true,
        get: async (k: string) => store.get(k)?.value ?? null,
        set: async (k: string, v: string, opts?: { EX?: number }) => {
          store.set(k, { value: v, ttl: opts?.EX ?? 0 });
          return 'OK';
        }
      }
    } as unknown as RedisService;

    const cacheService = new CacheService(mockRedis, createSilenceLogger());
    let dbCalls = 0;
    const nullLoader = async (): Promise<{ id: string } | null> => {
      dbCalls += 1;
      return null;
    };

    const first = await cacheService.getOrSet('article:detail:999999999', 300, nullLoader, {
      cacheNullTtlSeconds: 15
    });
    const second = await cacheService.getOrSet('article:detail:999999999', 300, nullLoader, {
      cacheNullTtlSeconds: 15
    });

    assert.equal(first, null);
    assert.equal(second, null);
    assert.equal(dbCalls, 1, '空值短哨兵命中后不应再次穿透访问 PostgreSQL');
    assert.equal(store.get('article:detail:999999999')?.ttl, 15);
  });

  it('degrades gracefully (Fail-Open) to DB loader when Redis throws transient network error', async () => {
    const brokenRedis = {
      client: {
        isOpen: true,
        get: async () => {
          throw new Error('ECONNRESET');
        },
        set: async () => {
          throw new Error('ECONNRESET');
        }
      }
    } as unknown as RedisService;

    const cacheService = new CacheService(brokenRedis, createSilenceLogger());
    const data = await cacheService.getOrSet('dict:items:article_status', 60, async () => [
      { label: '已发布', value: '1' }
    ]);

    assert.deepEqual(data, [{ label: '已发布', value: '1' }]);
  });
});

describe('Enterprise Architecture: Post-Commit DomainEventBus & NestJS AOP Pipeline', () => {
  it('resolves DomainEventBus, RbacGuard, and ResponseTransformInterceptor via NestJS DI decorator metadata', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [LoggerModule, DomainEventsModule],
      controllers: [DemoEnvelopeController],
      providers: [
        SnowflakeIdPipe,
        ResponseTransformInterceptor,
        RbacGuard,
        {
          provide: PERMISSION_RESOLVER_TOKEN,
          useValue: async () => ['admin:articles']
        }
      ]
    })
      .overrideProvider(AppLoggerService)
      .useValue(createSilenceLogger())
      .compile();

    const eventBus = moduleRef.get(DomainEventBus);
    const pipeFromDi = moduleRef.get(SnowflakeIdPipe);
    const rbacGuard = moduleRef.get(RbacGuard);
    const diInterceptor = moduleRef.get(ResponseTransformInterceptor);

    // 回归校验：确保 tsc emitDecoratorMetadata 正确为未显式标记 @Inject 的构造参数（如 Reflector）生成 design:paramtypes
    const allowedOnUnprotectedRoute = await rbacGuard.canActivate({
      getHandler: () => DemoEnvelopeController.prototype.getNormal,
      getClass: () => DemoEnvelopeController
    } as unknown as ExecutionContext);
    assert.equal(allowedOnUnprotectedRoute, true);
    assert.ok(diInterceptor instanceof ResponseTransformInterceptor);

    // 验证类级 DI 注入的 SnowflakeIdPipe 正常工作
    assert.equal(
      pipeFromDi.transform('260053436530167808', { type: 'param', data: 'articleId' }),
      '260053436530167808'
    );
    assert.throws(
      () => pipeFromDi.transform('abc-invalid', { type: 'param', data: 'articleId' }),
      (err: unknown) => err instanceof AppError && err.code === ErrorCode.BAD_REQUEST
    );

    const receivedReasons: string[] = [];
    const unsubscribeFailing = eventBus.on('auth.session.disconnect', async () => {
      throw new Error('simulated ws disconnect glitch');
    });
    const unsubscribeHealthy = eventBus.on('auth.session.disconnect', async (payload) => {
      receivedReasons.push(`${payload.userId}:${payload.reason}`);
    });

    await eventBus.emitAndWait('auth.session.disconnect', {
      userId: '1',
      reason: 'passwordChanged'
    });

    assert.deepEqual(
      receivedReasons,
      ['1:passwordChanged'],
      '一个订阅者抛错绝不能阻断其他健康订阅者或污染主调用方'
    );

    unsubscribeFailing();
    unsubscribeHealthy();
    await moduleRef.close();
  });

  it('strips unauthorized mass-assignment fields in ValidationPipe and wraps/skips ResponseTransformInterceptor', async () => {
    const validationPipe = createAppValidationPipe();
    const transformed = (await validationPipe.transform(
      {
        username: 'yolo_dev',
        bio: 'Enterprise NestJS',
        roleId: '1',
        banned: false,
        isAdmin: true
      },
      { type: 'body', metatype: ProfilePatchTestDto }
    )) as Record<string, unknown>;

    assert.equal(transformed.username, 'yolo_dev');
    assert.equal(transformed.bio, 'Enterprise NestJS');
    assert.equal('roleId' in transformed, false, 'whitelist:true 必须剥离未在 DTO 声明的敏感字段');
    assert.equal('banned' in transformed, false);
    assert.equal('isAdmin' in transformed, false);

    const moduleForInterceptor = await Test.createTestingModule({
      providers: [Reflector, ResponseTransformInterceptor]
    }).compile();
    const interceptor = moduleForInterceptor.get(ResponseTransformInterceptor);
    const controller = new DemoEnvelopeController();

    let statusCode = 201;
    const mockContext = (handler: (...args: unknown[]) => unknown): ExecutionContext =>
      ({
        getHandler: () => handler,
        getClass: () => DemoEnvelopeController,
        switchToHttp: () => ({
          getRequest: () => ({ requestId: 'req-trace-001' }),
          getResponse: () => ({
            get statusCode() {
              return statusCode;
            },
            status: (code: number) => {
              statusCode = code;
            }
          })
        })
      }) as unknown as ExecutionContext;

    const normalEnvelope = (await firstValueFrom(
      interceptor.intercept(mockContext(controller.getNormal), {
        handle: () => of(controller.getNormal())
      })
    )) as Record<string, unknown>;

    assert.equal(statusCode, 200, 'POST 默认 201 应统一归一为 200 契约');
    assert.equal(normalEnvelope.code, '200');
    assert.equal(normalEnvelope.message, '查询成功');
    assert.equal(normalEnvelope.requestId, 'req-trace-001');
    assert.deepEqual(normalEnvelope.data, { ok: true });

    const dynamicEnvelope = (await firstValueFrom(
      interceptor.intercept(mockContext(controller.getNormal), {
        handle: () => of(withDynamicMessage({ commentId: '99' }, '已置顶该评论'))
      })
    )) as Record<string, unknown>;
    assert.equal(dynamicEnvelope.message, '已置顶该评论');
    assert.deepEqual(dynamicEnvelope.data, { commentId: '99' });

    const rawStream = await firstValueFrom(
      interceptor.intercept(mockContext(controller.getRawStream), {
        handle: () => of(controller.getRawStream())
      })
    );
    assert.equal(
      Buffer.isBuffer(rawStream),
      true,
      '@SkipEnvelope() 应保持原始二进制流不被信封包裹'
    );
  });

  it('maps PostgreSQL 23505 unique conflict to 40900 and masks unexpected SQL errors into 50000', () => {
    const filter = new AllExceptionsFilter(createSilenceLogger());
    let capturedStatus = 0;
    let capturedBody: Record<string, unknown> = {};

    const mockHost: ArgumentsHost = {
      switchToHttp: () => ({
        getRequest: () => ({
          requestId: 'req-err-777',
          method: 'POST',
          originalUrl: '/api/v1/categories'
        }),
        getResponse: () => ({
          status: (code: number) => {
            capturedStatus = code;
            return {
              json: (body: Record<string, unknown>) => {
                capturedBody = body;
              }
            };
          }
        })
      })
    } as unknown as ArgumentsHost;

    // 1. PostgreSQL SQLSTATE 23505 唯一冲突 -> 409 + 40900
    filter.catch(
      Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' }),
      mockHost
    );
    assert.equal(capturedStatus, 409);
    assert.equal(capturedBody.code, ErrorCode.CONFLICT);
    assert.equal(capturedBody.requestId, 'req-err-777');

    // 2. NestJS 503 HttpException (/ready) -> 503 + 50300
    filter.catch(
      new HttpException({ status: 'NOT_READY' }, HttpStatus.SERVICE_UNAVAILABLE),
      mockHost
    );
    assert.equal(capturedStatus, 503);
    assert.equal(capturedBody.code, '50300');

    // 3. 未知数据库语法错误 -> 500 + 50000 且绝不泄露表名/SQL 片段
    filter.catch(new Error('SELECT password FROM users WHERE id = $1 syntax error'), mockHost);
    assert.equal(capturedStatus, 500);
    assert.equal(capturedBody.code, ErrorCode.INTERNAL_ERROR);
    assert.equal(capturedBody.message, '服务器内部错误');
    assert.equal(String(capturedBody.message).includes('users'), false);
  });
});

describe('Enterprise Architecture: Refactoring Parity & Security Regressions', () => {
  it('distinguishes userLogout vs tokenReplay (all-device disconnect) in AuthTokenService', async () => {
    const prevSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'unit-test-jwt-secret-key-2026-enterprise';

    try {
      const store = new Map<string, string>();
      const mockRedis = {
        client: {
          get: async (k: string) => store.get(k) ?? null,
          set: async (k: string, v: string) => {
            store.set(k, v);
            return 'OK';
          },
          del: async (k: string | string[]) => {
            const keys = Array.isArray(k) ? k : [k];
            for (const item of keys) store.delete(item);
            return keys.length;
          }
        }
      } as unknown as RedisService;

      const eventBus = new DomainEventBus(createSilenceLogger());
      const disconnectEvents: Array<{
        userId: string;
        sessionId?: string | null;
        reason: string;
      }> = [];
      eventBus.on('auth.session.disconnect', (payload) => {
        disconnectEvents.push({
          userId: String(payload.userId),
          sessionId: payload.sessionId,
          reason: payload.reason
        });
      });

      const authTokenService = new AuthTokenService(mockRedis, eventBus);
      const cookies = new Map<string, string>();
      const cookieAdapter: TokenCookieAdapter = {
        getCookie: (name) => cookies.get(name),
        setCookie: (name, val, opts) => {
          if (opts.maxAge === 0 || !val) cookies.delete(name);
          else cookies.set(name, val);
        }
      };

      const issued = await authTokenService.issueSessionTokens(cookieAdapter, {
        userId: '1001',
        username: 'yolo',
        email: 'yolo@example.com',
        role: 1,
        banned: false,
        sessionId: 'sess-alpha'
      });

      // 1. 主动登出：应发出 userLogout（仅当前会话提示“用户已登出”）
      await authTokenService.revokeCurrentSession(cookieAdapter, {
        userId: '1001',
        username: 'yolo',
        email: 'yolo@example.com',
        role: 1,
        banned: false,
        jti: issued.jti,
        sessionId: issued.sessionId
      });
      assert.equal(disconnectEvents.length, 1);
      assert.deepEqual(disconnectEvents[0], {
        userId: '1001',
        sessionId: 'sess-alpha',
        reason: 'userLogout'
      });

      // 2. RefreshToken 重放窃取检测（40102）：应发出 { sessionId: null, reason: 'tokenReplay' } 全端强制踢线
      const secondIssued = await authTokenService.issueSessionTokens(cookieAdapter, {
        userId: '1001',
        username: 'yolo',
        email: 'yolo@example.com',
        role: 1,
        banned: false,
        sessionId: 'sess-beta'
      });
      const stolenRefreshCookie = cookies.get(REFRESH_COOKIE_NAME)!;

      // 合法客户端先完成一次正常轮换（旧 jti 进入 refresh_used:<jti>）
      await authTokenService.rotateRefreshToken(cookieAdapter, async () => ({
        id: '1001',
        username: 'yolo',
        email: 'yolo@example.com',
        role: 1,
        banned: false
      }));
      assert.equal(store.get(`refresh_used:${secondIssued.jti}`), '1');

      // 攻击者重放旧 Cookie
      cookies.set(REFRESH_COOKIE_NAME, stolenRefreshCookie);
      await assert.rejects(
        () =>
          authTokenService.rotateRefreshToken(cookieAdapter, async () => ({
            id: '1001',
            username: 'yolo',
            email: 'yolo@example.com',
            role: 1,
            banned: false
          })),
        (err: unknown) => err instanceof AppError && err.code === ErrorCode.AUTH_REPLAY_DETECTED
      );

      assert.equal(disconnectEvents.length, 2);
      assert.deepEqual(disconnectEvents[1], {
        userId: '1001',
        sessionId: null,
        reason: 'tokenReplay'
      });
    } finally {
      if (prevSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = prevSecret;
    }
  });

  it('sanitizes uploaded file metadata in audit logs without leaking server /tmp paths', () => {
    const fromNormalized = sanitizeAuditPayload({
      body: { title: '深度解析 NestJS' },
      uploadedFiles: {
        cover: {
          fieldname: 'cover',
          originalFilename: '企业架构封面图.png',
          filepath: '/tmp/yolo-blog-uploads/secret-uuid.png',
          mimetype: 'image/png',
          size: 40960
        }
      },
      files: [
        {
          fieldname: 'cover',
          originalname: 'garbled.png',
          destination: '/tmp/yolo-blog-uploads',
          path: '/tmp/yolo-blog-uploads/secret-uuid.png',
          mimetype: 'image/png',
          size: 40960
        }
      ]
    });

    assert.ok(fromNormalized);
    const serializedNormalized = JSON.stringify(fromNormalized);
    assert.equal(serializedNormalized.includes('/tmp/yolo-blog-uploads'), false);
    assert.equal(serializedNormalized.includes('企业架构封面图.png'), true);

    const fromRawMulter = sanitizeAuditPayload({
      files: [
        {
          fieldname: 'images',
          originalname: 'diagram.webp',
          destination: '/var/folders/xx/yolo-blog-uploads',
          path: '/var/folders/xx/yolo-blog-uploads/raw.webp',
          mimetype: 'image/webp',
          size: 12345
        }
      ]
    });
    assert.ok(fromRawMulter);
    assert.equal(JSON.stringify(fromRawMulter).includes('/var/folders'), false);
    assert.deepEqual(fromRawMulter.files, [
      {
        fieldname: 'images',
        name: 'diagram.webp',
        size: 12345,
        mimetype: 'image/webp'
      }
    ]);
  });

  it('generates fallback 64-bit Snowflake ID when requiredSnowflakeTransformer receives empty input', () => {
    const generated = requiredSnowflakeTransformer.to(undefined);
    assert.equal(typeof generated, 'string');
    assert.equal(isValidEntityId(generated), true);
    assert.equal(requiredSnowflakeTransformer.to('260053436530167808'), '260053436530167808');
  });

  it('supports both Body and Query beforeDays in OperationLogController.prune', async () => {
    const receivedDays: number[] = [];
    const mockService = {
      pruneOperationLogs: async (days: number) => {
        receivedDays.push(days);
        return 12;
      }
    } as unknown as OperationLogService;

    const controller = new OperationLogController(mockService);

    const viaBody = await controller.prune({ beforeDays: 60 }, {});
    assert.deepEqual(viaBody, { deletedCount: 12, beforeDays: 60 });

    const viaQuery = await controller.prune({}, { beforeDays: 90 });
    assert.deepEqual(viaQuery, { deletedCount: 12, beforeDays: 90 });
    assert.deepEqual(receivedDays, [60, 90]);

    await assert.rejects(
      () => controller.prune({}, {}),
      (err: unknown) => err instanceof AppError && err.code === ErrorCode.BAD_REQUEST
    );
  });
});
