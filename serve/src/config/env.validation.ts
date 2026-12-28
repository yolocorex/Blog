/**
 * @fileoverview 后端环境变量启动期强校验与结构化连接配置中心
 * @description
 *   遵循 Twelve-Factor App 与 Fail-Fast 工程原则：服务启动阶段一次性校验全部关键连接参数与密钥，
 *   任何缺失或越界配置立即阻断启动，杜绝服务“带病上线”。
 */
import dotenv from 'dotenv';

dotenv.config();

/** PostgreSQL 结构化连接与连接池配置 */
export interface PgDatabaseConfig {
  readonly host: string;
  readonly port: number;
  readonly user: string;
  readonly password: string;
  readonly database: string;
  readonly poolMax: number;
  readonly poolMin: number;
  readonly idleTimeoutMs: number;
  readonly connectTimeoutMs: number;
  readonly statementTimeoutMs: number;
  readonly slowQueryMs: number;
  readonly ssl: boolean;
  readonly autoSync: boolean;
}

/** Redis v5 结构化连接配置（禁用 URL 字符串拼接，原生兼容特殊字符密码与 ACL） */
export interface RedisConnectionConfig {
  readonly host: string;
  readonly port: number;
  readonly username: string;
  readonly password: string;
  readonly database: number;
  readonly tls: boolean;
  readonly name: string;
  readonly enablePubSub: boolean;
}

/** 经校验并填充默认值后的全局应用环境变量结构 */
export interface ValidatedEnvConfig {
  readonly NODE_ENV: 'development' | 'test' | 'production';
  readonly PORT: number;
  readonly LOG_LEVEL: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  readonly SNOWFLAKE_WORKER_ID: number;
  readonly DB_AUTO_SYNC: 'true' | 'false';
  readonly ENABLE_COMMENT_MODULE: 'true' | 'false';
  readonly PG_HOST: string;
  readonly PG_PORT: number;
  readonly PG_USER: string;
  readonly PG_PASSWORD: string;
  readonly PG_DATABASE: string;
  readonly PG_POOL_MAX: number;
  readonly PG_POOL_MIN: number;
  readonly PG_IDLE_TIMEOUT_MS: number;
  readonly PG_CONNECT_TIMEOUT_MS: number;
  readonly PG_STATEMENT_TIMEOUT_MS: number;
  readonly PG_SLOW_QUERY_MS: number;
  readonly PG_SSL: 'true' | 'false';
  readonly REDIS_HOST: string;
  readonly REDIS_PORT: number;
  readonly REDIS_USERNAME: string;
  readonly REDIS_PASSWORD: string;
  readonly REDIS_DB: number;
  readonly REDIS_TLS: 'true' | 'false';
  readonly REDIS_NAME: string;
  readonly READY_CHECK_TIMEOUT_MS: number;
  readonly JWT_SECRET: string;
  readonly ACCESS_EXPIRE: string;
  readonly REFRESH_EXPIRE: string;
  readonly AUTH_COOKIE_PATH: string;
  readonly REDIS_TOKEN_CACHE_TTL: number;
  readonly BLACK_JTI_CACHE_TTL: number;
  readonly REDIS_NOTICE_CACHE_TTL: number;
  readonly AUTH_REQUIRE_ENCRYPTED_PASSWORD: 'true' | 'false';
  readonly USER_EMAIL: string;
  readonly USER_EMAIL_PASS: string;
  readonly SMTP_HOST: string;
  readonly SMTP_PORT: number;
  readonly SMTP_SECURE: 'true' | 'false';
  readonly EMAIL_CODE_EXPIRE: number;
  readonly EMAIL_LIMIT: number;
  readonly IP_LIMIT: number;
  readonly GITHUB_OWNER: string;
  readonly GITHUB_REPO: string;
  readonly GITHUB_TOKEN: string;
  readonly GITHUB_USER_DIR: string;
  readonly GITHUB_MD_DIR: string;
  readonly GITHUB_COVER_DIR: string;
}

