/*
 * @Description: 后端服务启动入口（fail-fast 依赖探活、生产禁 sync、SIGINT/SIGTERM 优雅停机与进程异常兜底）
 */
const http = require('http');

const { validateEnv } = require('./config/index.js');
const logger = require('./common/logger.js');
const app = require('./app/app.js');
const { setupWebSocket, closeWebSocket } = require('./app/socket.js');
const db = require('./model/index.js');
const { connectRedis, closeRedis } = require('./db/redis.js');

const server = http.createServer(app.callback());
let isShuttingDown = false;

/**
 * 按严格依赖顺序优雅停机：拒收新连接 -> 关闭 WS 与定时器 -> 关闭 MySQL 连接池 -> 退出 Redis 客户端
 *
 * @param {string} signal 触发停机的信号或事件名
 * @param {number} [exitCode=0] 进程退出码
 */
async function gracefulShutdown(signal, exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.warn({ signal }, '收到停机信号，开始优雅关闭服务...');

  // 10 秒强制退出兜底，避免僵尸连接阻塞容器/进程回收
  const forceExitTimer = setTimeout(() => {
    logger.error('优雅停机超时（10s），强制退出进程');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  try {
    await new Promise((resolve) => {
      if (!server.listening) return resolve();
      server.close(() => resolve());
    });
    logger.info('HTTP Server 已停止接收新连接');

    await closeWebSocket();
    logger.info('WebSocket 服务与心跳定时器已关闭');

    await db.sequelize.close();
    logger.info('MySQL 连接池已关闭');

    await closeRedis();
    logger.info('Redis 客户端连接已关闭');

    clearTimeout(forceExitTimer);
    process.exit(exitCode);
  } catch (err) {
    logger.error({ err: err?.message }, '优雅停机过程出现异常');
    process.exit(1);
  }
}

/**
 * 启动服务主流程（任一基础存储不可达时立即 fail-fast 退出，杜绝带病上线）
 *
 * @returns {Promise<void>}
 */
async function main() {
  // 0. 启动期强校验环境变量，缺少关键配置立即 fail-fast
  validateEnv();

  // 1. 连接 Redis（主连 + Pub/Sub）
  const { pubClient, subClient } = await connectRedis();
  if (pubClient) app.context.pubClient = pubClient;

  // 2. 强校验 MySQL 连通性；生产环境严禁自动 sync，开发环境仅在显式开启 DB_AUTO_SYNC=true 时同步
  await db.sequelize.authenticate();
  logger.info('MySQL 连接池认证成功');

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd && process.env.DB_AUTO_SYNC === 'true') {
    await db.sequelize.sync({ force: false });
    logger.info('开发环境 DB_AUTO_SYNC 表结构同步完成');
  }

  // 3. 仅在启用评论/通知模块时初始化 WebSocket 服务，避免无用连接开销
  if (process.env.ENABLE_COMMENT_MODULE === 'true' && subClient) {
    await setupWebSocket(server, subClient);
  }

  // 4. 启动 HTTP 监听
  const port = Number(process.env.PORT) || 8090;
  await new Promise((resolve) => {
    server.listen(port, () => {
      logger.info({ port }, `Server is running on http://localhost:${port}`);
      resolve();
    });
  });
}

process.on('SIGINT', () => gracefulShutdown('SIGINT', 0));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM', 0));
process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, '捕获未处理的 Promise Rejection');
});
process.on('uncaughtException', (err) => {
  logger.fatal({ err: { message: err.message, stack: err.stack } }, '捕获未处理的同步异常');
  gracefulShutdown('uncaughtException', 1);
});

main().catch((err) => {
  logger.fatal({ err: { message: err?.message, stack: err?.stack } }, '服务启动失败，立即退出');
  process.exit(1);
});
