# 项目静态全景卡（PROJECT_CONTEXT）

> **用途**：供任何 AI 编程工具在切换会话/IDE 后快速建立准确认知。本文件为 **静态事实单一数据源（SSOT）**；动态进度与待办见 [HANDOFF.md](./HANDOFF.md)，核心架构取舍与禁回滚红线见 [ARCHITECTURE_DECISIONS.md](./ARCHITECTURE_DECISIONS.md)，领域术语与枚举见 [GLOSSARY.md](./GLOSSARY.md)，后端多人协同规范见 [backend-coding-standards.md](../backend-coding-standards.md)。

## 1. 仓库定位与技术栈基线

前后端分离企业级个人博客系统（`yolo-blog`），包含前台阅读端与后台管理端：

| 端 | 目录 | 核心技术栈 | 默认端口 / 入口 |
| --- | --- | --- | --- |
| **前端** | `web/` | React 18.2 + TypeScript `~5.8.3`（严格模式）+ Vite 7 + Antd 5.26 + Redux Toolkit 2.9 + Sass + Vitest 5 | `:3000`（`npm run dev`） |
| **后端** | `serve/` | Node.js `>=20.19`（推荐 24）+ NestJS 11 + TypeScript `~5.8.3` + TypeORM (`pg`) + PostgreSQL 16 + Redis 5.8 + Pino 10 + `class-validator` + `node:test` | `:8090`（`npm run dev`） |
| **数据库迁移** | `serve/migrations/` + `serve/scripts/db.ts` | PostgreSQL 16 SQL 迁移 CLI + `schema_migrations`（SHA-256 校验，缺库自动初始化） | `cd serve && npm run db:status` |
| **初始种子** | `sql/postgres/` | 10 份幂等 PostgreSQL 初始种子脚本（含 `role_routes.sql` 角色路由授权） | `cd serve && npm run db:seed` |
| **跨端文档** | `docs/` | [project-onboarding.md](../project-onboarding.md)、[backend-coding-standards.md](../backend-coding-standards.md)、[api-reference.md](../api-reference.md)、`docs/ai/*` | — |

## 2. 模块成熟度矩阵

| 模块 | 后端（`serve/src/`） | 前端（`web/src/`） | 状态 | 备注 |
| --- | --- | --- | --- | --- |
| 认证与会话安全 | `infra/{auth-token,login-security,password-crypto}.service.ts` / `modules/auth-user/` | `tokenStore.ts` / `refresh.ts` / `authBroadcast.ts` | ✅ 完备 | 纯内存 AccessToken + HttpOnly Cookie Rotation + `40102` 重放吊销 + RSA-OAEP-256 + 阶梯防暴破 |
| 用户与权限（RBAC） | `modules/{role,auth-user}/` / `common/guards/{jwt-auth,rbac}.guard.ts` | `pages/admin/Roles` / `Users` / `store/modules/user` | ✅ 完备 | Default-Deny 全局守卫 + `roles` + `role_routes` + Single-Flight 权限码缓存 |
| 动态菜单与路由 | `modules/route/route.module.ts` | `pages/admin/Routes` / `utils/menuTree.ts` / `router/index.tsx` | ✅ 完备 | 前后台统一最多 **三级菜单树**（`MAX_ROUTE_DEPTH = 3` + 子树高度与防环校验） |
| 数据字典管理 | `modules/dict/dict.module.ts` | `pages/admin/Dictionaries` / `hooks/useDict.ts` | ✅ 完备 | `dict_types` + `dict_items` + `CacheService` Single-Flight 缓存与精确失效 |
| 内容与收藏域 | `modules/{article,category,tag,favorite}/` / `infra/article-crypto.service.ts` | `pages/client/ArticleDetail` / `pages/admin/Articles` | ✅ 完备 | 两步延迟关联分页禁查 `content`、Keyset 游标、AES-256-GCM 动态信封、先审后发流 |
| 社交互动与实时通信 | `modules/{comment,notification,dm,friend,announcement}/` / `realtime/realtime.module.ts` | `CommentSection` / `Notify`（含 `DmPane` 与 `FriendsPane`）/ `AnnouncementBar` / `admin/{Comments,Announcements}` | ✅ 完备 | PG `ROW_NUMBER()` 子评预览、规范私聊会话对、双向好友收口至站内信（支持非好友私信）、`DomainEventBus` 解耦通知与原生 `ws` 网关 |
| 后台数据看板 | `modules/dashboard/{dashboard.metrics,dashboard.service}.ts` | `pages/admin/Dashboard` | ✅ 完备 | 超管全站视图 vs 创作者个人视图严格隔离、环比、84 天热力矩阵与实时系统探针 |
| 站内 API 文档 | `modules/api-docs/`（分片 `catalog/*.catalog.ts` + `openapi-builder.ts`） | `pages/admin/ApiDocs` | ✅ 完备 | **仅超管可见**；多维搜索、OpenAPI 3.0.3 导出与安全在线调试 |
| 操作审计日志 | `common/interceptors/operation-log.interceptor.ts` / `modules/operation-log/` | `pages/admin/OperationLogs` | ✅ 完备 | `@AuditLog` AOP 递归脱敏 + 4KB 截断 + Fail-Open 异步写 + 最少保留 30 天 |
| 健康探针与高并发缓存 | `modules/health/health.module.ts` / `database/redis/cache.service.ts` | — | ✅ 完备 | `/health` 与 `/ready` 并行带超时探测；Redis Lua 单 RTT 限流 + Single-Flight 缓存 |

