/*
 * @Description: 全链路 Request-Id 与访问耗时日志中间件
 */
const { randomUUID } = require('crypto');
const logger = require('../common/logger.js');

/**
 * 为每次 HTTP 请求分配或透传 X-Request-Id，并输出结构化访问摘要日志
 *
 * @param {import('koa').Context} ctx Koa 上下文
 * @param {import('koa').Next} next 下一个中间件
 * @returns {Promise<void>}
 */
const requestIdMiddleware = async (ctx, next) => {
  const incomingId = ctx.get('X-Request-Id');
  const requestId =
    incomingId && /^[a-zA-Z0-9_-]{8,64}$/.test(incomingId) ? incomingId : randomUUID();

  ctx.state.requestId = requestId;
  ctx.set('X-Request-Id', requestId);

  const start = Date.now();
  try {
    await next();
  } finally {
    const durationMs = Date.now() - start;
    // 健康检查端点降级为 debug 日志，避免探针刷屏
    const isHealthProbe = ctx.path === '/health' || ctx.path === '/ready';
    const logPayload = {
      requestId,
      method: ctx.method,
      path: ctx.path,
      status: ctx.status,
      durationMs,
      ip: ctx.ip
    };
    if (isHealthProbe) {
      logger.debug(logPayload, 'health_probe');
    } else if (ctx.status >= 500) {
      logger.error(logPayload, 'http_request_error');
    } else {
      logger.info(logPayload, 'http_request');
    }
  }
};

module.exports = {
  requestIdMiddleware
};
