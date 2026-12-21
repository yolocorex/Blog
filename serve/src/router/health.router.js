/*
 * @Description: 运维健康检查路由（/health 存活探针 & /ready MySQL+Redis 并行带超时就绪探针）
 */
const Router = require('koa-router');

const { checkMysqlHealth } = require('../db/sequelize.js');
const { checkRedisHealth } = require('../db/redis.js');

const router = new Router();

/**
 * 存活探针（Liveness）：仅校验 Node 进程事件循环存活，不依赖外部存储
 */
router.get('/health', (ctx) => {
  ctx.ok(
    {
      status: 'UP',
      uptimeSeconds: Math.floor(process.uptime())
    },
    'service is alive'
  );
});

/**
 * 就绪探针（Readiness）：并行探测 MySQL 与 Redis（硬超时保护），返回各依赖状态与延迟，任一异常返回 HTTP 503
 */
router.get('/ready', async (ctx) => {
  const timeoutMs = Number(process.env.READY_CHECK_TIMEOUT_MS) || 2500;
  const [mysql, redis] = await Promise.all([
    checkMysqlHealth(timeoutMs),
    checkRedisHealth(timeoutMs)
  ]);

  const checks = { mysql, redis };
  const allUp = mysql.status === 'UP' && redis.status === 'UP';

  if (allUp) {
    ctx.ok({ status: 'READY', checks }, 'service is ready');
  } else {
    ctx.status = 503;
    ctx.body = {
      code: '50300',
      data: { status: 'NOT_READY', checks },
      message: '依赖服务未就绪',
      requestId: ctx.state.requestId || '',
      timestamp: Date.now()
    };
  }
});

module.exports = router;
