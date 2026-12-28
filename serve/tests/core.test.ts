/**
 * @fileoverview 后端核心底座冒烟与高并发缓存合并单测（Snowflake 雪花 ID、分页工具、12 正交 ErrorCode、PostgreSQL 配置校验、CacheService Single-Flight）
 */
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ErrorCode } from '../src/common/constants/err.type';
import { AppError } from '../src/common/errors/app.error';
import { AppLoggerService } from '../src/common/logger/app-logger.service';
import {
  generateId,
  isValidEntityId,
  SnowflakeGenerator
} from '../src/common/snowflake/id-generator';
import {
  buildCursorResult,
  parseCursorLimit,
  parsePagination
} from '../src/common/utils/pagination.util';
import { withTimeout } from '../src/common/utils/with-timeout.util';
import { getDbConfig, getRedisConfig, validateEnv } from '../src/config/env.validation';
import { CacheService } from '../src/database/redis/cache.service';
import type { RedisService } from '../src/database/redis/redis.service';

describe('SnowflakeGenerator', () => {
  it('generates strictly monotonic unique 64-bit string IDs', () => {
    const ids = new Set<string>();
    let prev = 0n;
    for (let i = 0; i < 2000; i += 1) {
      const id = generateId();
      assert.equal(typeof id, 'string');
      assert.equal(isValidEntityId(id), true);
      const current = BigInt(id);
      assert.equal(current > prev, true);
      prev = current;
      ids.add(id);
    }
    assert.equal(ids.size, 2000);
  });

  it('rejects out-of-range workerId', () => {
    assert.throws(() => new SnowflakeGenerator(1024));
    assert.throws(() => new SnowflakeGenerator(-1));
  });
});

describe('Pagination helpers', () => {
  it('clamps pageNum >= 1 and pageSize <= 100', () => {
    const res = parsePagination({ pageNum: -5, pageSize: 999 });
    assert.deepEqual(res, { pageNum: 1, pageSize: 100, limit: 100, offset: 0 });
  });

  it('builds exact limit+1 cursor pagination results', () => {
    assert.equal(parseCursorLimit(500), 100);
    const hasMoreRes = buildCursorResult(['a', 'b', 'c'], 2, (last) => ({
      lastId: last,
      lastSortValue: 1
    }));
    assert.equal(hasMoreRes.hasMore, true);
    assert.deepEqual(hasMoreRes.list, ['a', 'b']);
    assert.deepEqual(hasMoreRes.nextCursor, { lastId: 'b', lastSortValue: 1 });

    const doneRes = buildCursorResult(['a', 'b'], 2, (last) => ({
      lastId: last,
      lastSortValue: 1
    }));
    assert.equal(doneRes.hasMore, false);
    assert.deepEqual(doneRes.list, ['a', 'b']);
  });
});

