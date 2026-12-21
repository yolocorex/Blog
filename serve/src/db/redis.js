/*
 * @Description: Redis v5 客户端管理（结构化配置免 URL 拼接、按需 Pub/Sub、有上限退避重连、全生命周期日志、带超时健康探测与优雅关闭）
 */
const { createClient } = require('redis');

const { getRedisConfig } = require('../config/index.js');
const logger = require('../common/logger.js');
const { withTimeout } = require('../common/withTimeout.js');

const cfg = getRedisConfig();

/**
 * 结构化 Redis 连接选项（避免模板字符串拼接 URL：空密码不发空 AUTH，特殊字符密码无需转义）
 */
const redisOptions = {
  socket: {
    host: cfg.host,
    port: cfg.port,
    ...(cfg.tls ? { tls: true } : {}),
    connectTimeout: 10000,
    keepAlive: 5000,
    /**
     * 有上限指数退避重连策略（上限 5s，永不永久放弃，保障 Redis 瞬断后自动恢复）
     *
     * @param {number} retries 已重试次数
     * @returns {number} 下次重连间隔毫秒数
     */
    reconnectStrategy: (retries) => Math.min(retries * 200, 5000)
  },
  ...(cfg.username ? { username: cfg.username } : {}),
  ...(cfg.password ? { password: cfg.password } : {}),
  database: cfg.database,
  name: cfg.name
};

/**
 * 为客户端绑定全生命周期结构化日志
 *
 * @param {import('redis').RedisClientType} client Redis 客户端
 * @param {string} role 客户端角色标识
 */
function bindLifecycleLogs(client, role) {
  client.on('connect', () => logger.info({ role }, 'redis_connecting'));
  client.on('ready', () => logger.info({ role }, 'redis_ready'));
  client.on('reconnecting', () => logger.warn({ role }, 'redis_reconnecting'));
  client.on('end', () => logger.warn({ role }, 'redis_connection_closed'));
  client.on('error', (err) => logger.error({ role, err: err?.message }, 'redis_client_error'));
}

const redisClient = createClient(redisOptions);
bindLifecycleLogs(redisClient, 'main');

let pubClient = null;
let subClient = null;

/**
 * 启动期建立 Redis 主连接；仅在评论/通知模块启用时才额外建立 Pub/Sub 连接，常态仅 1 条长连接
 *
 * @returns {Promise<{ pubClient: import('redis').RedisClientType | null, subClient: import('redis').RedisClientType | null }>}
 */
async function connectRedis() {
  await redisClient.connect();

  if (cfg.enablePubSub) {
    pubClient = createClient(redisOptions);
    subClient = pubClient.duplicate();
    bindLifecycleLogs(pubClient, 'pub');
    bindLifecycleLogs(subClient, 'sub');
    await pubClient.connect();
    await subClient.connect();
  }

  return { pubClient, subClient };
}

/**
 * Redis 健康探测（PING + 硬超时 + 延迟统计）
 *
 * @param {number} [timeoutMs=2500] 超时毫秒数
 * @returns {Promise<{ status: 'UP' | 'DOWN', latencyMs: number }>}
 */
async function checkRedisHealth(timeoutMs = 2500) {
  const startedAt = Date.now();
  try {
    const pong = await withTimeout(redisClient.ping(), timeoutMs);
    return { status: pong === 'PONG' ? 'UP' : 'DOWN', latencyMs: Date.now() - startedAt };
  } catch {
    return { status: 'DOWN', latencyMs: Date.now() - startedAt };
  }
}

/**
 * 优雅关闭所有 Redis 客户端连接（用于 SIGINT / SIGTERM 停机）
 *
 * @returns {Promise<void>}
 */
async function closeRedis() {
  const clients = [subClient, pubClient, redisClient].filter((c) => c && c.isOpen);
  await Promise.allSettled(clients.map((client) => client.quit()));
}

module.exports = {
  connectRedis,
  closeRedis,
  checkRedisHealth,
  redisClient,
  redisOptions
};
