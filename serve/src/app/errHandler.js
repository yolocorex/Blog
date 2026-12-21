/*
 * @Description: 全局 Koa 错误响应处理器（严格映射 12 个正交错误码至标准 HTTP 状态，附带 requestId 并阻断原始堆栈泄露）
 */
const logger = require('../common/logger.js');
const { ErrorCode, ErrorMeta } = require('../constant/err.type.js');

const httpExceptionCode = {
  200: 200,
  201: 201,
  202: 202,
  204: 204,
  400: 400,
  401: 401,
  403: 403,
  404: 404,
  405: 405,
  408: 408,
  409: 409,
  413: 413,
  422: 422,
  429: 429,
  500: 500,
  502: 502,
  503: 503,
  504: 504,
  505: 505
};

/**
 * 根据结构化错误对象解析对应 HTTP 状态码
 *
 * @param {object} err 结构化业务错误对象
 * @returns {number} 标准 HTTP 状态码
 */
function resolveHttpStatus(err) {
  if (typeof err.status === 'number' && httpExceptionCode[err.status]) {
    return err.status;
  }

  const code = String(err.code || '');
  if (ErrorMeta[code]?.status) return ErrorMeta[code].status;
  if (httpExceptionCode[code]) return httpExceptionCode[code];
  if (/^(400|401|403|404|409|422|429|500|502|503)\d{2}$/.test(code)) {
    const prefix = Number(code.slice(0, 3));
    return httpExceptionCode[prefix] || 200;
  }
  return 200;
}

/**
 * 统一处理 ctx.app.emit('error', err, ctx) 事件，避免原始 Error 实例暴露底层堆栈
 *
 * @param {object|Error} err AppError 业务异常或运行时未捕获异常
 * @param {import('koa').Context} ctx Koa 请求上下文
 */
module.exports = (err, ctx) => {
  const requestId = ctx.state?.requestId || '';

  const isStructuredBizError =
    err &&
    typeof err === 'object' &&
    typeof err.code === 'string' &&
    (err.isAppError === true || !(err instanceof Error));

  if (!isStructuredBizError) {
    logger.error(
      {
        requestId,
        path: ctx.path,
        method: ctx.method,
        err: err instanceof Error ? { message: err.message, stack: err.stack } : err
      },
      'unhandled_request_error'
    );
    ctx.status = 500;
    ctx.body = {
      code: ErrorCode.INTERNAL_ERROR,
      message: ErrorMeta[ErrorCode.INTERNAL_ERROR].message,
      data: null,
      requestId,
      timestamp: Date.now()
    };
    return;
  }

  const status = resolveHttpStatus(err);
  if (status >= 500) {
    logger.error(
      { requestId, path: ctx.path, method: ctx.method, code: err.code, message: err.message },
      'biz_5xx'
    );
  } else {
    logger.warn(
      { requestId, path: ctx.path, method: ctx.method, code: err.code, message: err.message },
      'biz_error'
    );
  }

  ctx.status = status;
  ctx.body = {
    code: err.code,
    message: err.message || '请求失败',
    data: err.data ?? null,
    requestId,
    timestamp: Date.now()
  };
};
