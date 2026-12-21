# serve/CLAUDE.md

本文件为 Claude Code 在 `serve/` 后端子工程的薄入口垫片：

@../AGENTS.md
@AGENTS.md

## 后端当前基线速查

- **核心框架**：Node.js `>=20.19`（推荐 24）+ Koa 2 + Sequelize 6 + MySQL2 + Redis 5（结构化配置、按需 Pub/Sub）+ Pino + Joi + `node:test`。
- **错误与审计**：统一 12 个正交 `ErrorCode` + `AppError` 语义工厂；关键写/认证路由挂载 `auditLog` AOP 中间件（脱敏/截断/异步 Fail-Open 写 `operation_logs`）；超管路由 `/api/v1/admin/operation-logs`。
- **数据库规范**：10 张业务表 + `schema_migrations`；全部 64 位非自增雪花 ID（`string`）；全库禁用物理 `FOREIGN KEY`（模型 `constraints: false`，事务 `withTransaction` 显式级联）。
- **运维探针**：根路径 `GET /health`（存活）与 `GET /ready`（并行带超时探测 MySQL + Redis，返回 `latencyMs`）。
- **常用命令**：`npm run dev` | `npm run check`（0/0）| `npm test`（`node:test` **20/20**）| `npm run db:status` / `db:migrate` / `db:seed` / `db:reset`（生产硬禁 `db:reset`）。
- **Skills**：`serve/.agents/skills/{add-api-endpoint,add-db-migration}/SKILL.md`。
