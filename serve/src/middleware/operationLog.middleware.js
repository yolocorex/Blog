/*
 * @Description: 声明式 AOP 操作审计日志中间件（自动捕获成功与异常、深度脱敏敏感字段、大正文截断、异步 Fail-Open 落库）
 */
const logger = require('../common/logger');
const { ErrorCode } = require('../constant/err.type');
const { recordOperationLog } = require('../service/operationLog.service');

/** 匹配需脱敏的敏感字段键名（不区分大小写） */
const SENSITIVE_KEY_PATTERN = /pass(word|wd)?|secret|token|cookie|authorization|emailcode|^code$/i;

/** 单个字符串字段最大保留字符数（防止 Markdown 正文或长文本撑爆日志表） */
const MAX_STRING_LENGTH = 200;

/** 递归脱敏最大深度 */
const MAX_DEPTH = 4;

/** 单个数组字段最大保留元素数 */
const MAX_ARRAY_ITEMS = 20;

/** 序列化后请求参数快照最大字节数（4KB） */
const MAX_PARAMS_BYTES = 4096;

/**
 * 递归脱敏并截断入参快照，避免泄露密码/验证码/Token 或存入超长 Markdown 正文
 *
 * @param {unknown} value 原始入参值
 * @param {number} [depth=0] 当前递归层级
 * @returns {unknown} 脱敏后的安全值
 */
function sanitizeValue(value, depth = 0) {
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    if (value.length > MAX_STRING_LENGTH) {
      return `${value.slice(0, MAX_STRING_LENGTH)}...(truncated:${value.length})`;
    }
    return value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (depth >= MAX_DEPTH) {
    return '[MaxDepth]';
  }

  if (Array.isArray(value)) {
    const sliced = value.slice(0, MAX_ARRAY_ITEMS).map((item) => sanitizeValue(item, depth + 1));
    if (value.length > MAX_ARRAY_ITEMS) {
      sliced.push(`...(+${value.length - MAX_ARRAY_ITEMS} more)`);
    }
    return sliced;
  }

  if (typeof value === 'object') {
    const result = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        result[key] = '***';
      } else {
        result[key] = sanitizeValue(val, depth + 1);
      }
    }
    return result;
  }

  return String(value);
}

/**
 * 组装并限制体积的脱敏入参快照（包含 params / query / body 及上传文件名摘要）
 *
 * @param {import('koa').Context} ctx Koa 上下文
 * @returns {object|null} 安全入参快照
 */
function sanitizeAuditPayload(ctx) {
  const snapshot = {};

  if (ctx.params && Object.keys(ctx.params).length > 0) {
    snapshot.params = sanitizeValue(ctx.params);
  }
  if (ctx.query && Object.keys(ctx.query).length > 0) {
    snapshot.query = sanitizeValue(ctx.query);
  }
  if (ctx.request?.body && Object.keys(ctx.request.body).length > 0) {
    snapshot.body = sanitizeValue(ctx.request.body);
  }
  if (ctx.request?.files && Object.keys(ctx.request.files).length > 0) {
    const fileSummary = {};
    for (const [field, fileOrList] of Object.entries(ctx.request.files)) {
      const list = Array.isArray(fileOrList) ? fileOrList : [fileOrList];
      fileSummary[field] = list.map((f) => ({
        name: f?.originalFilename || '',
        size: f?.size || 0,
        mimetype: f?.mimetype || ''
      }));
    }
    snapshot.files = fileSummary;
  }

  if (Object.keys(snapshot).length === 0) return null;

  try {
    const serialized = JSON.stringify(snapshot);
    if (Buffer.byteLength(serialized, 'utf8') > MAX_PARAMS_BYTES) {
      return {
        truncated: true,
        preview: serialized.slice(0, 1024)
      };
    }
    return snapshot;
  } catch {
    return null;
  }
}

/**
 * 默认解析目标资源 ID（优先路径 :id，其次响应 data.id，其次请求体 ids 批量摘要）
 */
function defaultResolveTargetId(ctx) {
  if (ctx.params?.id) return String(ctx.params.id);
  if (ctx.body?.data?.id) return String(ctx.body.data.id);

  const ids = ctx.request?.body?.ids || ctx.query?.ids;
  if (Array.isArray(ids) && ids.length > 0) {
    const preview = ids.slice(0, 5).map(String).join(',');
    return ids.length > 5 ? `${preview},...(${ids.length})` : preview;
  }

  return null;
}

