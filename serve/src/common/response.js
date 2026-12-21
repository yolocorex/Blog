/*
 * @Description: 统一成功响应封装中间件（挂载 ctx.ok 并自动注入 requestId 与时间戳）
 */

/**
 * 为 Koa Context 挂载标准成功响应方法 ctx.ok(data, message, statusCode)
 *
 * @param {import('koa').Context} ctx Koa 上下文
 * @param {import('koa').Next} next 下一个中间件
 * @returns {Promise<void>}
 */
const responseMiddleware = async (ctx, next) => {
  /**
   * 输出企业级统一成功响应信封
   *
   * @param {unknown} [data=null] 业务数据载荷
   * @param {string} [message='操作成功'] 提示文案
   * @param {number} [httpStatus=200] HTTP 状态码
   */
  ctx.ok = (data = null, message = '操作成功', httpStatus = 200) => {
    ctx.status = httpStatus;
    ctx.body = {
      code: '200',
      data,
      message,
      requestId: ctx.state.requestId || '',
      timestamp: Date.now()
    };
  };

  await next();
};

module.exports = {
  responseMiddleware
};