## 3. PostgreSQL 16 数据库与迁移基线（23 张业务表 + 1 张追踪表）

- **统一规范**：全部业务表采用 **64 位非自增雪花 ID（PostgreSQL `BIGINT`）**、**逻辑外键（全库禁物理 `FOREIGN KEY`，`createForeignKeyConstraints: false`，`TransactionService` 短事务显式级联）**、`TIMESTAMPTZ` 时区时间戳、`JSONB` 结构化扩展列与 `set_updated_at_timestamp()` 自动更新时间触发器。
- **业务表（23 张）**：`roles`、`users`、`routes`、`role_routes`、`categories`、`tags`、`articles`、`article_tags`、`favorites`、`user_follows`、`comments`、`comment_likes`、`notifications`、`dm_conversations`、`dm_messages`、`announcements`、`announcement_reads`、`friend_requests`、`friendships`、`dict_types`、`dict_items`、`site_settings`、`operation_logs`。
- **版本追踪表（1 张）**：`schema_migrations`（记录已执行迁移脚本名与 SHA-256 校验和）。
- **迁移脚本**：`serve/migrations/20261222_001_init_postgres_enterprise_schema.sql`、`serve/migrations/20261228_001_add_friends_feature.sql`（严禁原地篡改已执行迁移）。
- **运维命令**（`serve/` 下执行，生产环境硬禁 `db:reset`）：`npm run db:status` / `npm run db:migrate` / `npm run db:seed` / `npm run db:reset`。

## 4. 跨端核心契约速查

1. **代理与 API 前缀**：前端 `VITE_API_BASE_URL=/yolo/api/v1`、`VITE_PROXY_PREFIX=/yolo`；Vite 代理剥离 `/yolo` 后转发至 `http://localhost:8090/api/v1/*`。后端健康探针 `/health`、`/ready` 挂载于根路径。
2. **统一响应信封**：成功 `{ code: '200', data, message, requestId, timestamp }`（`code` 为字符串 `'200'`）；失败返回 12 个正交错误码之一（见 [GLOSSARY.md](./GLOSSARY.md)）。
3. **零 Storage 双 Token**：严禁将任何 Token 存入 `localStorage` / `sessionStorage`。`AccessToken` 仅存前端闭包内存；`RefreshToken` 仅存 `HttpOnly; SameSite=Lax; Path=/` Cookie（`refresh_token`），配合 Redis 会话族执行单次轮换与重放吊销。
4. **全链路 `EntityId = string`**：64 位雪花 ID 超过 JS `Number.MAX_SAFE_INTEGER`，前后端入参、出参、TS 类型与路由参数统一使用 `string`。
5. **角色分级**：`1` 超管 > `2` 普通管理员 > `3` 普通用户 > `4` 游客（数值越小权限越高）。

