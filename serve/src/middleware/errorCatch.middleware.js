/*
 * @Description: 顶层未捕获异常兜底中间件（拦截未处理的 throw，避免返回 Koa 默认纯文本 500）
 */

/**
 * 捕获下游中间件或控制器中未处理的同步/异步异常并统一转交全局 errHandler
 *
 * @param {import('koa').Context} ctx Koa 上下文
 * @param {import('koa').Next} next 下一个中间件
 * @returns {Promise<void>}
 */
const errorCatchMiddleware = async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    ctx.app.emit('error', err, ctx);
  }
};

module.exports = {
  errorCatchMiddleware
};