const VALID_NODE_ENVS = new Set(['development', 'test', 'production']);
const VALID_LOG_LEVELS = new Set(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']);

/**
 * 解析 Express `trust proxy` 安全策略（默认仅信任单层反向代理跳数 `1`，严禁无条件布尔 `true` 防伪造 `X-Forwarded-For` 绕过限流）
 *
 * @param raw 环境变量 `TRUST_PROXY` 原始值（支持 `'false'`/`'0'`、正整数跳数 `'1'`/`'2'` 或 `'loopback'` 等网段标识）
 * @returns Express `app.set('trust proxy', ...)` 安全配置值
 */
export function resolveTrustProxySetting(raw?: string): number | boolean | string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'true') {
    return 1;
  }
  if (trimmed.toLowerCase() === 'false' || trimmed === '0') {
    return false;
  }
  if (/^[1-9]\d*$/.test(trimmed)) {
    return Math.min(Number(trimmed), 10);
  }
  return trimmed;
}

function parseIntInRange(
  raw: string | undefined,
  defaultValue: number,
  min: number,
  max: number,
  keyName: string,
  errors: string[]
): number {
  if (raw === undefined || raw === '') return defaultValue;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    errors.push(`${keyName} 必须是 ${min} ~ ${max} 之间的整数`);
    return defaultValue;
  }
  return parsed;
}

function parseBoolString(
  raw: string | undefined,
  defaultValue: 'true' | 'false',
  keyName: string,
  errors: string[]
): 'true' | 'false' {
  if (raw === undefined || raw === '') return defaultValue;
  if (raw !== 'true' && raw !== 'false') {
    errors.push(`${keyName} 只能为 "true" 或 "false"`);
    return defaultValue;
  }
  return raw;
}

/**
 * 校验并规范化环境变量（启动期由 ConfigModule 调用，亦可由单测传入沙箱对象独立验证）
 *
 * @param rawEnv 待校验的原始环境变量字典
 * @returns 补齐默认值后的强类型环境变量配置
 * @throws {Error} 缺少必需字段或数值范围越界时抛出汇总错误明细
 */