## 5. 质量、测试与构建基线（已验证）

| 检查项 | 命令 | 基线结果 |
| --- | --- | --- |
| 后端静态门禁 | `cd serve && npm run check` | Type-Aware ESLint 9 + `tsc --noEmit` + Prettier：0 error / 0 warning |
| 后端生产构建 | `cd serve && npm run build` | 生成 `serve/dist/`（含 `.d.ts` 与 `.js.map`），实机探针 `/health` & `/ready` 验证通过 |
| 后端单元测试 | `cd serve && npm test` | `tsc -p tsconfig.spec.json` + `node:test`：**73/73 通过**（覆盖雪花 ID、Single-Flight、双 Token 防重放与 WS 全端踢线、防暴破、RSA/AES 加解密、DTO 防越权、审计文件脱敏、好友状态机/并发防重、评论/私聊/路由树/OpenAPI） |
| 前端静态门禁 | `cd web && npm run check` | ESLint + TS 5.8 严格检查 + Stylelint + Prettier：0 error / 0 warning |
| AI 上下文门禁 | `node scripts/check-ai-context.mjs` | 文件完整性 / 死链 / 敏感凭证 / 过期旧事实 / 体积预算（已接入 `pre-push`） |

## 6. 按任务分类的必读文件索引

| 当前任务 | 必读文件（按顺序） |
| --- | --- |
| 刚切换 IDE / 新开会话 | [AGENTS.md](../../AGENTS.md) → [HANDOFF.md](./HANDOFF.md) → 本文件 |
| 后端多人协同开发 / Code Review | [backend-coding-standards.md](../backend-coding-standards.md) → [serve/AGENTS.md](../../serve/AGENTS.md) |
| 改前端页面 / 后台 CRUD | [web/AGENTS.md](../../web/AGENTS.md) → [web/src/router/index.tsx](../../web/src/router/index.tsx) → `web/.agents/skills/scaffold-page/SKILL.md` |
| 改前端 API 对接 | [docs/api-reference.md](../api-reference.md) → `web/.agents/skills/add-api-service/SKILL.md` → `web/src/api/http/index.ts` |
| 改主题 / 暗色模式 | [web/src/theme/index.ts](../../web/src/theme/index.ts) → [ADR-006](./ARCHITECTURE_DECISIONS.md#adr-006前端独立主题模块-srctheme) |
| 改认证 / Token 刷新 | [auth-token.service.ts](../../serve/src/infra/auth-token.service.ts) → [web/src/api/http/refresh.ts](../../web/src/api/http/refresh.ts) → [ADR-001](./ARCHITECTURE_DECISIONS.md#adr-001零-storage-双-token--refresh-token-rotation) |
| 新增/修改后端接口 | [backend-coding-standards.md](../backend-coding-standards.md) → `serve/.agents/skills/add-api-endpoint/SKILL.md` → [err.type.ts](../../serve/src/common/constants/err.type.ts) |
| 改表结构 / 写迁移 SQL | `serve/.agents/skills/add-db-migration/SKILL.md` → [ADR-003](./ARCHITECTURE_DECISIONS.md#adr-003全库逻辑外键与事务显式级联) → [serve/scripts/db.ts](../../serve/scripts/db.ts) |
| 查审计日志 / 脱敏规则 | [operation-log.interceptor.ts](../../serve/src/common/interceptors/operation-log.interceptor.ts) → [operation-log.module.ts](../../serve/src/modules/operation-log/operation-log.module.ts) → [ADR-005](./ARCHITECTURE_DECISIONS.md#adr-005声明式-aop-操作审计日志) |
