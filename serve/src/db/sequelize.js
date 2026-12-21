/*
 * @Description: Sequelize MySQL 连接实例（utf8mb4、显式超时与连接池、可选 TLS、瞬断重试、64-bit BIGINT 字符串无损传输、慢查询日志与带硬超时的健康探测）
 */
const { Sequelize } = require('sequelize');

const { getDbConfig } = require('../config/index.js');
const logger = require('../common/logger.js');
const { withTimeout } = require('../common/withTimeout.js');

const cfg = getDbConfig();

const sequelize = new Sequelize(cfg.database, cfg.user, cfg.password, {
  host: cfg.host,
  port: cfg.port,
  dialect: 'mysql',
  timezone: '+08:00',
  dialectOptions: {
    charset: 'utf8mb4',
    connectTimeout: cfg.connectTimeoutMs,
    dateStrings: true,
    typeCast: true,
    // 关键配置：防止 mysql2 将 64-bit BIGINT UNSIGNED 雪花 ID 转为 JS Number 导致 53 位以上精度丢失
    supportBigNumbers: true,
    bigNumberStrings: true,
    ...(cfg.ssl ? { ssl: { rejectUnauthorized: true } } : {})
  },
  pool: {
    max: cfg.poolMax,
    min: cfg.poolMin,
    acquire: cfg.poolAcquireMs,
    idle: cfg.poolIdleMs,
    evict: 1000
  },
  // 仅对网络瞬断与死锁类错误做有限次重试，业务错误不重试
  retry: {
    max: 3,
    match: [
      /ETIMEDOUT/,
      /ECONNRESET/,
      /ECONNREFUSED/,
      /PROTOCOL_CONNECTION_LOST/,
      /ER_LOCK_DEADLOCK/
    ]
  },
  define: {
    underscored: true,
    timestamps: true,
    paranoid: true
  },
  benchmark: true,
  logging: (sql, timingMs) => {
    if (typeof timingMs === 'number' && timingMs >= cfg.slowQueryMs) {
      logger.warn({ timingMs, sql }, 'mysql_slow_query');
      return;
    }
    if (process.env.NODE_ENV === 'development') {
      logger.debug({ timingMs, sql }, 'mysql_query');
    }
  }
});

/**
 * MySQL 健康探测（SELECT 1 + 硬超时 + 延迟统计）
 *
 * @param {number} [timeoutMs=2500] 超时毫秒数
 * @returns {Promise<{ status: 'UP' | 'DOWN', latencyMs: number }>}
 */
async function checkMysqlHealth(timeoutMs = 2500) {
  const startedAt = Date.now();
  try {
    await withTimeout(sequelize.query('SELECT 1'), timeoutMs);
    return { status: 'UP', latencyMs: Date.now() - startedAt };
  } catch {
    return { status: 'DOWN', latencyMs: Date.now() - startedAt };
  }
}

module.exports = sequelize;
module.exports.checkMysqlHealth = checkMysqlHealth;
