# CLAUDE.md

本文件为 Claude Code 根级薄入口垫片，所有事实与规范以单一数据源（SSOT）为准：

@AGENTS.md
@docs/ai/PROJECT_CONTEXT.md
@docs/ai/HANDOFF.md

## 六条最高优先级红线

1. **零 Storage 认证**：严禁将任何 Token 存入 `localStorage` / `sessionStorage`；AccessToken 仅存 `web/src/api/http/tokenStore.ts` 内存，RefreshToken 仅存 HttpOnly Cookie（`ADR-001`）。
2. **雪花 ID 全链路 `string`**：64 位非自增 PostgreSQL `BIGINT` 主键，前后端统一使用 `EntityId = string`，严禁 `Number(id)`（`ADR-002`）。
3. **逻辑外键与短事务**：全库禁用物理 `FOREIGN KEY`（`createForeignKeyConstraints: false`），跨表清理在 `TransactionService.runInTransaction` 内显式执行，严禁事务内慢网络 I/O（`ADR-003`）。
4. **12 个正交错误码与 Default-Deny**：后端统一 `AppError` 语义工厂与默认拒绝 `JwtAuthGuard`（公开端点显式标 `@Public()` / `@OptionalAuth()`），禁新增零散 5 位错误码（`ADR-004` / `ADR-010`）。
5. **代码质量与安全**：后端纯 TypeScript `~5.8.3` 禁裸 `any`、禁 `forwardRef`、补齐中文 TSDoc（见 [docs/backend-coding-standards.md](./docs/backend-coding-standards.md)）；严禁打印 `serve/.env` 明文或未经授权执行 `git commit` / `git push`。
6. **收工校验**：改动后运行对应端 `npm run check` / `npm test`，刷新 [docs/ai/HANDOFF.md](./docs/ai/HANDOFF.md) 并通过 `node scripts/check-ai-context.mjs`。
