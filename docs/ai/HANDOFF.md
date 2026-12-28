# 跨工具开发交接单（HANDOFF）

> **维护规则**：本文件只保留**最新快照**（原地覆盖刷新，不无限追加流水账）。静态全景见 [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md)，决策红线见 [ARCHITECTURE_DECISIONS.md](./ARCHITECTURE_DECISIONS.md)，后端多人协同规范见 [backend-coding-standards.md](../backend-coding-standards.md)。

## 1. 当前快照

- **更新时间**：`2026-12-28`
- **当前分支**：`main`
- **工作区状态**：**后端 NestJS 11 + TypeScript 5.8.3 + PostgreSQL 16 全量重构、重构前后 119 路由/17 模块功能逐行对齐补全、历史异构框架与旧版数据库脚本全仓净空及前端头像上传超时修复均已完成，当前处于未提交（uncommitted）状态**。在执行任何 Git 写操作前，必须先经用户明确确认；严禁自行 `git reset` / `git checkout` / `git commit`。
- **最近验证基线**：
  - **后端 `serve/`**：
    - `find serve/src serve/tests serve/scripts -name "*.js"`：**0 遗留 JS 文件**；已废弃的旧版异构数据库迁移与种子归档目录已物理移除，全仓 100% 纯 NestJS + TypeScript `~5.8.3` + PostgreSQL 16
    - `npm run check`（Type-Aware ESLint 9 + `tsc --noEmit` + Prettier）：**0 error / 0 warning**
    - `npm run build`（`nest build` 产出 `serve/dist/` 含 `.d.ts` 与 `.js.map`）：**通过**
    - `npm test`（`tsc -p tsconfig.spec.json` + `node:test`，完整保留 `emitDecoratorMetadata`）：**23 个套件 / 73 项单元与架构集成测试全部通过（73/73）**
  - **前端 `web/`**：`npm run check`（**0 error / 0 warning**）、`npm run build` 与 `npm test`（**12 个文件 / 39 项 Vitest 单测全部通过**）
  - **前后端双端实机联调（Vite `/yolo` 代理 + NestJS + PostgreSQL 16 + Redis 5 + 原生 `ws`）**：
    - `db:migrate`（21 张业务表 + 索引 + 触发器）与 `db:seed`（10 份幂等种子）全部就绪；
    - 穿透前端 Vite Dev Proxy（`/yolo/api/v1/*` → `:8090/api/v1/*`）实测 `/ready`（PG `3ms` / Redis `3ms`）、`/app/init`（9 条公开路由）、`/auth/public-key`（RSA-OAEP-256）、`/articles` 游标流、`/articles/:id`（AES-256-GCM 密文信封）、`/dicts`（Single-Flight 缓存）、`/announcements/active`、Default-Deny `40100` 拦截、原生 WebSocket `/ws` 握手心跳及 `SIGTERM` 优雅停机全部通过！
  - **上下文与文档门禁**：`node scripts/check-ai-context.mjs` **31/31 份文件全部合规**（含根 `README.md`、`docs/project-onboarding.md`、`docs/backend-coding-standards.md`、`docs/api-reference.md`、`docs/features/article-view-count.md`）。

## 2. 已完成核心里程碑

1. **后端全面重构为 NestJS 11 + TypeScript 5.8.3 + TypeORM + PostgreSQL 16（`ADR-010`）**：
   - **架构与模块解耦**：重构全部 17 个业务模块与横切底座（`config` / `common` / `database` / `infra` / `realtime` / `modules`），拆分超长单文件（`auth-user` 三控制器、`dashboard.metrics.ts`、`api-docs/catalog/*.catalog.ts`），引入事务后异步 `DomainEventBus` 彻底消除循环依赖（全仓零 `forwardRef`）。
   - **高并发与安全加固**：落地 `CacheService.getOrSet`（进程内 **Single-Flight 并发回源合并** + TTL 抖动 + 空值哨兵 + Fail-Open 降级）、**Redis Lua 单 RTT 原子限流**、`JwtAuthGuard` 默认拒绝（Default-Deny）+ Redis `MGET` 单次 RTT 会话核验、`ValidationPipe` `whitelist: true` 防越权参数污染、`SnowflakeIdPipe` 类级/实例级双模式 DI 兼容、`AppError` `50300` 就绪探针状态码精准推导、PostgreSQL `statement_timeout` 慢查询熔断、行内原子计数 `GREATEST(col - 1, 0)`、`ROW_NUMBER()` 窗口函数子评预览，以及“事务内零外部网络 I/O”短事务铁律。
   - **全仓工程文档、功能对齐复核与旧栈零残留闭环**：新建 [docs/backend-coding-standards.md](../backend-coding-standards.md)，全量升级根 [README.md](../../README.md)、[docs/project-onboarding.md](../project-onboarding.md)、[docs/api-reference.md](../api-reference.md) 与 [docs/features/article-view-count.md](../features/article-view-count.md)；逐行核验 119 条 HTTP 路由与 72 项 API 目录，补全 WS 主动登出 vs 凭证重放全端踢线、PG `ON CONFLICT DO NOTHING` + `RETURNING` 并发精准计数、Multipart 临时文件 `finalize` 兜底回收、审计日志上传文件路径脱敏、`prune` Body/Query 双兼容、前端头像上传 30s 超时与超管看板 PostgreSQL 探针文案，并物理移除全部废弃历史数据库目录及脚本旧栈规则。
2. **前期全栈企业级能力基线（Phase 1~7）**：零 Storage 双 Token + Rotation + `40102` 防重放、RSA-OAEP-256 密码传输加密、阶梯式防暴破账户锁定、文章正文动态 AES-256-GCM 传输信封、全库 64 位雪花 ID（`EntityId = string`）、12 个正交 `ErrorCode`、声明式 AOP 操作审计日志、RBAC 三级动态路由树、数据字典、在线 API 文档、两级图片评论、站内信、一对一私聊、系统公告与 Apple HIG 双端主题体系。

## 3. 优先级 Next Actions（下一步待办）

1. **【P0】经用户明确授权后按主题拆分规范化 Git 提交**：
   - 建议按 `refactor(serve): migrate backend to NestJS 11 + TypeScript 5.8 + PostgreSQL 16`、`docs: add enterprise backend coding standards and upgrade fullstack docs` 等 Conventional Commits 分批提交（跳过 `.DS_Store` 和 `web/src/assets/iconfont/demo_*`）。
2. **【P1】日常双端联调与业务演进**：
   - 终端 1：`cd serve && npm run dev`（`:8090`）；终端 2：`cd web && npm run dev`（`:3000`）；
   - 后续如需扩展高吞吐异步任务（如大规模定时公告或异步邮件重投队列），可基于现有 Redis 引入 BullMQ 模块。

## 4. 一键复制：切换 AI 软件开场提示词

```text
请先按顺序阅读本仓库的：
1. AGENTS.md
2. docs/ai/HANDOFF.md
3. docs/ai/PROJECT_CONTEXT.md
4. docs/backend-coding-standards.md（涉及后端改动时必读）

请先用不超过 6 行复述：当前技术栈（React 18 + TS 5.8.3 / NestJS 11 + TS 5.8.3 + PostgreSQL 16）、工作区未提交现状、核心不可违反红线（零 Storage / 雪花 ID string / 逻辑外键与短事务 / 12 码 / Default-Deny 鉴权），以及下一步待办；然后等待我确认具体任务。
```
