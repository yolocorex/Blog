/**
 * @fileoverview 企业级结构化业务异常类（AppError）
 * @description
 *   所有业务层与安全守卫的主动拦截均通过 `AppError` 12 个静态语义工厂抛出，
 *   禁止在 Controller 中使用泛化 `catch` 吞掉未知异常，确保系统级故障能被全局过滤器精准记录堆栈。
 */
import { ErrorCode, ErrorMeta, type ErrorCodeValue } from '../constants/err.type';

export class AppError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly data: unknown;
  public readonly isAppError = true as const;

  /**
   * 构造结构化业务异常实例
   *
   * @param code 12 个正交错误码之一（或特殊探针状态码如 50300）
   * @param message 面向调用方的清晰中文提示（缺省回退至 ErrorMeta 默认文案）
   * @param data 可选附加结构化错误上下文（如防暴破剩余秒数）
   */
  constructor(code: ErrorCodeValue | string, message?: string, data: unknown = null) {
    const normalizedCode = String(code);
    const defaultMeta = (ErrorMeta as Record<string, { status: number; message: string }>)[
      normalizedCode
    ];
    const resolvedMessage = message || defaultMeta?.message || '请求失败';
    super(resolvedMessage);

    const inferredPrefixStatus = /^(400|401|403|404|409|422|429|500|502|503)\d{2}$/.test(
      normalizedCode
    )
      ? Number(normalizedCode.slice(0, 3))
      : undefined;
    this.name = 'AppError';
    this.code = normalizedCode;
    this.status = defaultMeta?.status ?? inferredPrefixStatus ?? 400;
    this.data = data;
    Error.captureStackTrace?.(this, this.constructor);
  }

  /**
   * 从错误定义对象快速构造 AppError 实例
   */
  static from(
    errorDef: { code: ErrorCodeValue | string; message?: string; data?: unknown },
    overrideMessage?: string
  ): AppError {
    return new AppError(errorDef.code, overrideMessage || errorDef.message, errorDef.data ?? null);
  }

  /** 40000 请求参数、雪花 ID 或上传文件不合法 */
  static badRequest(message?: string, data: unknown = null): AppError {
    return new AppError(ErrorCode.BAD_REQUEST, message, data);
  }

  /** 40100 未登录或 AccessToken/RefreshToken 无效过期 */
  static unauthorized(message?: string): AppError {
    return new AppError(ErrorCode.UNAUTHORIZED, message);
  }

  /** 40101 账号在其他设备登录触发单点互踢 */
  static authKicked(message?: string): AppError {
    return new AppError(ErrorCode.AUTH_KICKED, message);
  }

  /** 40102 检测到 RefreshToken 重放攻击并吊销整条会话族 */
  static authReplay(message?: string): AppError {
    return new AppError(ErrorCode.AUTH_REPLAY_DETECTED, message);
  }

  /** 40103 账号已软删除、停用或被安全锁定 */
  static accountDisabled(message?: string): AppError {
    return new AppError(ErrorCode.AUTH_ACCOUNT_DISABLED, message);
  }

  /** 40300 角色权限不足、非资源归属人越权（IDOR）或处于禁言状态 */
  static forbidden(message?: string): AppError {
    return new AppError(ErrorCode.FORBIDDEN, message);
  }

  /** 40400 目标资源不存在 */
  static notFound(message?: string): AppError {
    return new AppError(ErrorCode.NOT_FOUND, message);
  }

  /** 40900 唯一性冲突或业务状态冲突（重名/已被引用/不可删除自身等） */
  static conflict(message?: string): AppError {
    return new AppError(ErrorCode.CONFLICT, message);
  }

  /** 42200 请求语法合法但违反业务规则（账号密码错误/验证码不匹配/自发私信等） */
  static business(message?: string, data: unknown = null): AppError {
    return new AppError(ErrorCode.BUSINESS_ERROR, message, data);
  }

  /** 42900 触发接口速率限制或邮件发送频控 */
  static tooManyRequests(message?: string): AppError {
    return new AppError(ErrorCode.TOO_MANY_REQUESTS, message);
  }

  /** 50000 显式内部服务异常 */
  static internal(message?: string): AppError {
    return new AppError(ErrorCode.INTERNAL_ERROR, message);
  }

  /** 50200 上游第三方服务不可用（GitHub 图床、SMTP 邮件网关等） */
  static upstream(message?: string): AppError {
    return new AppError(ErrorCode.UPSTREAM_ERROR, message);
  }
}

/**
 * TypeScript 类型守卫：判定未知捕获对象是否为受控业务异常 AppError
 *
 * @param err 待检测的异常值
 * @returns 若为 AppError 返回 true 并自动收窄类型
 */
export function isAppError(err: unknown): err is AppError {
  return (
    err instanceof AppError ||
    (typeof err === 'object' &&
      err !== null &&
      'isAppError' in err &&
      (err as { isAppError?: unknown }).isAppError === true &&
      typeof (err as { code?: unknown }).code === 'string')
  );
}

export { ErrorCode };