/**
 * 提取操作人快照（优先 ctx.state.user / 控制器写入的 auditOperator / 匿名入参账号）
 */
function resolveOperator(ctx) {
  const user = ctx.state?.user || ctx.state?.auditOperator || null;
  if (user) {
    return {
      operatorId: user.userId ? String(user.userId) : null,
      operatorName: String(user.username || user.email || 'unknown').slice(0, 64),
      operatorRole: typeof user.role === 'number' ? user.role : null
    };
  }

  const body = ctx.request?.body || {};
  const fallbackName = body.username || body.email || 'anonymous';
  return {
    operatorId: null,
    operatorName: String(fallbackName).slice(0, 64),
    operatorRole: 4
  };
}

/**
 * 声明式操作审计日志中间件工厂（异步非阻塞落库 + Fail-Open，绝不影响主接口响应）
 *
 * @param {object} options 审计元数据
 * @param {string} options.module 业务模块名
 * @param {string} options.action 动作标识
 * @param {string} options.description 人类可读操作描述
 * @param {string} [options.targetType] 目标资源类型
 * @param {(ctx: import('koa').Context) => string|null} [options.resolveTargetId] 自定义目标 ID 提取器
 * @param {(entry: object) => Promise<unknown>} [options.writer] 可选自定义写入器（便于单元测试注入）
 * @returns {import('koa').Middleware}
 */
function auditLog({
  module,
  action,
  description,
  targetType = null,
  resolveTargetId = defaultResolveTargetId,
  writer = recordOperationLog
}) {
  return async (ctx, next) => {
    const startAt = Date.now();
    let caughtErr = null;

    try {
      await next();
    } catch (err) {
      caughtErr = err;
      throw err;
    } finally {
      const durationMs = Math.max(0, Date.now() - startAt);
      const { operatorId, operatorName, operatorRole } = resolveOperator(ctx);
      const isSuccess = !caughtErr && (!ctx.status || ctx.status < 400);

      let errorCode = null;
      let errorMessage = null;
      if (caughtErr) {
        errorCode = caughtErr.isAppError ? String(caughtErr.code) : ErrorCode.INTERNAL_ERROR;
        errorMessage = caughtErr.isAppError
          ? String(caughtErr.message || '').slice(0, 255)
          : '服务器内部错误';
      } else if (!isSuccess && ctx.body && typeof ctx.body === 'object') {
        errorCode = ctx.body.code ? String(ctx.body.code) : String(ctx.status);
        errorMessage = String(ctx.body.message || '').slice(0, 255);
      }

      const rawTargetId = resolveTargetId ? resolveTargetId(ctx) : null;
      const entry = {
        requestId: String(ctx.state?.requestId || '').slice(0, 64),
        operatorId,
        operatorName,
        operatorRole,
        module: String(module).slice(0, 32),
        action: String(action).slice(0, 64),
        description: String(description || '').slice(0, 255),
        targetType: targetType ? String(targetType).slice(0, 32) : null,
        targetId: rawTargetId ? String(rawTargetId).slice(0, 128) : null,
        httpMethod: String(ctx.method || '').slice(0, 10),
        requestPath: String(ctx.path || '').slice(0, 255),
        requestParams: sanitizeAuditPayload(ctx),
        status: isSuccess ? 1 : 0,
        errorCode,
        errorMessage,
        ip: String(ctx.request?.ip || ctx.ip || '').slice(0, 64),
        userAgent: String(ctx.request?.headers?.['user-agent'] || '').slice(0, 500),
        durationMs
      };

      // 异步非阻塞落库，失败时仅记 warn 日志（Fail-Open），严禁拖垮主业务请求
      setImmediate(() => {
        Promise.resolve(writer(entry)).catch((writeErr) => {
          logger.warn(
            {
              err: writeErr?.message,
              requestId: entry.requestId,
              module: entry.module,
              action: entry.action
            },
            'operation_log_persist_failed'
          );
        });
      });
    }
  };
}

module.exports = {
  auditLog,
  sanitizeAuditPayload
};
