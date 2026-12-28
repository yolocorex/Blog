# 领域术语与枚举词典（GLOSSARY）

> **用途**：统一前后端、数据库、接口文档与 AI 助手之间的命名语义，消除跨工具切换后的概念歧义。

## 1. 核心类型与通用概念

| 术语 | 类型 / 约束 | 说明 |
| --- | --- | --- |
| `EntityId` | `string`（数字字符串） | 64 位非自增 Snowflake ID（PostgreSQL `BIGINT`），全链路严禁转 `number` |
| `AccessToken` | JWT（短效，默认 15m） | 仅驻留前端内存 `web/src/api/http/tokenStore.ts`，经 `Authorization: Bearer` 传递 |
| `RefreshToken` | 轮换会话凭据 | 仅存 `HttpOnly; SameSite=Lax; Path=/` Cookie（`refresh_token`），配合 Redis 会话族单次轮换 |
| `requestId` | `string` | 全链路请求追踪 ID，经 `AsyncLocalStorage` 注入 Pino 日志、响应头 `X-Request-Id` 与 `operation_logs` |
| `Single-Flight` | 并发合并策略 | 前端 `refresh.ts` 合并并发 `401` 刷新；后端 `CacheService.getOrSet` 合并热点缓存未命中时的并发 DB 回源 |
| `DomainEventBus` | 进程内领域事件总线 | 在主数据库短事务 `COMMIT` 后通过 `setImmediate` 异步派发站内通知与 WS 广播，消除模块循环依赖 |
| `Fail-Open` | 高可用容错策略 | 审计日志落库、缓存读写或限流 Redis 瞬断时记录结构化告警并降级放行，绝不阻断核心业务主链路 |

## 2. 角色等级（RBAC）

> **规则**：数值越小权限越高；结合 `roles` + `role_routes` 表细粒度控制菜单与按钮权限编码。

| 值 | 角色编码 | 中文名称 | 权限边界 |
| --- | --- | --- | --- |
| `1` | `super_admin` | 超级管理员 | 全站完全控制权，独占角色/菜单配置、数据字典、审计归档、系统公告、在线 API 文档与文章终审 |
| `2` | `admin` | 普通管理员 | 后台创作者管理：仅可管理**本人文章**与**非内置标签**，仪表盘强制锁定个人创作视图（`scope = 'self'`） |
| `3` | `user` | 普通用户 | 前台阅读、评论互动、收藏、关注、一对一私聊、本人资料维护 |
| `4` | `guest` | 游客（未登录） | 仅可访问标注 `@Public()` 或 `@OptionalAuth()` 的公开只读接口与认证入口 |

## 3. 文章状态（`articles.status`）

| 值 | 含义 |
| --- | --- |
| `0` | 草稿（仅作者本人或超管可见） |
| `1` | 已发布（前台公开列表与搜索可见） |
| `2` | 已归档（下架留存） |
| `3` | 待审核（开启全站先审后发时，非超管发布/编辑文章自动进入该状态） |
| `4` | 已驳回（超管审核驳回并附带 `review_remark`，作者修改后可重新提审） |

## 4. 操作审计日志枚举（`operation_logs`）

| 枚举值（`module`） | 中文标签 | 典型动作（`action`） |
| --- | --- | --- |
| `auth` | 认证安全 | `login`、`logout`、`register`、`reset_password` |
| `user` | 用户管理 | `update_profile`、`update_avatar`、`admin_update`、`lock`、`unlock`、`delete`、`restore` |
| `article` | 文章管理 | `create`、`import`、`update`、`review`、`export`、`delete`、`batch_delete` |
| `category` / `tag` | 分类 / 标签 | `create`、`update`、`delete`、`batch_delete` |
| `role` / `route` / `dict` | 权限与字典 | `create`、`update`、`assign_routes`、`toggle_status`、`delete` |
| `comment` / `announcement` | 互动与公告 | `pin`、`toggle_status`、`create`、`update_status`、`delete` |
| `system` / `audit` | 系统与审计 | `update_site_settings`、`prune`（清理历史审计日志，强制 `beforeDays >= 30`） |

## 5. 前端主题模式（`web/src/theme/`）

| 枚举值 | 说明 |
| --- | --- |
| `light` / `dark` / `system` | 显式浅色 / 显式深色 / 跟随操作系统 `prefers-color-scheme` 自动切换 |
| `resolvedTheme` | 经计算后的实际生效主题（仅 `'light' \| 'dark'`） |

## 6. 12 个正交错误码对照表（[err.type.ts](../../serve/src/common/constants/err.type.ts)）

| `ErrorCode` | 枚举名 | HTTP 状态 | `AppError` 工厂 | 默认语义 |
| --- | --- | --- | --- | --- |
| `40000` | `BAD_REQUEST` | `400` | `AppError.badRequest()` | DTO 参数校验失败、雪花 ID 格式或上传文件不合法 |
| `40100` | `UNAUTHORIZED` | `401` | `AppError.unauthorized()` | 未登录或 AccessToken 缺失/过期 |
| `40101` | `AUTH_KICKED` | `401` | `AppError.authKicked()` | 其他设备登录触发单点互踢 |
| `40102` | `AUTH_REPLAY_DETECTED` | `401` | `AppError.authReplay()` | 检测到 RefreshToken 重放攻击并吊销整条会话族 |
| `40103` | `AUTH_ACCOUNT_DISABLED` | `401` | `AppError.accountDisabled()` | 账号已被软删除或管理员锁定 |
| `40300` | `FORBIDDEN` | `403` | `AppError.forbidden()` | 角色/权限码不足、账号禁言中或非资源归属人越权 |
| `40400` | `NOT_FOUND` | `404` | `AppError.notFound()` | 目标资源不存在 |
| `40900` | `CONFLICT` | `409` | `AppError.conflict()` | 唯一约束冲突（含 PG `23505`）或状态冲突 |
| `42200` | `BUSINESS_ERROR` | `422` | `AppError.business()` | 格式合法但业务规则未通过（密码/验证码错误、菜单超 3 级等） |
| `42900` | `TOO_MANY_REQUESTS` | `429` | `AppError.tooManyRequests()` | Redis Lua 限流或防暴力破解临时锁定 |
| `50000` | `INTERNAL_ERROR` | `500` | `AppError.internal()` | 服务器内部未预期异常（对外屏蔽堆栈） |
| `50200` | `UPSTREAM_ERROR` | `502` | `AppError.upstream()` | 外部上游依赖异常（GitHub 图床、SMTP 邮件服务等） |

> 注：就绪探针 `GET /ready` 依赖未就绪时直接返回 HTTP `503`、`code: '50300'`。
