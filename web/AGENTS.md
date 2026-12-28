# web/AGENTS.md

本文件为前端（`web/`）专属协作规则，补充根级 [AGENTS.md](../AGENTS.md)。同目录另有 [CLAUDE.md](./CLAUDE.md)，编辑代码时以 `web/src/` 实际源码与本文件为准。

## 工程基线与跨平台命令

- **运行时与包管理**：`Node >= 20.19.0`（推荐 `24`，见 [.nvmrc](./.nvmrc)）、统一使用 `npm >= 10.0.0`（基于 `package-lock.json`），**禁止混用 `pnpm`/`yarn`**；所有脚本必须兼容 **Windows（PowerShell/CMD）与 macOS**，严禁引入 Unix 专属命令（`lsof`、`xargs`、`kill`、`rm -rf`、`${VAR:-default}`）。
- **技术栈**：React 18 + TypeScript ~5.8（严格模式）+ Vite 7 + React Router 6 + Redux Toolkit + Ant Design 5（含原生 `darkAlgorithm`）+ Axios + SCSS + 按需裁剪 `echarts/core` + 按需裁剪 `highlight.js`（18 门高频语言）+ Markdown 双引擎（编辑 `md-editor-rt` 懒加载 / 阅读 `react-markdown` + `rehype-sanitize`）+ Vitest。
- **路径别名**：`@/*` → `./src/*`（`vite.config.ts` 使用 `fileURLToPath` + `tsconfig.app.json` + `vitest.config.ts` 三处配置）。
- **多环境配置体系**：
  - 环境变量文件：`.env` → `.env.{dev,test,pre,pro}` → `.env.local` → `.env.{mode}.local`（所有 `*.local` 与密钥文件严格被 `.gitignore` 忽略，**严禁提交真实密钥**）。
  - 关键变量：`VITE_API_BASE_URL=/yolo/api/v1`、`VITE_PROXY_PREFIX=/yolo`；本地联调覆写后端地址在 `web/.env.dev.local` 中覆盖 `DEV_PROXY_TARGET`。类型声明集中于 [src/types/env.d.ts](./src/types/env.d.ts)，运行时配置统一经 [src/config/index.ts](./src/config/index.ts) 收敛导出。
- **常用命令（在 `web/` 下执行）**：

| 用途 | 命令 | 说明 |
| --- | --- | --- |
| 启动开发服务 | `npm run dev` / `dev:test` / `dev:pre` | 跨平台执行 `vite --mode <env>`（端口 `3000`） |
| 门禁构建打包 | `npm run build` / `build:test` / `build:pre` | 依次执行 `lint` → `type-check` → `lint:style` → `vite build --mode <env>` |
| 预览构建产物 | `npm run preview` / `preview:test` / `preview:pre` | 预览对应环境 `dist/` 产物 |
| 全量静态门禁（必跑） | `npm run check` | 依次执行 `lint` → `type-check` → `lint:style` → `format:check`（须 **0 error / 0 warning**） |
| 单元测试（必跑） | `npm test` | 运行 Vitest（`src/__tests__/`），验证 `tokenStore`、HTTP、路由、Hooks |
| 单项校验 / 修复 | `npm run lint` / `lint:fix`、`type-check`、`lint:style` / `lint:style:fix`、`format` / `format:check` | 分别对应 ESLint 9、双 tsconfig、Stylelint 16、Prettier 3 |

## 目录职责速览

- `src/main.tsx` → `src/components/RouterContainer/index.tsx`：实际根组件，挂载 Antd `ConfigProvider`（经 `src/theme/antdTheme.ts` 像素级对齐明暗令牌）、监听多标签认证与主题同步、触发 `fetchAppInit` 与失败重试兜底。
- `src/theme/`：独立企业级主题模块（`types.ts`、`constants.ts`、`storage.ts`、`engine.ts`、`antdTheme.ts` 与 `styles/{index,_light,_dark,_transition,_autofill}.scss`），配合 `index.html` 防 FOUC 脚本支持 `light` / `dark` / `system` 三态、原生 `color-scheme`、跨标签同步以及 Antd / `MarkdownEditor` / `EChart` 暗色联动。
- `src/router/index.tsx`：静态基座（`/`、`article/:id`）+ `componentMap`（懒加载页）+ 纯函数无副作用 `transformRoutes` + 后台 `RequireAuth`（校验 `username && (role === 1 || role === 2)`）。
- `src/api/http/`：
  - `tokenStore.ts`：内存闭包持有 AccessToken（**零 Storage 落盘**）。
  - `refresh.ts`：Single-Flight 并发 401 合并刷新与启动静默续期（调用 `POST /auth/refresh`）。
  - `index.ts` / `request.ts` / `cancel.ts` / `cache.ts`：Axios 实例、拦截器、业务码解包、请求去重与路由切换取消（自动清理已完成请求）。
