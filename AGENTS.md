# AGENTS.md

本文件为 AI 编程助手在 `Blog`（`yolo-blog`）全栈仓库工作的根级指引。前端与后端的详细规范分别位于 [web/AGENTS.md](./web/AGENTS.md) 与 [serve/AGENTS.md](./serve/AGENTS.md)；系统全景见 [docs/project-onboarding.md](./docs/project-onboarding.md)；完整接口规范见 [docs/api-reference.md](./docs/api-reference.md)。

## 跨会话必读上下文索引（SSOT）

切换 IDE、AI 模型或新开会话时，先按需加载 `docs/ai/` 下的单一数据源：

1. [docs/ai/HANDOFF.md](./docs/ai/HANDOFF.md)：当前工作区进度快照、待办队列（Next Actions）与一键开场提示词。
2. [docs/ai/PROJECT_CONTEXT.md](./docs/ai/PROJECT_CONTEXT.md)：技术栈、模块成熟度矩阵、10 张业务表 + `schema_migrations` 速览与按任务阅读索引。
3. [docs/ai/ARCHITECTURE_DECISIONS.md](./docs/ai/ARCHITECTURE_DECISIONS.md)：`ADR-001` ~ `ADR-009` 不可回滚架构决策与禁令。
4. [docs/ai/GLOSSARY.md](./docs/ai/GLOSSARY.md)：角色/文章/审计/主题枚举与 12 个正交 `ErrorCode` 字典。

## 仓库定位与结构

- 前后端分离的企业级个人博客系统，包含前台阅读端与后台管理端：
  - `web/`：React 18 + TypeScript 5.8（严格模式）+ Vite 7 + Antd 5 + Redux Toolkit + Vitest（开发端口 `:3000`，独立主题引擎 `web/src/theme/`，含后台 `OperationLogs` 审计日志页）
  - `serve/`：Node.js 24 + Koa 2 + Sequelize 6 + MySQL + Redis 5 + Pino + `node:test`（开发端口 `:8090`）
  - `serve/migrations/`：生产数据库结构迁移脚本（64 位雪花 ID + 逻辑外键 + `ROW_FORMAT=DYNAMIC` + 复合/覆盖索引），由零依赖 CLI `serve/scripts/db.js` 配合 `schema_migrations`（SHA-256 校验）管理
  - `sql/blog/`：9 份初始 `INSERT` 种子脚本（含空表占位，由 `cd serve && npm run db:seed` / `db:reset` 导入；生产禁用 `sequelize.sync`） <!-- allow-legacy-ref -->
  - `docs/`：项目上手指南（`project-onboarding.md`）、完整 API 文档（`api-reference.md`）与 `docs/ai/` 跨工具 SSOT 上下文库
  - `scripts/check-ai-context.mjs`：AI 上下文防腐蚀校验脚本（完整性、死链、敏感信息、过期旧事实、体积预算）
  - `scripts/clean-dev-processes.mjs`：跨平台（macOS / Linux / Windows）开发端口挂起/假死进程清理脚本（已接入双端 `predev` 与 `npm run clean:port`）

## 跨端核心契约（改动接口前必读）

1. **代理与 RESTful `/api/v1` 前缀**：
   - 前端环境变量：`VITE_API_BASE_URL=/yolo/api/v1`、`VITE_PROXY_PREFIX=/yolo`；Vite 开发代理将 `/yolo/*` 仅剥离 `/yolo` 后转发至 `http://localhost:8090/api/v1/*`。
   - 后端健康探针 `GET /health` 与 `GET /ready`（并行带超时探测 MySQL + Redis）挂载于根路径（无 `/api/v1` 前缀）；后端默认未启用全局 CORS，勿在前端直接请求 `http://localhost:8090`。
2. **统一响应结构与 12 个正交错误码**：
   - 成功：`{ code: '200', data, message, requestId, timestamp }`（**`code` 为字符串 `'200'`**，HTTP 200）。
   - 失败：收敛为 **12 个正交语义码**（`40000` 参数 / `40100`~`40103` 认证与安全会话 / `40300` 权限 / `40400` 不存在 / `40900` 冲突 / `42200` 业务规则 / `42900` 限流 / `50000` 内部异常 / `50200` 上游依赖异常），通过 `AppError` 语义工厂方法动态传入清晰提示文案，`errHandler` 严格映射对应 HTTP 状态码并附带 `requestId`。
   - 后端操作审计日志：关键写操作与认证操作统一通过声明式 `auditLog(...)` AOP 中间件异步脱敏写入 `operation_logs` 表，超管可通过 `/api/v1/admin/operation-logs*` 检索与归档清理（`beforeDays >= 30`）。
3. **零 Storage 双 Token 认证体系（核心安全契约）**：
   - **严禁将任何 Token 存入 `localStorage` / `sessionStorage`**。
   - AccessToken：仅驻留前端闭包内存（`web/src/api/http/tokenStore.ts`），通过 `Authorization: Bearer <token>` 发送，生命周期短（默认 15 分钟）。
   - RefreshToken：仅存 `HttpOnly; SameSite=Lax; Path=/` Cookie（`refresh_token`），配合 Redis 会话族（`session` + `refresh_used`）实施 **Refresh Token Rotation（单次使用轮换）** 与 **重放窃取检测（自动吊销整条会话族）**。
   - 刷新与多标签同步：页面刷新后通过 `POST /api/v1/auth/refresh` 静默换取内存 AccessToken；并发 `401` 由 `web/src/api/http/refresh.ts` 执行 Single-Flight 合并刷新；登录/登出通过 `BroadcastChannel`（`web/src/utils/authBroadcast.ts`）跨标签页同步。
