# serve/CLAUDE.md

本文件为 Claude Code 在 `serve/` 后端子工程的薄入口垫片：

@../AGENTS.md
@AGENTS.md

## 后端当前基线速查

- **核心框架**：Node.js `>=20.19`（推荐 24）+ NestJS 11 + TypeScript `~5.8.3` + TypeORM (`pg`) + PostgreSQL 16 + Redis 5 + Pino + `class-validator` + `node:test`。
- **安全与审计**：默认拒绝 `JwtAuthGuard` + `RbacGuard` + Redis Lua `RateLimitGuard`；统一 12 个正交 `ErrorCode` + `AppError` 语义工厂；`@AuditLog` AOP 拦截器脱敏并异步 Fail-Open 写 `operation_logs`。
- **高并发与数据库**：21 张业务表 + `schema_migrations`；全部 64 位非自增雪花 ID（`EntityId = string`）；禁用物理外键（`createForeignKeyConstraints: false`，`TransactionService` 短事务显式级联）；`CacheService` Single-Flight 热点防击穿；`DomainEventBus` 事务后解耦通知与 WS。
- **运维探针**：根路径 `GET /health`（存活）与 `GET /ready`（并行带超时探测 PostgreSQL + Redis，返回 `latencyMs`）。
- **常用命令**：`npm run dev` | `npm run check`（0/0）| `npm run build` | `npm test`（**54/54**）| `npm run db:status` / `db:migrate` / `db:seed` / `db:reset`。
- **编码规范与 Skills**：[docs/backend-coding-standards.md](../docs/backend-coding-standards.md)、`serve/.agents/skills/{add-api-endpoint,add-db-migration}/SKILL.md`。
