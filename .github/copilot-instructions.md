# GitHub Copilot Repository Instructions

本仓库为前后端分离企业级博客系统 `yolo-blog`（`web/` React 18 + TS 5.8 + Vite 7 + Antd 5 + RTK；`serve/` Node.js 24 + Koa 2 + Sequelize 6 + MySQL + Redis 5）。

## 单一数据源（SSOT）

- 根级规范与红线：[AGENTS.md](../AGENTS.md)
- 当前进度与待办：[docs/ai/HANDOFF.md](../docs/ai/HANDOFF.md)
- 静态全景与阅读索引：[docs/ai/PROJECT_CONTEXT.md](../docs/ai/PROJECT_CONTEXT.md)
- 架构决策与禁回滚项：[docs/ai/ARCHITECTURE_DECISIONS.md](../docs/ai/ARCHITECTURE_DECISIONS.md)
- 术语与 12 个正交错误码：[docs/ai/GLOSSARY.md](../docs/ai/GLOSSARY.md)
- 分端规范：[web/AGENTS.md](../web/AGENTS.md) / [serve/AGENTS.md](../serve/AGENTS.md)

## 核心约束

1. **零 Storage 认证**：严禁将任何 Token 存入 `localStorage` / `sessionStorage`；AccessToken 仅驻留内存 `web/src/api/http/tokenStore.ts`，RefreshToken 仅存 HttpOnly Cookie。
2. **雪花 ID**：全库 64 位非自增 `BIGINT UNSIGNED`，全链路使用 `string`（前端 `EntityId`）。
3. **逻辑外键**：禁用物理 `FOREIGN KEY`；Sequelize `constraints: false`，Service `withTransaction` 显式级联。
4. **12 个正交错误码**：后端统一 `AppError` 工厂，禁零散 5 位 CRUD 码与吞堆栈 `catch`。
5. **休眠边界**：`ENABLE_COMMENT_MODULE=false` 隔离的评论/通知/WS 为 Phase 7，勿臆测可用或顺手删改。
6. **门禁验证**：`cd serve && npm run check && npm test`、`cd web && npm run check && npm test`、`node scripts/check-ai-context.mjs`；严禁打印 `serve/.env` 明文或未经授权 `git commit`/`push`。
