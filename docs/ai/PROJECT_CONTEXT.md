# 项目静态全景卡（PROJECT_CONTEXT）

> **用途**：供任何 AI 编程工具在切换会话/IDE 后快速建立准确认知。本文件为 **静态事实单一数据源（SSOT）**；动态进度与待办见 [HANDOFF.md](./HANDOFF.md)，核心架构取舍与禁回滚红线见 [ARCHITECTURE_DECISIONS.md](./ARCHITECTURE_DECISIONS.md)，领域术语与枚举见 [GLOSSARY.md](./GLOSSARY.md)。

## 1. 仓库定位与技术栈基线

前后端分离企业级个人博客系统（`yolo-blog`），包含前台阅读端与后台管理端：

| 端 | 目录 | 核心技术栈 | 默认端口 / 入口 |
| --- | --- | --- | --- |
| **前端** | `web/` | React 18.2 + TypeScript 5.8（严格模式）+ Vite 7 + Antd 5.26 + Redux Toolkit 2.9 + Sass + Vitest 5 | `:3000`（`npm run dev`） |
| **后端** | `serve/` | Node.js `>=20.19`（推荐 24）+ Koa 2.16 + Sequelize 6.37 + MySQL2 + Redis 5.8 + Pino 10 + Joi 17 + `node:test` | `:8090`（`npm run dev`） |
| **数据库迁移** | `serve/migrations/` + `serve/scripts/db.js` | 零依赖 SQL 迁移 CLI + `schema_migrations`（SHA-256 校验） | `cd serve && npm run db:status` |
| **初始种子** | `sql/blog/` | 10 份初始 `INSERT` 种子脚本（含 `role_routes.sql` 角色路由授权与空表占位） | `cd serve && npm run db:seed` |
| **跨端文档** | `docs/` | [project-onboarding.md](../project-onboarding.md)、[api-reference.md](../api-reference.md)、`docs/ai/*` | — |

## 2. 模块成熟度矩阵

> 改动或联调前务必区分「✅ 已完备」与「⏸️ Phase 7 休眠」，**严禁假设休眠模块在线可用，也不要顺手删改**。

| 模块 | 后端 | 前端 | 状态 | 备注 |
| --- | --- | --- | --- | --- |
| 认证与会话安全（双 Token） | `authToken.service.js` / `user.router.js` | `tokenStore.ts` / `refresh.ts` / `authBroadcast.ts` | ✅ 完备 | 纯内存 AccessToken + HttpOnly Cookie + Rotation + 防重放 |
| 用户与权限（RBAC） | `role.*` / `user.*` / `auth.middleware.js` | `pages/admin/Roles` / `Users` / `store/modules/user` | ✅ 完备 | `roles` + `role_routes` + `users.role_id` 单一数据源；支持可视化路由树授权 |
| 动态菜单与路由 | `route.*` | `pages/admin/Routes` / `utils/menuTree.ts` / `router/index.tsx` | ✅ 完备 | 前后台统一最多 **三级菜单树**（`MAX_ROUTE_DEPTH = 3` + 子树高度与防环校验）、支持 `directory` 目录分组 |
| 后台多页签导航 | — | `layout/admin/{AdminTabsBar.tsx,adminTabsUtils.ts}` | ✅ 完备 | 固定「首页」首签、悬浮显关闭、右键 6 项菜单（含局部重挂载刷新）、HTML5 拖拽排序、`sessionStorage` 页签持久化 |
| 数据字典管理 | `dict.*` | `pages/admin/Dictionaries` / `hooks/useDict.ts` | ✅ 完备 | `dict_types` + `dict_items` + Redis 缓存失效 + 主从式 H5 适配 |
| 站内 API 文档 | `docs/{apiCatalog,openapiBuilder}.js` / `apiDocs.router.js` | `pages/admin/ApiDocs` | ✅ 完备 | **仅超管可见**；多维搜索、cURL、OpenAPI 3.0.3 导出与安全在线调试 |
| 前端主题引擎 | — | `web/src/theme/*` + `ThemeSwitcher` | ✅ 完备 | **Apple HIG 浅色（`#F2F2F7` + `#F6F6F9` 侧栏 + `#007AFF`）/ 深色（`#0B0B0D` + `#141416` 侧栏 + `#1C1C1E` 卡 + `#0A84FF`）** + **520ms 跨系统柔和叠化** |
| 统一错误码与异常 | `err.type.js` + `AppError.js` + `errHandler` | `web/src/api/http/index.ts` | ✅ 完备 | 12 个正交 `ErrorCode`，严格 HTTP 状态映射 |
| 操作审计日志 | `operationLog.*` + `auditLog` AOP | `pages/admin/OperationLogs` + `services/operationLog` | ✅ 完备 | 深度脱敏 + 截断 + Fail-Open 异步写 + 最少保留 30 天 |
| 健康探针与连接加固 | `health.router.js` / `db/{sequelize,redis}.js` | — | ✅ 完备 | `/health` 与 `/ready` 并行带超时探测；`redis@5` 结构化配置 |
| 评论 / 通知 / 私聊 / 公告 | `comment.*` / `notification.*` / `dm.*` / `announcement.*` / `socket.js` | `CommentSection` / `Notify` / `AnnouncementBar` / `admin/{Comments,Announcements}` | ✅ 完备 | Phase 7 全量落地：置顶/点赞/子评分页、6 类通知、一对一私聊、系统公告与 WS+HTTP 实时通道 |

