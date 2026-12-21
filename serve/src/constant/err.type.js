/*
 * @Description: 企业级精简正交错误码字典（12 个稳定语义码，具体业务提示由 AppError.xxx('明确文案') 动态传入）
 */

/**
 * 全局唯一错误码枚举（HTTP 状态码由 errHandler 按前 3 位自动严格映射）
 */
const ErrorCode = Object.freeze({
  /** 400 请求参数不合法、ID 格式错误、上传文件类型/大小非法 */
  BAD_REQUEST: '40000',
  /** 401 未登录、Token 缺失或过期失效 */
  UNAUTHORIZED: '40100',
  /** 401 账号在其他设备登录触发单点互踢 */
  AUTH_KICKED: '40101',
  /** 401 检测到 RefreshToken 重放攻击并吊销全会话 */
  AUTH_REPLAY_DETECTED: '40102',
  /** 401 账号已被删除或停用 */
  AUTH_ACCOUNT_DISABLED: '40103',
  /** 403 角色权限不足、非资源归属人越权、禁言等禁止操作 */
  FORBIDDEN: '40300',
  /** 404 请求的资源不存在 */
  NOT_FOUND: '40400',
  /** 409 资源唯一性冲突或状态冲突（重名/已被使用/不能删除自己等） */
  CONFLICT: '40900',
  /** 422 请求格式正确但业务规则校验未通过（密码错误/验证码错误/邮箱未注册等） */
  BUSINESS_ERROR: '42200',
  /** 429 接口限流或发送频率超限 */
  TOO_MANY_REQUESTS: '42900',
  /** 500 服务器内部未捕获异常 */
  INTERNAL_ERROR: '50000',
  /** 502 外部上游依赖服务异常（GitHub 图床、SMTP 邮件等） */
  UPSTREAM_ERROR: '50200'
});

/**
 * 各正交错误码对应的默认 HTTP 状态与兜底文案
 */
const ErrorMeta = Object.freeze({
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

module.exports = {
  ErrorCode,
  ErrorMeta
};
