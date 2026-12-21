/*
 * @Description: 后端环境变量加载与启动期 Joi 强校验配置中心（缺漏关键密钥或连接参数时 Fail-Fast）
 */
const Joi = require('joi');
const dotenv = require('dotenv');

dotenv.config();

/**
 * 后端必需及可选环境变量校验规则
 */
const envSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().integer().min(1).max(65535).default(8090),
  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent')
    .default('info'),
  SNOWFLAKE_WORKER_ID: Joi.number().integer().min(0).max(1023).default(1),
  DB_AUTO_SYNC: Joi.string().valid('true', 'false').default('false'),
  ENABLE_COMMENT_MODULE: Joi.string().valid('true', 'false').default('false'),

  // MySQL 连接与连接池
  MYSQL_HOST: Joi.string().required(),
  MYSQL_PORT: Joi.number().integer().min(1).max(65535).default(3306),
  MYSQL_USER: Joi.string().required(),
  MYSQL_PASSWORD: Joi.string().allow('').required(),
  MYSQL_DATABASE: Joi.string().required(),
  MYSQL_POOL_MAX: Joi.number().integer().min(1).max(200).default(20),
  MYSQL_POOL_MIN: Joi.number().integer().min(0).max(50).default(2),
  MYSQL_SLOW_QUERY_MS: Joi.number().integer().min(10).default(500),
  MYSQL_CONNECT_TIMEOUT_MS: Joi.number().integer().min(1000).default(10000),
  MYSQL_POOL_ACQUIRE_MS: Joi.number().integer().min(1000).default(30000),
  MYSQL_POOL_IDLE_MS: Joi.number().integer().min(1000).default(10000),
  MYSQL_SSL: Joi.string().valid('true', 'false').default('false'),

  // Redis 连接
  REDIS_HOST: Joi.string().required(),
  REDIS_PORT: Joi.number().integer().min(1).max(65535).default(6379),
  REDIS_USERNAME: Joi.string().allow('').default(''),
  REDIS_PASSWORD: Joi.string().allow('').default(''),
  REDIS_DB: Joi.number().integer().min(0).max(15).default(0),
  REDIS_TLS: Joi.string().valid('true', 'false').default('false'),
  REDIS_NAME: Joi.string().allow('').default('yolo-blog'),

  // 健康探针
  READY_CHECK_TIMEOUT_MS: Joi.number().integer().min(200).max(30000).default(2500),

  // JWT 双 Token 与 Cookie 配置
  JWT_SECRET: Joi.string().min(8).required(),
  ACCESS_EXPIRE: Joi.string().default('15m'),
  REFRESH_EXPIRE: Joi.string().default('7d'),
  AUTH_COOKIE_PATH: Joi.string().default('/'),
  REDIS_TOKEN_CACHE_TTL: Joi.number().integer().min(1).default(7),
  BLACK_JTI_CACHE_TTL: Joi.number().integer().min(1).default(15),
  REDIS_NOTICE_CACHE_TTL: Joi.number().integer().min(1).default(2),

  // 邮箱与验证码限流配置
  USER_EMAIL: Joi.string().allow('').default(''),
  USER_EMAIL_PASS: Joi.string().allow('').default(''),
  SMTP_HOST: Joi.string().default('smtp.qq.com'),
  SMTP_PORT: Joi.number().integer().default(25),
  SMTP_SECURE: Joi.string().valid('true', 'false').default('false'),
  EMAIL_CODE_EXPIRE: Joi.number().integer().min(1).default(5),
  EMAIL_LIMIT: Joi.number().integer().min(1).default(10),
  IP_LIMIT: Joi.number().integer().min(1).default(20),

  // GitHub 图床配置（可选，未启用图床上传时允许为空）
  GITHUB_OWNER: Joi.string().allow('').default(''),
  GITHUB_REPO: Joi.string().allow('').default(''),
  GITHUB_TOKEN: Joi.string().allow('').default(''),
  GITHUB_USER_DIR: Joi.string().default('user'),
  GITHUB_MD_DIR: Joi.string().default('md'),
  GITHUB_COVER_DIR: Joi.string().default('cover')
}).unknown(true);

/**
 * 校验当前进程环境变量（仅在应用启动期调用，便于单测独立导入模块）
 *
 * @param {Record<string, string | undefined>} [rawEnv=process.env] 待校验环境变量对象
 * @returns {Record<string, unknown>} 通过校验并补齐默认值后的配置对象
 * @throws {Error} 缺少必需环境变量或类型非法时抛出明确错误
 */
function validateEnv(rawEnv = process.env) {
  const { error, value } = envSchema.validate(rawEnv, { abortEarly: false });
  if (error) {
    const details = error.details.map((item) => item.message).join('; ');
    throw new Error(`环境变量配置校验失败: ${details}`);
  }
  if (Number(value.MYSQL_POOL_MIN) > Number(value.MYSQL_POOL_MAX)) {
    throw new Error('环境变量配置校验失败: MYSQL_POOL_MIN 不能大于 MYSQL_POOL_MAX');
  }
  return value;
}

/**
 * 读取 MySQL 结构化连接配置（带默认值，供连接层与迁移 CLI 复用，避免散读 process.env）
 *
 * @param {Record<string, string | undefined>} [env=process.env] 环境变量对象
 * @returns {object} MySQL 连接配置
 */
function getDbConfig(env = process.env) {
  return {
    host: env.MYSQL_HOST,
    port: Number(env.MYSQL_PORT) || 3306,
    user: env.MYSQL_USER,
    password: env.MYSQL_PASSWORD || '',
    database: env.MYSQL_DATABASE,
    poolMax: Number(env.MYSQL_POOL_MAX) || 20,
    poolMin: env.MYSQL_POOL_MIN === undefined ? 2 : Number(env.MYSQL_POOL_MIN),
    poolAcquireMs: Number(env.MYSQL_POOL_ACQUIRE_MS) || 30000,
    poolIdleMs: Number(env.MYSQL_POOL_IDLE_MS) || 10000,
    connectTimeoutMs: Number(env.MYSQL_CONNECT_TIMEOUT_MS) || 10000,
    slowQueryMs: Number(env.MYSQL_SLOW_QUERY_MS) || 500,
    ssl: env.MYSQL_SSL === 'true'
  };
}

/**
 * 读取 Redis 结构化连接配置（禁止 URL 拼接，天然支持空密码、特殊字符密码与 ACL 用户名）
 *
 * @param {Record<string, string | undefined>} [env=process.env] 环境变量对象
 * @returns {object} Redis 连接配置
 */
function getRedisConfig(env = process.env) {
  return {
    host: env.REDIS_HOST,
    port: Number(env.REDIS_PORT) || 6379,
    username: env.REDIS_USERNAME || '',
    password: env.REDIS_PASSWORD || '',
    database: Number(env.REDIS_DB) || 0,
    tls: env.REDIS_TLS === 'true',
    name: env.REDIS_NAME || 'yolo-blog',
    enablePubSub: env.ENABLE_COMMENT_MODULE !== 'false'
  };
}

module.exports = {
  envSchema,
  validateEnv,
  getDbConfig,
  getRedisConfig
};