## 3. 数据库与迁移基线（19 张业务表 + 1 张追踪表）

- **统一规范**：全部业务表采用 **64 位非自增雪花 ID（`BIGINT UNSIGNED`）**、**逻辑外键（全库禁物理 `FOREIGN KEY`，模型 `constraints: false`，Service `withTransaction` 显式级联）**、`ROW_FORMAT=DYNAMIC`、`utf8mb4_unicode_ci`、时间列默认 `CURRENT_TIMESTAMP` / `ON UPDATE CURRENT_TIMESTAMP`。
- **业务表（19 张）**：`users`、`roles`、`role_routes`、`routes`（含 `id=1~24`）、`articles`、`categories`、`tags`、`article_tags`、`favorites`、`dict_types`、`dict_items`、`comments`、`comment_likes`、`notifications`、`dm_conversations`、`dm_messages`、`announcements`、`announcement_reads`、`operation_logs`。
- **版本追踪表（1 张）**：`schema_migrations`（记录已执行迁移脚本名与 SHA-256 校验和）。
- **迁移脚本**：
  - `serve/migrations/20261219_001_enterprise_snowflake_schema.sql`：全新建表基线（9 张基础表）
  - `serve/migrations/20261219_002_create_operation_logs.sql`：审计表 + 幂等注册 `routes.id=18`
  - `serve/migrations/20261220_003_create_rbac_tables.sql`：`roles` + `role_routes` + `users.role_id` + `routes` 权限节点（`19~22`，`api-docs` 仅授权超管）
  - `serve/migrations/20261220_004_create_dict_tables.sql`：`dict_types` + `dict_items` 与 7 组核心预置字典
  - `serve/migrations/20261220_005_backfill_seed_role_routes.sql`：补齐 `routes 1~22` 角色授权关联并将后台 `id=11` 更名为「首页」
  - `serve/migrations/20261220_006_phase7_social_notify_announcement.sql`：Phase 7 评论点赞、私聊会话/消息、系统公告/已读回执表与 `routes 23~24` / 3 组字典
  - `serve/migrations/20261219_001b_upgrade_legacy_schema.sql`：存量旧库手动升级备份（CLI 默认跳过）
- **运维命令**（`serve/` 下执行，生产环境硬禁 `db:reset`）：`npm run db:status` / `npm run db:migrate` / `npm run db:seed` / `npm run db:reset`。

## 4. 跨端核心契约速查

