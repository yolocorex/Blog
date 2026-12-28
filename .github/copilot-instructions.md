# GitHub Copilot Repository Instructions

本仓库为前后端分离企业级博客系统 `yolo-blog`（`web/` React 18 + TS `~5.8.3` + Vite 7 + Antd 5 + RTK；`serve/` Node.js 24 + NestJS 11 + TS `~5.8.3` + TypeORM + PostgreSQL 16 + Redis 5）。

## 单一数据源（SSOT）

- 根级规范与红线：[AGENTS.md](../AGENTS.md)
- 后端多人协同与高并发编码规范：[docs/backend-coding-standards.md](../docs/backend-coding-standards.md)
- 当前进度与待办：[docs/ai/HANDOFF.md](../docs/ai/HANDOFF.md)
- 静态全景与阅读索引：[docs/ai/PROJECT_CONTEXT.md](../docs/ai/PROJECT_CONTEXT.md)
- 架构决策与禁回滚项：[docs/ai/ARCHITECTURE_DECISIONS.md](../docs/ai/ARCHITECTURE_DECISIONS.md)
- 术语与 12 个正交错误码：[docs/ai/GLOSSARY.md](../docs/ai/GLOSSARY.md)
- 分端规范：[web/AGENTS.md](../web/AGENTS.md) / [serve/AGENTS.md](../serve/AGENTS.md)

## 核心约束

1. **零 Storage 认证**：严禁将任何 Token 存入 `localStorage` / `sessionStorage`；AccessToken 仅驻留内存 `web/src/api/http/tokenStore.ts`，RefreshToken 仅存 HttpOnly Cookie。
2. **雪花 ID**：全库 21 张业务表采用 64 位非自增 PostgreSQL `BIGINT`，全链路统一使用 `string`（`EntityId`）。
3. **逻辑外键与短事务**：禁用物理 `FOREIGN KEY`（`createForeignKeyConstraints: false`），`TransactionService.runInTransaction` 显式级联且严禁在事务内执行外部网络 I/O。
4. **默认安全与 12 个正交错误码**：全局 `JwtAuthGuard` 默认拦截（公开挂 `@Public()` / `@OptionalAuth()`）；统一 `AppError` 语义工厂与 `@AuditLog` AOP。
5. **代码质量与门禁**：禁裸 `any`、禁 `forwardRef`、补齐中文 TSDoc；改动后运行 `cd serve && npm run check && npm run build && npm test`、`cd web && npm run check && npm test`、`node scripts/check-ai-context.mjs`；严禁打印 `serve/.env` 明文或未经授权 `git commit`/`push`。