- `src/api/services/<domain>/`：每域由 `index.ts` + `types.ts` 组成，所有资源 ID 统一使用 `EntityId`（`string`）；另配 `src/api/websocket/` 承接评论、私信、通知与公告实时推送。
- `src/store/`：仅存会话级全局态（`loading`、`theme`（slice 名 `config`，挂载键 `state.theme`）、`userInfo`、`navigation`、`draft`）；**禁止把服务端列表/详情数据塞进 Redux**。
- `src/hooks/`：通用 Hook（`useAdminTable`、`useCrudModal`、`useArticleInfiniteList`、`useArticleViewReport`、`useHeaderScroll`、`useIntersectionObserver`、`useLocalLoading`、`useTheme`）。
- `src/components/`：跨页复用组件（含 `ThemeSwitcher/`、`DynamicForm/`、`EChart/`、`MarkdownEditor/`、`AuthModal/`、`SearchModal/`、`SmartImage/` 等）。
- `src/pages/client/` & `src/pages/admin/`：页面级子组件就地建 `components/` 子目录（如 `ArticleDetail/components/` 拆分为 6 个纯子组件）。
- `src/assets/styles/`：`global.scss`（仅引入 `src/theme/styles` 与基础布局样式）、`mixins.scss`（3 档响应式断点）、`markdown.scss`、`client.scss`、`admin.scss`。
- `src/utils/`：`logger.ts`（按环境收敛日志输出）、`authBroadcast.ts`（`BroadcastChannel` 跨标签认证同步）、`hljs.ts`（18 门按需语言包）、`index.ts`。
- `src/__tests__/`：Vitest 单元测试套件。

## 编码、样式、性能与安全红线

1. **TypeScript 严格规范（`tsconfig.app.json`）**：
   - 启用 `target: ES2020`、`strict`、`noImplicitAny`、`strictNullChecks`、`noUncheckedIndexedAccess`、`allowJs: false`、`noUnusedLocals`、`noUnusedParameters`、`verbatimModuleSyntax`、`erasableSyntaxOnly`。
   - **纯类型导入强制 `import type { ... }`**；全仓保持零显式 `any`；所有后端实体 ID 统一定义为 `EntityId`（`string`）。
2. **ESLint 9 + Stylelint 16 + Prettier 3（全仓 0 error / 0 warning）**：
   - 严禁在业务代码中直接使用 `console.*`，日志统一走 `@/utils/logger`。
   - `stylelint.config.js` 已移除全部历史全局文件豁免，全仓样式严格执行 `stylelint-config-recess-order`、`selector-max-id: 0`、`max-nesting-depth: 4`；颜色/阴影/圆角统一引用 `src/theme/styles/` 中的 `var(--yolo-*)` 语义令牌；新组件私有样式优先使用 CSS Modules `*.module.scss`。
   - Prettier：2 空格、LF、单引号、分号、`printWidth: 100`、`trailingComma: none`、`arrowParens: always`。
3. **网络请求、图表与分包规范**：
   - 统一经 `@/api/http` 调用 `http.get/post/put/delete/patch`，**禁止直接 `import axios`**；严禁向 `localStorage`/`sessionStorage` 写入任何认证 Token。
   - `config.ignoreLoading` 默认 `true`，需要全局遮罩的写操作显式传 `false`；上传/导入/导出类接口传 `timeout: 30000`；`DELETE` 传 body 设 `useBodyForDelete: true`；上报类接口设 `autoCancelRequests: false`。
   - 图表统一复用 `@/components/EChart`（`echarts/core` 按需注册），代码高亮统一复用 `@/utils/hljs`，富文本编辑器保持懒加载；**切勿在 `vite.config.ts` 中将懒加载重依赖强行放入 `manualChunks`**（避免 Rollup 将 `vite/preload-helper` 放入重 chunk 导致首屏预加载膨胀）。
   - 后台 CRUD 列表与弹窗优先复用 `useAdminTable` + `useCrudModal`。
4. **安全、防越权与响应式硬约束**：
   - Markdown 渲染必须保持 `rehypeRaw` + `rehypeSanitize` 组合防 XSS；严禁引入未消毒的 `dangerouslySetInnerHTML`。
   - 前端路由守卫与角色判断仅作 UX 引导，不得充当安全边界。
   - 所有新增/改造页面与组件必须兼容 **PC（>=1200px）、平板（768px~1199px）、移动端（<768px）**（复用 `mixins.scss` 断点），无横向溢出，移动端触控热区 `>=44px`，实验性 API（如 `document.startViewTransition`）须做能力降级判断。

## 工作流 Skills 索引（`web/.agents/skills/`）

遇到对应高频前端任务时，按需读取并执行以下本地 Skill：
- 交付前全套质量与安全自检：`web/.agents/skills/pre-pr-check/SKILL.md`
- 新增/扩展业务 API 模块与类型：`web/.agents/skills/add-api-service/SKILL.md`
- 新建前台/后台页面与路由注册：`web/.agents/skills/scaffold-page/SKILL.md`
- 新增 Redux Toolkit 全局状态切片：`web/.agents/skills/add-rtk-slice/SKILL.md`

## 实时模块与预留说明

- `src/api/websocket/`、`src/api/services/{comment,notification,dm,announcement,role,route,dict,siteSetting,apiDocs}/` 及前台 `Notify`、`Dm` 等社交与 RBAC 模块均已正式上线并与 NestJS 后端全量对接；`src/pages/client/LifeNotes/` 保留为生活随笔占位页。