export function validateEnv(
  rawEnv: Record<string, string | undefined> = process.env
): ValidatedEnvConfig {
  const errors: string[] = [];

  const nodeEnvRaw = rawEnv.NODE_ENV || 'development';
  if (!VALID_NODE_ENVS.has(nodeEnvRaw)) {
    errors.push('NODE_ENV 必须是 development / test / production 之一');
  }

  const logLevelRaw = rawEnv.LOG_LEVEL || 'info';
  if (!VALID_LOG_LEVELS.has(logLevelRaw)) {
    errors.push('LOG_LEVEL 不合法');
  }

  // 兼容传入 PG_*（标准）并在单测未迁移变量名时给出清晰缺失提示
  const pgHost = (rawEnv.PG_HOST ?? '').trim();
  const pgUser = (rawEnv.PG_USER ?? '').trim();
  const pgDatabase = (rawEnv.PG_DATABASE ?? '').trim();
  const pgPassword = rawEnv.PG_PASSWORD;
  const redisHost = (rawEnv.REDIS_HOST ?? '').trim();
  const jwtSecret = rawEnv.JWT_SECRET ?? '';

  if (!pgHost) errors.push('缺少必需环境变量 PG_HOST');
  if (!pgUser) errors.push('缺少必需环境变量 PG_USER');
  if (pgPassword === undefined) errors.push('缺少必需环境变量 PG_PASSWORD');
  if (!pgDatabase) errors.push('缺少必需环境变量 PG_DATABASE');
  if (!redisHost) errors.push('缺少必需环境变量 REDIS_HOST');
  if (!jwtSecret || jwtSecret.length < 8) {
    errors.push('JWT_SECRET 长度至少为 8 位');
  }

  const poolMax = parseIntInRange(rawEnv.PG_POOL_MAX, 20, 1, 200, 'PG_POOL_MAX', errors);
  const poolMin = parseIntInRange(rawEnv.PG_POOL_MIN, 2, 0, 50, 'PG_POOL_MIN', errors);
  if (poolMin > poolMax) {
    errors.push('PG_POOL_MIN 不能大于 PG_POOL_MAX');
  }

  const config: ValidatedEnvConfig = {
    NODE_ENV: nodeEnvRaw as ValidatedEnvConfig['NODE_ENV'],
    PORT: parseIntInRange(rawEnv.PORT, 8090, 1, 65535, 'PORT', errors),
    LOG_LEVEL: logLevelRaw as ValidatedEnvConfig['LOG_LEVEL'],
    SNOWFLAKE_WORKER_ID: parseIntInRange(
      rawEnv.SNOWFLAKE_WORKER_ID,
      1,
      0,
      1023,
      'SNOWFLAKE_WORKER_ID',
      errors
    ),
    DB_AUTO_SYNC: parseBoolString(rawEnv.DB_AUTO_SYNC, 'false', 'DB_AUTO_SYNC', errors),
    ENABLE_COMMENT_MODULE: parseBoolString(
      rawEnv.ENABLE_COMMENT_MODULE,
      'true',
      'ENABLE_COMMENT_MODULE',
      errors
    ),
    PG_HOST: pgHost,
    PG_PORT: parseIntInRange(rawEnv.PG_PORT, 5432, 1, 65535, 'PG_PORT', errors),
    PG_USER: pgUser,
    PG_PASSWORD: pgPassword ?? '',
    PG_DATABASE: pgDatabase,
    PG_POOL_MAX: poolMax,
    PG_POOL_MIN: poolMin,
    PG_IDLE_TIMEOUT_MS: parseIntInRange(
      rawEnv.PG_IDLE_TIMEOUT_MS,
      10000,
      1000,
      300000,
      'PG_IDLE_TIMEOUT_MS',
      errors
    ),
    PG_CONNECT_TIMEOUT_MS: parseIntInRange(
      rawEnv.PG_CONNECT_TIMEOUT_MS,
      10000,
      1000,
      120000,
      'PG_CONNECT_TIMEOUT_MS',
      errors
    ),
    PG_STATEMENT_TIMEOUT_MS: parseIntInRange(
      rawEnv.PG_STATEMENT_TIMEOUT_MS,
      15000,
      1000,
      120000,
      'PG_STATEMENT_TIMEOUT_MS',
      errors
    ),
    PG_SLOW_QUERY_MS: parseIntInRange(
      rawEnv.PG_SLOW_QUERY_MS,
      500,
      10,
      60000,
      'PG_SLOW_QUERY_MS',
      errors
    ),
    PG_SSL: parseBoolString(rawEnv.PG_SSL, 'false', 'PG_SSL', errors),
    REDIS_HOST: redisHost,
    REDIS_PORT: parseIntInRange(rawEnv.REDIS_PORT, 6379, 1, 65535, 'REDIS_PORT', errors),
    REDIS_USERNAME: rawEnv.REDIS_USERNAME ?? '',
    REDIS_PASSWORD: rawEnv.REDIS_PASSWORD ?? '',
    REDIS_DB: parseIntInRange(rawEnv.REDIS_DB, 0, 0, 15, 'REDIS_DB', errors),
    REDIS_TLS: parseBoolString(rawEnv.REDIS_TLS, 'false', 'REDIS_TLS', errors),
    REDIS_NAME: rawEnv.REDIS_NAME || 'yolo-blog',
    READY_CHECK_TIMEOUT_MS: parseIntInRange(
      rawEnv.READY_CHECK_TIMEOUT_MS,
      2500,
      200,
      30000,
      'READY_CHECK_TIMEOUT_MS',
      errors
    ),
    JWT_SECRET: jwtSecret,
    ACCESS_EXPIRE: rawEnv.ACCESS_EXPIRE || '15m',
    REFRESH_EXPIRE: rawEnv.REFRESH_EXPIRE || '7d',
    AUTH_COOKIE_PATH: rawEnv.AUTH_COOKIE_PATH || '/',
    REDIS_TOKEN_CACHE_TTL: parseIntInRange(
      rawEnv.REDIS_TOKEN_CACHE_TTL,
      7,
      1,
      365,
      'REDIS_TOKEN_CACHE_TTL',
      errors
    ),
    BLACK_JTI_CACHE_TTL: parseIntInRange(
      rawEnv.BLACK_JTI_CACHE_TTL,
      15,
      1,
      1440,
      'BLACK_JTI_CACHE_TTL',
      errors
    ),
    REDIS_NOTICE_CACHE_TTL: parseIntInRange(
      rawEnv.REDIS_NOTICE_CACHE_TTL,
      2,
      1,
      1440,
      'REDIS_NOTICE_CACHE_TTL',
      errors
    ),
    AUTH_REQUIRE_ENCRYPTED_PASSWORD: parseBoolString(
      rawEnv.AUTH_REQUIRE_ENCRYPTED_PASSWORD,
      'false',
      'AUTH_REQUIRE_ENCRYPTED_PASSWORD',
      errors
    ),
    USER_EMAIL: rawEnv.USER_EMAIL ?? '',
    USER_EMAIL_PASS: rawEnv.USER_EMAIL_PASS ?? '',
    SMTP_HOST: rawEnv.SMTP_HOST || 'smtp.qq.com',
    SMTP_PORT: parseIntInRange(rawEnv.SMTP_PORT, 25, 1, 65535, 'SMTP_PORT', errors),
    SMTP_SECURE: parseBoolString(rawEnv.SMTP_SECURE, 'false', 'SMTP_SECURE', errors),
    EMAIL_CODE_EXPIRE: parseIntInRange(
      rawEnv.EMAIL_CODE_EXPIRE,
      5,
      1,
      60,
      'EMAIL_CODE_EXPIRE',
      errors
    ),
    EMAIL_LIMIT: parseIntInRange(rawEnv.EMAIL_LIMIT, 10, 1, 1000, 'EMAIL_LIMIT', errors),
    IP_LIMIT: parseIntInRange(rawEnv.IP_LIMIT, 20, 1, 5000, 'IP_LIMIT', errors),
    GITHUB_OWNER: rawEnv.GITHUB_OWNER ?? '',
    GITHUB_REPO: rawEnv.GITHUB_REPO ?? '',
    GITHUB_TOKEN: rawEnv.GITHUB_TOKEN ?? '',
    GITHUB_USER_DIR: rawEnv.GITHUB_USER_DIR || 'user',
    GITHUB_MD_DIR: rawEnv.GITHUB_MD_DIR || 'md',
    GITHUB_COVER_DIR: rawEnv.GITHUB_COVER_DIR || 'cover'
  };

  if (errors.length > 0) {
    throw new Error(`环境变量配置校验失败: ${errors.join('; ')}`);
  }

  return config;
}

