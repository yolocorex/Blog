# AGENTS.md

本文件为 AI 编程助手在 `Blog`（`yolo-blog`）全栈仓库工作的根级指引。前端与后端详细规范分别位于 [web/AGENTS.md](./web/AGENTS.md)、[serve/AGENTS.md](./serve/AGENTS.md) 与 [docs/backend-coding-standards.md](./docs/backend-coding-standards.md)；系统全景见 [docs/project-onboarding.md](./docs/project-onboarding.md)；完整接口规范见 [docs/api-reference.md](./docs/api-reference.md)。

## 跨会话必读上下文索引（SSOT）

切换 IDE、AI 模型或新开会话时，先按需加载 `docs/ai/` 下的单一数据源：

1. [docs/ai/HANDOFF.md](./docs/ai/HANDOFF.md)：当前工作区进度快照、待办队列（Next Actions）与一键开场提示词。
2. [docs/ai/PROJECT_CONTEXT.md](./docs/ai/PROJECT_CONTEXT.md)：技术栈、模块成熟度矩阵、21 张 PostgreSQL 业务表 + `schema_migrations` 速览与按任务阅读索引。
3. [docs/ai/ARCHITECTURE_DECISIONS.md](./docs/ai/ARCHITECTURE_DECISIONS.md)：`ADR-001` ~ `ADR-010` 不可回滚架构决策与禁令。
4. [docs/ai/GLOSSARY.md](./docs/ai/GLOSSARY.md)：角色/文章/审计/主题枚举与 12 个正交 `ErrorCode` 字典。

## 仓库定位与结构

- 前后端分离的企业级个人博客系统，包含前台阅读端与后台管理端：
  - `web/`：React 18 + TypeScript `~5.8.3`（严格模式）+ Vite 7 + Antd 5 + Redux Toolkit + Vitest（开发端口 `:3000`，独立主题引擎 `web/src/theme/`）
  - `serve/`：Node.js 24 + **NestJS 11 + TypeScript `~5.8.3`（严格模式，与前端同版本）+ TypeORM + PostgreSQL 16 + Redis 5 + Pino + `node:test`**（开发端口 `:8090`）
  - `serve/migrations/`：PostgreSQL 16 生产数据库结构迁移脚本（64 位雪花 ID + 逻辑外键 + `TIMESTAMPTZ` / `JSONB` + 复合/覆盖索引），由 `serve/scripts/db.ts` 配合 `schema_migrations`（SHA-256 校验）管理
  - `sql/postgres/`：10 份幂等 PostgreSQL 初始种子脚本（由 `cd serve && npm run db:seed` / `db:reset` 导入；生产禁用 `synchronize`）
  - `docs/`：项目上手指南（`project-onboarding.md`）、后端企业级协同编码规范（`backend-coding-standards.md`）、完整 API 文档（`api-reference.md`）与 `docs/ai/` 跨工具 SSOT 上下文库
  - `scripts/check-ai-context.mjs`：AI 上下文防腐蚀校验脚本（完整性、死链、敏感信息、过期旧事实、体积预算）
  - `scripts/clean-dev-processes.mjs`：跨平台开发端口挂起/假死进程清理脚本（已接入双端 `predev` 与 `npm run clean:port`）

## 跨端核心契约（改动接口前必读）

1. **代理与 RESTful `/api/v1` 前缀**：
   - 前端环境变量：`VITE_API_BASE_URL=/yolo/api/v1`、`VITE_PROXY_PREFIX=/yolo`；Vite 开发代理将 `/yolo/*` 仅剥离 `/yolo` 后转发至 `http://localhost:8090/api/v1/*`。
   - 后端健康探针 `GET /health` 与 `GET /ready`（并行带超时探测 PostgreSQL + Redis）挂载于根路径（无 `/api/v1` 前缀）；后端默认未启用全局 CORS，勿在前端直接请求 `http://localhost:8090`。
2. **统一响应结构与 12 个正交错误码**：
   - 成功：由全局 `ResponseTransformInterceptor` 自动包装为 `{ code: '200', data, message, requestId, timestamp }`（**`code` 为字符串 `'200'`**，HTTP 200）。
   - 失败：收敛为 **12 个正交语义码**（`40000` 参数 / `40100`~`40103` 认证与安全会话 / `40300` 权限 / `40400` 不存在 / `40900` 冲突 / `42200` 业务规则 / `42900` 限流 / `50000` 内部异常 / `50200` 上游依赖异常），通过 `AppError` 语义工厂动态传入清晰提示文案，`AllExceptionsFilter` 严格映射对应 HTTP 状态码并附带 `requestId`。
   - 后端操作审计日志：关键写操作与认证操作统一通过声明式 `@AuditLog(...)` AOP 拦截器异步脱敏写入 `operation_logs` 表，超管可通过 `/api/v1/admin/operation-logs*` 检索与归档清理（`beforeDays >= 30`）。
