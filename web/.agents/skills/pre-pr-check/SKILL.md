---
name: pre-pr-check
description: 提交或合并前端改动前的全链路质量门禁与回归自检（ESLint、TypeScript、Stylelint、Prettier、Vitest、生产构建与分包体积检查）。
---

# 前端提交前质量门禁（pre-pr-check）

在 `web/` 目录改动完成后、提请审查或交付前执行以下步骤。

## 1. 静态门禁与单元测试

在 `web/` 目录下执行：

```bash
npm run check
npm test
```

其中：
- `npm run check` 串行执行 `lint`（ESLint）+ `type-check`（`tsconfig.app.json` + `tsconfig.node.json` 严格检查）+ `lint:style`（Stylelint，已清零无豁免）+ `format:check`（Prettier），须 **0 error / 0 warning**；
- `npm test` 运行 Vitest（覆盖零 Storage `tokenStore`、HTTP 取消/缓存、纯函数动态路由、`useAdminTable`、主题引擎、操作日志页面），当前基线 **16/16 通过**。

若改动涉及 `web/` 构建配置、路由分包或依赖升级，额外执行：

```bash
npm run build
```

并确认 `dist/index.html` 中 `<link rel="modulepreload">` 未混入 `EChart`、`MarkdownEditor`、`highlight.js` 等懒加载重包（`vite/preload-helper` 必须固定于 `vendor-react`，见 `ADR-007`）。

## 2. 跨端与红线自查清单

- [ ] **零 Storage 认证**：无任何代码将 `token` / `accessToken` / `refreshToken` 写入 `localStorage` 或 `sessionStorage`。
- [ ] **雪花 ID 字符串化**：所有实体 ID 使用 `EntityId`（`string`），无 `Number(id)` / `parseInt(id)`。
- [ ] **API 契约同步**：新增/改动接口已核对 `VITE_API_BASE_URL=/yolo/api/v1`、后端 `serve/src/router/*.router.js` 与 `docs/api-reference.md`。
- [ ] **主题规范**：业务 SCSS 引用 CSS 变量（`src/theme/styles/`），无硬编码明暗色破坏暗色模式，未将 `::view-transition` / `:-webkit-autofill` 塞回 `global.scss`。
- [ ] **日志与清理**：无遗留调试 `console.log`（使用 `src/utils/logger.ts`）；未顺手改动或提交 `.DS_Store`、`web/src/assets/iconfont/demo_*`。

## 3. Git 钩子与上下文校验

- 仓库已接入 `web/.husky/` 三道双端钩子：`pre-commit`（`web` `lint-staged` + `serve` 暂存 `.js` 校验）、`commit-msg`（`commitlint`）、`pre-push`（`web` `type-check` + `serve` `npm run check` + `node scripts/check-ai-context.mjs`）。
- 阶段收尾在仓库根运行：
  ```bash
  node scripts/check-ai-context.mjs
  ```
- **禁止**未经用户明确要求执行 `git commit` / `git push`。
