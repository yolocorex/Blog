/*
 * @Description: 企业级结构化业务异常类（内置 12 个正交错误码语义工厂方法，由顶层 errorCatchMiddleware + errHandler 统一响应）
 */
const { ErrorCode, ErrorMeta } = require('../constant/err.type.js');

class AppError extends Error {
  /**
   * 构造结构化业务异常
   *
   * @param {string} code 正交业务错误码（ErrorCode 枚举值）
   * @param {string} [message] 面向调用方的清晰业务提示文案（缺省取 ErrorMeta 默认文案）
   * @param {unknown} [data=null] 可选附加错误数据
   */
  constructor(code, message, data = null) {
    const normalizedCode = String(code);
    const defaultMeta = ErrorMeta[normalizedCode];
    const resolvedMessage = message || defaultMeta?.message || '请求失败';
    super(resolvedMessage);
    this.name = 'AppError';
    this.code = normalizedCode;
    this.status = defaultMeta?.status;
    this.data = data;
    this.isAppError = true;
    Error.captureStackTrace?.(this, this.constructor);
  }

  /**
   * 从错误定义对象快速构造 AppError 实例
   *
   * @param {{ code: string, message?: string, data?: unknown }} errorDef 错误定义
   * @param {string} [overrideMessage] 可选覆盖文案
   * @returns {AppError}
   */
  static from(errorDef, overrideMessage) {
    return new AppError(errorDef.code, overrideMessage || errorDef.message, errorDef.data ?? null);
  }

  /** 40000 参数/ID/上传文件不合法 */
  static badRequest(message, data = null) {
    return new AppError(ErrorCode.BAD_REQUEST, message, data);
  }

  /** 40100 未登录或 Token 无效/过期 */
  static unauthorized(message) {
    return new AppError(ErrorCode.UNAUTHORIZED, message);
  }

  /** 40101 账号在其他设备登录触发单点互踢 */
  static authKicked(message) {
    return new AppError(ErrorCode.AUTH_KICKED, message);
  }

  /** 40102 检测到 RefreshToken 重放攻击并吊销整条会话族 */
  static authReplay(message) {
    return new AppError(ErrorCode.AUTH_REPLAY_DETECTED, message);
  }

  /** 40103 账号已删除或停用 */
  static accountDisabled(message) {
    return new AppError(ErrorCode.AUTH_ACCOUNT_DISABLED, message);
  }

  /** 40300 角色权限不足、非资源归属人越权或被禁言 */
  static forbidden(message) {
    return new AppError(ErrorCode.FORBIDDEN, message);
  }

  /** 40400 目标资源不存在 */
  static notFound(message) {
    return new AppError(ErrorCode.NOT_FOUND, message);
  }

  /** 40900 唯一性冲突或状态冲突（重名/已被引用/不能删自己） */
  static conflict(message) {
    return new AppError(ErrorCode.CONFLICT, message);
  }

  /** 42200 请求格式正确但业务规则校验未通过（账号密码错误/验证码错误等） */
  static business(message, data = null) {
    return new AppError(ErrorCode.BUSINESS_ERROR, message, data);
  }

  /** 42900 触发接口限流或验证码频控 */
  static tooManyRequests(message) {
    return new AppError(ErrorCode.TOO_MANY_REQUESTS, message);
  }

  /** 50000 显式内部异常 */
  static internal(message) {
    return new AppError(ErrorCode.INTERNAL_ERROR, message);
  }

  /** 50200 外部上游依赖服务异常（图床/邮件服务等） */
  static upstream(message) {
    return new AppError(ErrorCode.UPSTREAM_ERROR, message);
  }
}

module.exports = {
  AppError,
  ErrorCode
};
