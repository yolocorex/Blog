/*
 * @Description: 企业级 HTTP 安全响应头中间件（类似 Helmet 基线防护）
 */

/**
 * 为所有响应附加安全防御头，缓解 MIME 嗅探、点击劫持与跨站信息泄露
 *
 * @param {import('koa').Context} ctx Koa 上下文
 * @param {import('koa').Next} next 下一个中间件
 * @returns {Promise<void>}
 */
const securityHeadersMiddleware = async (ctx, next) => {
  ctx.set('X-Content-Type-Options', 'nosniff');
  ctx.set('X-Frame-Options', 'DENY');
  ctx.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  ctx.set('X-XSS-Protection', '0');
  ctx.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  if (process.env.NODE_ENV === 'production') {
    ctx.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  await next();
};

module.exports = {
  securityHeadersMiddleware
};