3. **零 Storage 双 Token 认证体系（核心安全契约）**：
   - **严禁将任何 Token 存入 `localStorage` / `sessionStorage`**。
   - AccessToken：仅驻留前端闭包内存（`web/src/api/http/tokenStore.ts`），通过 `Authorization: Bearer <token>` 发送，生命周期短（默认 15 分钟）。
   - RefreshToken：仅存 `HttpOnly; SameSite=Lax; Path=/` Cookie（`refresh_token`），配合 Redis 会话族实施 **Refresh Token Rotation（单次使用轮换）** 与 **重放窃取检测（`40102` 自动吊销整条会话族）**。
   - 密码传输采用 RSA-OAEP-256（`GET /api/v1/auth/public-key` + `@DecryptPasswords`），公开文章详情正文采用每请求随机派生的 AES-256-GCM 密文信封（`contentProtected`）。
4. **非自增 64 位雪花 ID 与全库逻辑外键**：
   - 全库 21 张业务表主键及逻辑外键均采用 `BIGINT` 非自增 64 位雪花 ID（`serve/src/common/snowflake/id-generator.ts` 生成），**全链路（后端序列化、DTO 校验、前端 TS `EntityId`、路由参数）一律使用 `string`**。
   - **全库禁用物理 `FOREIGN KEY`**：TypeORM 全局与关联均设 `createForeignKeyConstraints: false`，跨表清理/置空须在 `TransactionService.runInTransaction` 短事务内显式执行（严禁在事务内执行外部网络 I/O）。
5. **默认安全鉴权（Default-Deny）与 RBAC 分级**：
   - 全局 `JwtAuthGuard` 默认拦截一切请求，公开接口须显式标注 `@Public()` 或 `@OptionalAuth()`。
   - 角色等级（数值越小权限越高）：`1` 超级管理员、`2` 普通管理员、`3` 普通用户、`4` 游客；普通管理员仅可管理本人文章与非内置标签，用户资料接口通过 DTO 白名单锁定本人身份。
6. **分类与动态路由强联动**：
   - 修改分类（`POST / PUT / DELETE /api/v1/categories*`）在事务内通过 `routes.category_id` 同步维护 `routes` 表与 `role_routes` 授权。

## 常用开发与验证命令

- **后端（`serve/`）**：
  - 启动开发：`cd serve && npm run dev`（`nest start --watch`，基于官方 `tsc` 增量编译保留 `emitDecoratorMetadata`）
  - 静态门禁：`cd serve && npm run check`（Type-Aware ESLint 9 + `tsc --noEmit` + Prettier，须 0 error / 0 warning）
  - 构建验证：`cd serve && npm run build`（门禁 + `nest build` 产出 `dist/`）
  - 单元测试：`cd serve && npm test`（`tsc -p tsconfig.spec.json` + Node 原生 `node:test`，当前基线 **60/60 通过**）
  - 数据库 CLI：`cd serve && npm run db:status` / `db:migrate` / `db:seed` / `db:reset`（`db:reset` 硬禁生产环境）
- **前端（`web/`）**：
  - 启动开发：`cd web && npm run dev`（`vite --mode dev`，默认端口 `:3000`）
  - 静态门禁：`cd web && npm run check`（`lint` + `type-check` + `lint:style` + `format:check`，须 0 error / 0 warning）
  - 构建验证：`cd web && npm run build`
  - 单元测试：`cd web && npm test`（Vitest）
- **AI 上下文门禁（仓库根）**：
  - `node scripts/check-ai-context.mjs`

## 全局红线与避坑事项

1. **严禁泄露或提交敏感配置**：`serve/.env` 包含 PostgreSQL / Redis / 邮箱 / GitHub Token，已被 `.gitignore` 忽略；任何时候不要打印其明文值，也不要把密钥硬编码进源码、文档或 Artifact。环境变量模板见 `serve/.env.example`。
2. **Git 纪律与双端自动化钩子**：
   - 严禁未经用户明确要求执行 `git commit` / `git push`。
   - 仓库已接入 `web/.husky/` 三道双端钩子：`pre-commit`（双端 `lint-staged` 校验 `.ts`/`.tsx`）、`commit-msg`（`commitlint` 校验 Conventional Commits）、`pre-push`（`web` 类型检查 + `serve` 全量 `npm run check` + `node scripts/check-ai-context.mjs`）。
   - 忽略仓库中的 `.DS_Store` 和 `web/src/assets/iconfont/demo_*` 残留文件，勿主动提交或无关清理。
3. **跨端与收工同步检查**：
   - 修改任何后端接口路径、请求参数、响应字段或错误码时，同步核对 `serve/src/modules/api-docs/catalog/`、`web/src/api/services/<domain>/{index.ts,types.ts}` 与 `docs/api-reference.md`；修改分类或路由结构时，同步核对 `sql/postgres/routes.sql` 与 `web/src/router/index.tsx` 的 `componentMap`。
   - 完成阶段性任务后，按 `.agents/skills/handoff-context/SKILL.md` 刷新 [docs/ai/HANDOFF.md](./docs/ai/HANDOFF.md) 并运行 `node scripts/check-ai-context.mjs`。