1. **代理与 API 前缀**：前端 `VITE_API_BASE_URL=/yolo/api/v1`、`VITE_PROXY_PREFIX=/yolo`；Vite 代理剥离 `/yolo` 后转发至 `http://localhost:8090/api/v1/*`。后端健康探针 `/health`、`/ready` 挂载于根路径；后端默认不启用全局 CORS。
2. **统一响应信封**：成功 `{ code: '200', data, message, requestId, timestamp }`（`code` 为字符串 `'200'`）；失败返回 12 个正交错误码之一（见 [GLOSSARY.md](./GLOSSARY.md)），并映射严格 HTTP 状态码与 `requestId`。
3. **零 Storage 双 Token**：严禁将任何 Token 存入 `localStorage` / `sessionStorage`。`AccessToken` 仅存 `web/src/api/http/tokenStore.ts` 闭包内存；`RefreshToken` 仅存 `HttpOnly; SameSite=Lax; Path=/` Cookie（`refresh_token`），配合 Redis 会话族执行单次轮换与重放吊销；跨标签页通过 `BroadcastChannel` 同步。
4. **全链路 `EntityId = string`**：64 位雪花 ID 超过 JS `Number.MAX_SAFE_INTEGER`，前后端入参、出参、TS 类型与路由参数统一使用 `string`。
5. **角色分级**：`1` 超管 > `2` 普通管理员 > `3` 普通用户 > `4` 游客（数值越小权限越高）。

## 5. 质量、测试与构建基线（已验证）

| 检查项 | 命令 | 基线结果 |
| --- | --- | --- |
| 后端静态门禁 | `cd serve && npm run check` | ESLint 9 + Prettier：0 error / 0 warning |
| 后端单元测试 | `cd serve && npm test` | `node:test`：**32/32 通过**（含 Phase 7 评论置顶/点赞、私聊规范对、通知去自发、公告与 OpenAPI） |
| 前端静态门禁 | `cd web && npm run check` | ESLint + TS 严格检查 + Stylelint + Prettier：0 error / 0 warning |
| 前端单元测试 | `cd web && npm test` | Vitest：**30/30 通过**（含 Phase 7 站内信状态切片与 `/notify` 基础路由） |
| 前端生产构建 | `cd web && npm run build` | 通过；首屏预加载 JS `~999 KB`（Gzip `~323 KB`），CSS `31.25 KB`（Gzip `5.79 KB`） |
| AI 上下文门禁 | `node scripts/check-ai-context.mjs` | 文件完整性 / 死链 / 敏感凭证 / 过期旧事实 / 体积预算（已接入 `pre-push`） |

## 6. 按任务分类的必读文件索引

| 当前任务 | 必读文件（按顺序） |
| --- | --- |
| 刚切换 IDE / 新开会话 | [AGENTS.md](../../AGENTS.md) → [HANDOFF.md](./HANDOFF.md) → 本文件 |
| 改前端页面 / 后台 CRUD | [web/AGENTS.md](../../web/AGENTS.md) → [web/src/router/index.tsx](../../web/src/router/index.tsx) → `web/.agents/skills/scaffold-page/SKILL.md` |
| 改前端 API 对接 | [docs/api-reference.md](../api-reference.md) → `web/.agents/skills/add-api-service/SKILL.md` → `web/src/api/http/index.ts` |
| 改主题 / 暗色模式 | [web/src/theme/index.ts](../../web/src/theme/index.ts) → [ADR-006](./ARCHITECTURE_DECISIONS.md#adr-006前端独立主题模块-srctheme) |
| 改认证 / Token 刷新 | [serve/src/infra/authToken.service.js](../../serve/src/infra/authToken.service.js) → [web/src/api/http/refresh.ts](../../web/src/api/http/refresh.ts) → [ADR-001](./ARCHITECTURE_DECISIONS.md#adr-001零-storage-双-token--refresh-token-rotation) |
| 新增/修改后端接口 | [serve/AGENTS.md](../../serve/AGENTS.md) → `serve/.agents/skills/add-api-endpoint/SKILL.md` → [err.type.js](../../serve/src/constant/err.type.js) |
| 改表结构 / 写迁移 SQL | `serve/.agents/skills/add-db-migration/SKILL.md` → [ADR-003](./ARCHITECTURE_DECISIONS.md#adr-003全库逻辑外键与事务显式级联) → [serve/scripts/db.js](../../serve/scripts/db.js) |
| 查审计日志 / 脱敏规则 | [operationLog.middleware.js](../../serve/src/middleware/operationLog.middleware.js) → [operationLog.router.js](../../serve/src/router/operationLog.router.js) → [ADR-005](./ARCHITECTURE_DECISIONS.md#adr-005声明式-aop-操作审计日志) |
