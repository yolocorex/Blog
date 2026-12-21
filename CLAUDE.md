# CLAUDE.md

本文件为 Claude Code 根级薄入口垫片，所有事实与规范以单一数据源（SSOT）为准：

@AGENTS.md
@docs/ai/PROJECT_CONTEXT.md
@docs/ai/HANDOFF.md

## 六条最高优先级红线

1. **零 Storage 认证**：严禁将任何 Token 存入 `localStorage` / `sessionStorage`；AccessToken 仅存 `web/src/api/http/tokenStore.ts` 内存，RefreshToken 仅存 HttpOnly Cookie（`ADR-001`）。
2. **雪花 ID 全链路 `string`**：64 位非自增 `BIGINT UNSIGNED` 主键，前后端统一使用 `EntityId = string`，严禁 `Number(id)`（`ADR-002`）。
3. **逻辑外键**：全库禁用物理 `FOREIGN KEY`；Sequelize 设 `constraints: false`，Service 层 `withTransaction` 显式级联（`ADR-003`）。
4. **12 个正交错误码**：后端统一使用 `AppError` 语义工厂，禁新增零散 5 位 CRUD 错误码，禁泛化 `catch` 吞堆栈（`ADR-004`）。
5. **休眠边界与凭证安全**：`ENABLE_COMMENT_MODULE=false` 隔离的评论/通知/WS 属 Phase 7 休眠模块，勿臆测可用或顺手删改；严禁读取打印 `serve/.env` 明文或未经授权执行 `git commit` / `git push`。
6. **收工校验**：改动后运行对应端 `npm run check` / `npm test`，并按 `.agents/skills/handoff-context/SKILL.md` 刷新 [docs/ai/HANDOFF.md](./docs/ai/HANDOFF.md) 且通过 `node scripts/check-ai-context.mjs`。