4. **非自增 64 位雪花 ID 与全库逻辑外键**：
   - 全库 10 张业务表主键及逻辑外键均采用 `BIGINT UNSIGNED` 非自增 64 位雪花 ID（`serve/src/common/idGenerator.js` 生成，防枚举与爬虫遍历），**全链路（后端序列化、接口入参出参、前端 TS `EntityId`、路由参数）一律使用 `string`**。
   - **全库禁用物理 `FOREIGN KEY`**：所有 Sequelize 模型关联须设 `constraints: false`，跨表清理/置空须在 Service `withTransaction` 事务内显式执行。
5. **角色权限分级与资源归属校验（数值越小权限越高）**：
   - `1` = 超级管理员、`2` = 普通管理员、`3` = 普通用户、`4` = 游客（未登录）。
   - `GET /api/v1/app/init` 按 `route.role >= user.role` 下发动态菜单与路由；普通管理员（`role = 2`）仅可管理本人文章与非内置标签，用户资料接口强制校验本人身份。
6. **分类与动态路由强联动**：
   - 修改分类（`POST / PUT / DELETE /api/v1/categories*`）在事务内通过 `routes.category_id` 同步维护 `routes` 表；前端 `Categories` 管理页卸载时通过重置 `userInfo.phase = 'initializing'` 刷新路由。

## 常用开发与验证命令

- **后端（`serve/`）**：
  - 启动开发：`cd serve && npm run dev`（跨平台 `cross-env NODE_ENV=development nodemon src/main.js`）
  - 静态门禁：`cd serve && npm run check`（ESLint 9 + Prettier，须 0 error / 0 warning）
  - 单元测试：`cd serve && npm test`（Node 原生 `node:test`，当前基线 **20/20 通过**）
  - 数据库 CLI：`cd serve && npm run db:status` / `db:migrate` / `db:seed` / `db:reset`（`db:reset` 硬禁生产环境）
- **前端（`web/`）**：
  - 启动开发：`cd web && npm run dev`（跨平台 `vite --mode dev`，默认端口 `:3000`；支持 `dev:test` / `dev:pre` 与 `web/.env.dev.local` 覆写）
  - 静态门禁：`cd web && npm run check`（`lint` + `type-check` + `lint:style` + `format:check`，须 0 error / 0 warning）
  - 构建验证：`cd web && npm run build`（门禁 + 生产构建）
  - 单元测试：`cd web && npm test`（Vitest，当前基线 **16/16 通过**）
- **AI 上下文门禁（仓库根）**：
  - `node scripts/check-ai-context.mjs`（校验完整性、相对链接、敏感凭证、过期旧事实与体积预算）

## 全局红线与避坑事项

1. **严禁泄露或提交敏感配置**：`serve/.env` 包含数据库/Redis/邮箱/GitHub Token，已被 `.gitignore` 忽略；任何时候不要打印其明文值，也不要把密钥硬编码进源码或文档。环境变量模板见 `serve/.env.example`。
2. **明确半成品边界（Phase 7 范围），勿臆测其可用**：
   - 评论与通知模块默认由 `ENABLE_COMMENT_MODULE=false` 隔离关闭（后端 `comment.*` / `notification.service.js` / `socket.js` 仍处于重构前状态；前端 `services/comment/` 为空、`websocket/` 未接入、`Notify`/`LifeNotes` 为占位页）。除非用户明确要求实施评论与通知重构，否则不要假设它们在线运行，也不要顺手删改。
3. **Git 纪律与双端自动化钩子**：
   - 严禁未经用户明确要求执行 `git commit` / `git push`。
   - 仓库已接入 `web/.husky/` 三道双端钩子：`pre-commit`（`web/` 跑 `lint-staged`，`serve/` 暂存 `.js` 跑后端 ESLint + Prettier 校验）、`commit-msg`（`commitlint` 校验 Conventional Commits）、`pre-push`（`web` 类型检查 + `serve` 全量 `npm run check` + `node scripts/check-ai-context.mjs`）。
   - 提交信息风格：`<type>(<scope>): <subject>`（如 `feat(article): ...`、`fix(auth): ...`）。
   - 忽略仓库中的 `.DS_Store` 和 `web/src/assets/iconfont/demo_*` 残留文件，勿主动提交或无关清理。
4. **跨端与收工同步检查**：
   - 修改任何后端接口路径、请求参数、响应字段或错误码时，同步核对 `web/src/api/services/<domain>/{index.ts,types.ts}` 与 `docs/api-reference.md`；修改分类或路由结构时，同步核对 `sql/blog/routes.sql` 与 `web/src/router/index.tsx` 的 `componentMap`。
   - 完成阶段性任务后，按 `.agents/skills/handoff-context/SKILL.md` 刷新 [docs/ai/HANDOFF.md](./docs/ai/HANDOFF.md) 并运行 `node scripts/check-ai-context.mjs`。
