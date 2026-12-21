/*
 * @Description: 后端核心底座冒烟单测（Snowflake 雪花 ID、分页工具、12 个正交 ErrorCode 与 AppError 语义工厂、环境变量校验）
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { generateId, isValidEntityId, SnowflakeIdGenerator } = require('../src/common/idGenerator');
const {
  parsePagination,
  parseCursorLimit,
  buildCursorResult
} = require('../src/common/pagination');
const { AppError, ErrorCode } = require('../src/common/AppError');
const { validateEnv, getDbConfig, getRedisConfig } = require('../src/config/index');
const { withTimeout } = require('../src/common/withTimeout');

describe('SnowflakeIdGenerator', () => {
  it('generates strictly monotonic unique 64-bit string IDs', () => {
    const ids = new Set();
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
    assert.throws(() => new SnowflakeIdGenerator(1024));
    assert.throws(() => new SnowflakeIdGenerator(-1));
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

  it('fails fast when required env vars are missing and passes with valid config', () => {
    assert.throws(() => validateEnv({}), /环境变量配置校验失败/);

    const valid = validateEnv({
      MYSQL_HOST: '127.0.0.1',
      MYSQL_USER: 'root',
      MYSQL_PASSWORD: 'secret',
      MYSQL_DATABASE: 'blog',
      REDIS_HOST: '127.0.0.1',
      JWT_SECRET: 'super_secret_jwt_key_123456'
    });
    assert.equal(valid.PORT, 8090);
    assert.equal(valid.SNOWFLAKE_WORKER_ID, 1);

    // 校验连接池下限不得大于上限
    assert.throws(
      () =>
        validateEnv({
          MYSQL_HOST: '127.0.0.1',
          MYSQL_USER: 'root',
          MYSQL_PASSWORD: 'secret',
          MYSQL_DATABASE: 'blog',
          MYSQL_POOL_MIN: '30',
          MYSQL_POOL_MAX: '10',
          REDIS_HOST: '127.0.0.1',
          JWT_SECRET: 'super_secret_jwt_key_123456'
        }),
      /MYSQL_POOL_MIN 不能大于 MYSQL_POOL_MAX/
    );
  });

  it('builds structured DB/Redis configs safely (empty & special-char passwords) and enforces health timeout', async () => {
    const dbCfg = getDbConfig({
      MYSQL_HOST: '127.0.0.1',
      MYSQL_PORT: '3307',
      MYSQL_USER: 'admin',
      MYSQL_PASSWORD: 'p@ss:w/rd#1%',
      MYSQL_DATABASE: 'yolo_blog',
      MYSQL_SSL: 'true'
    });
    assert.equal(dbCfg.port, 3307);
    assert.equal(dbCfg.password, 'p@ss:w/rd#1%');
    assert.equal(dbCfg.ssl, true);
    assert.equal(dbCfg.connectTimeoutMs, 10000);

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
