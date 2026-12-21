# web/CLAUDE.md

本文件为 Claude Code 在 `web/` 前端子工程的薄入口垫片：

@../AGENTS.md
@AGENTS.md

## 前端当前基线速查

- **API 与代理**：`VITE_API_BASE_URL=/yolo/api/v1`、`VITE_PROXY_PREFIX=/yolo`；Vite 仅剥离 `/yolo` 转发至 `:8090/api/v1/*`。
- **零 Storage 认证**：AccessToken 仅驻留内存 `src/api/http/tokenStore.ts`；刷新走 `src/api/http/refresh.ts`（Single-Flight）；多标签同步走 `src/utils/authBroadcast.ts`。
- **主题引擎**：独立模块 `src/theme/`（`index.html` 防 FOUC 脚本 + 三态 `light/dark/system` + 跨标签同步 + 480ms View Transition + Antd/MarkdownEditor/EChart 联动）。
- **核心能力**：全链路 `EntityId = string`；纯函数 `transformRoutes` + `fetchAppInit` 兜底重试；后台通用 `useAdminTable` / `useCrudModal`；已落地 `OperationLogs` 审计日志页（超管专属）。
- **构建优化**：Vite `manualChunks` 固定 `vite/preload-helper` 至 `vendor-react`，禁将懒加载重包写入首屏静态 chunk（见 [ADR-007](../docs/ai/ARCHITECTURE_DECISIONS.md#adr-007vite-分包固定-preload-helper-至-vendor-react)）。
- **常用命令**：`npm run dev` | `npm run check`（0/0）| `npm test`（Vitest **16/16**）| `npm run build`。
- **Skills**：`web/.agents/skills/{add-api-service,scaffold-page,add-rtk-slice,pre-pr-check}/SKILL.md`。