describe('Orthogonal ErrorCode, AppError factories & Config validation', () => {
  it('provides exactly 12 orthogonal ErrorCodes and semantic AppError factories', () => {
    assert.equal(Object.keys(ErrorCode).length, 12);

    const conflictErr = AppError.conflict('分类名已存在');
    assert.equal(conflictErr instanceof Error, true);
    assert.equal(conflictErr.isAppError, true);
    assert.equal(conflictErr.code, ErrorCode.CONFLICT);
    assert.equal(conflictErr.status, 409);
    assert.equal(conflictErr.message, '分类名已存在');

    const bizErr = AppError.business('账号或密码错误');
    assert.equal(bizErr.code, ErrorCode.BUSINESS_ERROR);
    assert.equal(bizErr.status, 422);

    const upstreamErr = AppError.upstream('图床服务暂不可用');
    assert.equal(upstreamErr.code, ErrorCode.UPSTREAM_ERROR);
    assert.equal(upstreamErr.status, 502);
  });

  it('fails fast when required env vars are missing and passes with valid PostgreSQL config', () => {
    assert.throws(() => validateEnv({}), /环境变量配置校验失败/);

    const valid = validateEnv({
      PG_HOST: '127.0.0.1',
      PG_USER: 'root',
      PG_PASSWORD: 'test_password_placeholder',
      PG_DATABASE: 'blog',
      REDIS_HOST: '127.0.0.1',
      JWT_SECRET: 'super_secret_jwt_key_123456'
    });
    assert.equal(valid.PORT, 8090);
    assert.equal(valid.PG_PORT, 5432);
    assert.equal(valid.SNOWFLAKE_WORKER_ID, 1);

    assert.throws(
      () =>
        validateEnv({
          PG_HOST: '127.0.0.1',
          PG_USER: 'root',
          PG_PASSWORD: 'test_password_placeholder',
          PG_DATABASE: 'blog',
          PG_POOL_MIN: '30',
          PG_POOL_MAX: '10',
          REDIS_HOST: '127.0.0.1',
          JWT_SECRET: 'super_secret_jwt_key_123456'
        }),
      /PG_POOL_MIN 不能大于 PG_POOL_MAX/
    );
  });

  it('builds structured PostgreSQL/Redis configs safely and enforces health timeout', async () => {
    const dbCfg = getDbConfig({
      PG_HOST: '127.0.0.1',
      PG_PORT: '5433',
      PG_USER: 'admin',
      PG_PASSWORD: 'p@ss:w/rd#1%',
      PG_DATABASE: 'yolo_blog',
      PG_SSL: 'true'
    });
    assert.equal(dbCfg.port, 5433);
    assert.equal(dbCfg.password, 'p@ss:w/rd#1%');
    assert.equal(dbCfg.ssl, true);
    assert.equal(dbCfg.connectTimeoutMs, 10000);
    assert.equal(dbCfg.statementTimeoutMs, 15000);

    const redisNoPwd = getRedisConfig({
      REDIS_HOST: '127.0.0.1',
      REDIS_PORT: '6379',
      REDIS_PASSWORD: '',
      REDIS_DB: '2',
      ENABLE_COMMENT_MODULE: 'false'
    });
    assert.equal(redisNoPwd.password, '');
    assert.equal(redisNoPwd.database, 2);
    assert.equal(redisNoPwd.enablePubSub, false);

    const redisSpecialPwd = getRedisConfig({
      REDIS_HOST: '127.0.0.1',
      REDIS_USERNAME: 'app_user',
      REDIS_PASSWORD: 'r@d:s#p%w/d',
      REDIS_TLS: 'true',
      ENABLE_COMMENT_MODULE: 'true'
    });
    assert.equal(redisSpecialPwd.username, 'app_user');
    assert.equal(redisSpecialPwd.password, 'r@d:s#p%w/d');
    assert.equal(redisSpecialPwd.tls, true);
    assert.equal(redisSpecialPwd.enablePubSub, true);

    assert.equal(await withTimeout(Promise.resolve('PONG'), 200), 'PONG');
    await assert.rejects(
      () => withTimeout(new Promise((resolve) => setTimeout(resolve, 200)), 25),
      /health check timeout/
    );
  });
});

describe('CacheService High-Concurrency Single-Flight Protection', () => {
  it('merges 50 concurrent cache-miss callers into a single DB loader execution', async () => {
    const store = new Map<string, string>();
    const mockRedis = {
      client: {
        isOpen: true,
        get: async (key: string) => store.get(key) ?? null,
        set: async (key: string, val: string) => {
          store.set(key, val);
          return 'OK';
        },
        del: async (keys: string | string[]) => {
          const arr = Array.isArray(keys) ? keys : [keys];
          for (const k of arr) store.delete(k);
          return arr.length;
        }
      }
    } as unknown as RedisService;

    const cache = new CacheService(mockRedis, new AppLoggerService());
    let dbLoadCount = 0;

    const concurrentTasks = Array.from({ length: 50 }, () =>
      cache.getOrSet('hot:dict:article_status', 60, async () => {
        dbLoadCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return [{ label: '已发布', value: '1' }];
      })
    );

    const results = await Promise.all(concurrentTasks);
    assert.equal(dbLoadCount, 1, 'Single-Flight 应确保 50 个并发请求仅触发 1 次数据库回源');
    assert.equal(results.length, 50);
    assert.deepEqual(results[0], [{ label: '已发布', value: '1' }]);
  });
});
