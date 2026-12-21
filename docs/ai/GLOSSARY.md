# 领域术语与枚举词典（GLOSSARY）

> **用途**：统一前后端、数据库、接口文档与 AI 助手之间的命名语义，消除跨工具切换后的概念歧义。

## 1. 核心类型与通用概念

| 术语 | 类型 / 约束 | 说明 |
| --- | --- | --- |
| `EntityId` | `string`（数字字符串） | 64 位非自增 Snowflake ID（数据库 `BIGINT UNSIGNED`），全链路严禁转 `number` |
| `AccessToken` | JWT（短效，默认 15m） | 仅驻留前端内存 `web/src/api/http/tokenStore.ts`，经 `Authorization: Bearer` 传递 |
| `RefreshToken` | 不透明/轮换凭据 | 仅存 `HttpOnly; SameSite=Lax; Path=/` Cookie（`refresh_token`），配合 Redis 会话族单次轮换 |
| `requestId` | `string` | 全链路请求追踪 ID，透传响应头 `X-Request-Id`、响应信封与 `operation_logs.request_id` |
| `Single-Flight` | 并发合并策略 | 多个并发请求同时触发 `401` 时，仅发起一次 `POST /api/v1/auth/refresh` 并统一重放 |
| `Fail-Open` | 容错策略 | `auditLog` 审计写入失败仅记录 Pino 告警，绝不阻断或回滚正常业务响应 |
| `Phase 7 休眠模块` | 功能边界 | 评论、通知、WebSocket，默认由 `ENABLE_COMMENT_MODULE=false` 关闭隔离 |

## 2. 角色等级（RBAC）

> **规则**：数值越小权限越高；动态菜单按 `route.role >= user.role` 过滤下发。

| 值 | 中文名称 | 权限边界 |
| --- | --- | --- |
| `1` | 超级管理员 | 全站全部权限，独占「操作审计日志」「全局路由/系统级管理」与清理归档能力 |
| `2` | 普通管理员 | 后台有限管理：仅可管理**本人文章**与**非内置标签**，用户资料强制校验本人身份 |
| `3` | 普通用户 | 前台阅读、个人收藏、本人资料管理 |
| `4` | 游客（未登录） | 仅可访问公开前台只读接口与认证入口 |

## 3. 文章状态（`articles.status`）

| 值 | 含义 |
| --- | --- |
| `0` | 草稿（仅作者/有权限管理员可见） |
| `1` | 已发布（前台公开列表可见） |
| `2` | 已归档（下架留存） |

## 4. 操作审计日志枚举（`operation_logs`）

### 4.1 业务模块（`module`）

| 枚举值 | 中文标签 | 典型场景 |
| --- | --- | --- |
| `auth` | 认证安全 | 登录、登出、注册、重置密码、令牌异常 |
| `user` | 用户管理 | 资料修改、角色变更、删除用户 |
| `article` | 文章管理 | 新增、编辑、发布、删除文章 |
| `category` | 分类管理 | 增删改分类（联动 `routes`） |
| `tag` | 标签管理 | 增删改标签 |
| `route` | 动态路由 | 后台路由菜单变更 |
| `upload` | 文件上传 | 图片/资源上传 |
| `audit` | 审计管理 | `prune` 清理历史审计日志 |

### 4.2 执行结果（`status`）

| 值 | 含义 |
| --- | --- |
| `1` | 成功 |
| `0` | 失败（同步记录 `error_code` 与 `error_message` 摘要） |

## 5. 前端主题模式（`web/src/theme/`）

| 枚举值 | 说明 |
| --- | --- |
| `light` | 显式浅色模式 |
| `dark` | 显式深色模式 |
| `system` | 跟随操作系统 `prefers-color-scheme` 自动切换 |
| `resolvedTheme` | 经计算后的实际生效主题（仅 `'light' \| 'dark'`） |

## 6. 12 个正交错误码对照表（`serve/src/constant/err.type.js`）

| `ErrorCode` | 枚举名 | HTTP 状态 | `AppError` 工厂 | 默认语义 |
| --- | --- | --- | --- | --- |
| `40000` | `BAD_REQUEST` | `400` | `AppError.badRequest()` | 请求参数、ID 格式或上传文件不合法 |
| `40100` | `UNAUTHORIZED` | `401` | `AppError.unauthorized()` | 未登录或 Token 缺失/过期 |
| `40101` | `AUTH_KICKED` | `401` | `AppError.authKicked()` | 其他设备登录触发单点互踢 |
| `40102` | `AUTH_REPLAY_DETECTED` | `401` | `AppError.authReplay()` | 检测到 RefreshToken 重放攻击并吊销会话族 |
| `40103` | `AUTH_ACCOUNT_DISABLED` | `401` | `AppError.accountDisabled()` | 账号已被删除或停用 |
| `40300` | `FORBIDDEN` | `403` | `AppError.forbidden()` | 角色权限不足或非资源归属人越权 |
| `40400` | `NOT_FOUND` | `404` | `AppError.notFound()` | 目标资源不存在 |
| `40900` | `CONFLICT` | `409` | `AppError.conflict()` | 唯一性冲突或状态冲突（重名/被引用/不能删自己） |
| `42200` | `BUSINESS_ERROR` | `422` | `AppError.business()` | 格式合法但业务校验未通过（密码/验证码错误等） |
| `42900` | `TOO_MANY_REQUESTS` | `429` | `AppError.tooManyRequests()` | 接口限流或发送频率超限 |
| `50000` | `INTERNAL_ERROR` | `500` | `AppError.internal()` | 服务器内部异常 |
| `50200` | `UPSTREAM_ERROR` | `502` | `AppError.upstream()` | 外部上游依赖异常（GitHub 图床、SMTP 邮件等） |

> 注：就绪探针 `GET /ready` 依赖未就绪时直接返回 HTTP `503`、`code: '50300'`（不属于常规业务错误码枚举）。

## 7. 易混淆命名备注

- **Redux 主题切片名**：`web/src/store/index.ts` 中挂载键为 `state.theme`，但其切片文件 `web/src/store/modules/theme/index.ts` 内部 `createSlice({ name: 'config' })`，因此 action type 前缀为 `config/*`（如 `config/setThemeMode`）。勿仅因命名不同而误拆为两个切片。
- **后端路由文件后缀**：现行路由统一为 `*.router.js`（位于 `serve/src/router/`），历史 `*.route.js` <!-- allow-legacy-ref --> 已全部淘汰。
- **环境变量覆写**：本地开发临时变量放在 `web/.env.dev.local` 或 `serve/.env`（均被 `.gitignore` 忽略），不要改写 `serve/.env.example` 中的占位符为真实凭证。