/**
 * 提取 PostgreSQL 结构化连接与高并发连接池配置
 *
 * @param env 环境变量字典
 * @returns 结构化 PG 连接参数（含 statementTimeoutMs 慢 SQL 熔断阈值）
 */
export function getDbConfig(
  env: Record<string, string | undefined> = process.env
): PgDatabaseConfig {
  const isProd = env.NODE_ENV === 'production';
  return {
    host: env.PG_HOST || '127.0.0.1',
    port: Number(env.PG_PORT) || 5432,
    user: env.PG_USER || 'root',
    password: env.PG_PASSWORD || '',
    database: env.PG_DATABASE || 'blog',
    poolMax: Number(env.PG_POOL_MAX) || 20,
    poolMin: env.PG_POOL_MIN === undefined ? 2 : Number(env.PG_POOL_MIN),
    idleTimeoutMs: Number(env.PG_IDLE_TIMEOUT_MS) || 10000,
    connectTimeoutMs: Number(env.PG_CONNECT_TIMEOUT_MS) || 10000,
    statementTimeoutMs: Number(env.PG_STATEMENT_TIMEOUT_MS) || 15000,
    slowQueryMs: Number(env.PG_SLOW_QUERY_MS) || 500,
    ssl: env.PG_SSL === 'true',
    // 生产环境硬禁自动同步表结构，强制走版本化 SQL 迁移（ADR-009）
    autoSync: !isProd && env.DB_AUTO_SYNC === 'true'
  };
}

/**
 * 提取 Redis v5 结构化连接配置（严禁拼接 URL 字符串，遵循 ADR-008）
 *
 * @param env 环境变量字典
 * @returns 结构化 Redis 客户端选项源数据
 */
export function getRedisConfig(
  env: Record<string, string | undefined> = process.env
): RedisConnectionConfig {
  return {
    host: env.REDIS_HOST || '127.0.0.1',
    port: Number(env.REDIS_PORT) || 6379,
    username: env.REDIS_USERNAME || '',
    password: env.REDIS_PASSWORD || '',
    database: Number(env.REDIS_DB) || 0,
    tls: env.REDIS_TLS === 'true',
    name: env.REDIS_NAME || 'yolo-blog',
    enablePubSub: env.ENABLE_COMMENT_MODULE !== 'false'
  };
}
