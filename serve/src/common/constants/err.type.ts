/**
 * @fileoverview 企业级 12 个正交错误码字典（ADR-004）
 * @description
 *   收敛所有业务与基础设施异常为 12 个稳定、正交的 5 位语义码，
 *   具体业务提示由 `AppError.<factory>('明确中文提示')` 动态传入，由 `AllExceptionsFilter` 严格映射 HTTP 状态码。
 */

/** 全局唯一正交业务错误码常量（禁止新增碎片化模块专属 CRUD 错误码） */
export const ErrorCode = {
  /** 400 请求参数不合法、雪花 ID 格式非法、上传文件类型或体积超限 */
  BAD_REQUEST: '40000',
  /** 401 未登录、AccessToken 缺失或已过期失效 */
  UNAUTHORIZED: '40100',
  /** 401 账号在其他设备登录触发单点互踢 */
  AUTH_KICKED: '40101',
  /** 401 检测到已消费 RefreshToken 重放攻击，自动吊销整条会话族 */
  AUTH_REPLAY_DETECTED: '40102',
  /** 401 账号已被软删除、停用或被安全锁定 */
  AUTH_ACCOUNT_DISABLED: '40103',
  /** 403 RBAC 角色/权限码不足、非资源归属人越权（IDOR）或处于禁言期 */
  FORBIDDEN: '40300',
  /** 404 目标业务资源不存在 */
  NOT_FOUND: '40400',
  /** 409 唯一约束冲突或资源状态冲突（重名、已被引用、禁止删除自身等） */
  CONFLICT: '40900',
  /** 422 请求语法合法但业务规则校验未通过（密码错误、验证码错误、自发私信等） */
  BUSINESS_ERROR: '42200',
  /** 429 触发接口速率限制或邮件验证码频控 */
  TOO_MANY_REQUESTS: '42900',
  /** 500 服务器内部未捕获异常（对外屏蔽底层 SQL 与堆栈） */
  INTERNAL_ERROR: '50000',
  /** 502 上游第三方依赖服务不可用（GitHub 图床、SMTP 邮件网关等） */
  UPSTREAM_ERROR: '50200'
} as const;

/** 12 个正交错误码的字面量联合类型 */
export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

/** 各正交错误码关联的标准 HTTP 状态码与默认提示文案 */
export const ErrorMeta: Readonly<
  Record<ErrorCodeValue, { readonly status: number; readonly message: string }>
> = Object.freeze({
  [ErrorCode.BAD_REQUEST]: { status: 400, message: '请求参数不合法' },
  [ErrorCode.UNAUTHORIZED]: { status: 401, message: '登录状态已失效，请重新登录' },
  [ErrorCode.AUTH_KICKED]: { status: 401, message: '账号已在其他设备登录，请重新登录' },
  [ErrorCode.AUTH_REPLAY_DETECTED]: {
    status: 401,
    message: '检测到登录凭据异常，已强制下线，请重新登录'
  },
  [ErrorCode.AUTH_ACCOUNT_DISABLED]: { status: 401, message: '账号已被删除，无法继续使用' },
  [ErrorCode.FORBIDDEN]: { status: 403, message: '没有操作权限' },
  [ErrorCode.NOT_FOUND]: { status: 404, message: '请求的资源不存在' },
  [ErrorCode.CONFLICT]: { status: 409, message: '资源已存在或状态冲突' },
  [ErrorCode.BUSINESS_ERROR]: { status: 422, message: '业务校验未通过' },
  [ErrorCode.TOO_MANY_REQUESTS]: { status: 429, message: '请求过于频繁，请稍后再试' },
  [ErrorCode.INTERNAL_ERROR]: { status: 500, message: '服务器内部错误' },
  [ErrorCode.UPSTREAM_ERROR]: { status: 502, message: '外部服务暂不可用，请稍后重试' }
});
