# yolo-blog Frontend (`web/`)

基于 **React 18 + TypeScript 5.8 + Vite 7 + Ant Design 5 + Redux Toolkit + Vitest** 的个人博客前端（含前台阅读端与后台管理端）。

## 快速启动

要求：`Node >= 20.19.0`（推荐 `24`，见 `.nvmrc`）、`npm >= 10.0.0`。

```bash
cd web
npm install
npm run dev
```

默认访问地址：`http://localhost:3000`。本地如需切换代理后端地址，可在 `web/.env.dev.local`（已被 `.gitignore` 忽略）中覆写：

```bash
DEV_PROXY_TARGET=http://localhost:8090
```

## 常用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` / `dev:test` / `dev:pre` | 跨平台启动 Vite 开发服务（`dev` 的 `predev` 自动清理挂起 `:3000` 进程） |
| `npm run clean:port` | 手动清理占用 `:3000` 的挂起开发进程（加 `-- --force-own` 强替本仓库实例） |
| `npm run check` | 全量静态门禁：ESLint + TypeScript + Stylelint + Prettier（0 error / 0 warning） |
| `npm run build` / `build:test` / `build:pre` | 静态门禁通过后执行生产/测试/预发构建 |
| `npm run preview` | 本地预览 `dist/` 构建产物 |
| `npm test` | 运行 Vitest 单元测试（`src/__tests__/`，当前 **39/39 通过**） |
| `npm run lint:fix` / `lint:style:fix` / `format` | 自动修复代码与样式格式 |

## 核心架构特性

- **零 Storage 双 Token 认证**：AccessToken 仅驻留内存闭包（`src/api/http/tokenStore.ts`），刷新依赖 `HttpOnly` Cookie + `POST /api/v1/auth/refresh` Single-Flight 合并刷新，跨标签页通过 `BroadcastChannel` 同步状态。
- **按需裁剪与懒加载**：首屏预加载 JS 约 `0.98 MB`（Gzip `~323 KB`）；`MarkdownEditor` 路由级懒加载；`EChart` 基于 `echarts/core` 按需注册；`hljs.ts` 按需注册 18 门高频代码语言。
- **独立主题引擎与暗色模式**：`src/theme/` 统一收口防 FOUC 内联脚本、三态 `light/dark/system`、历史 `{ isDark }` 迁移、跨标签 `storage` 同步、`480ms` View Transition 与 Ant Design 5 / MarkdownEditor / EChart 联动，配套 `<ThemeSwitcher />` 组件与 PC/平板/移动 3 档响应式适配。
- **统一站内信与通讯录中心（`/notify`）**：采用「前端壳层合一、后端领域解耦」策略，聚合互动通知（含好友申请/通过）、实时私聊（`DmPane`，**支持非好友自由私信**并展示关系徽章与一键加好友入口）、双向好友管理（`FriendsPane`，含备注名/收发申请/搜索添加，旧路由 `/friends` 自动重定向）与系统公告。
- **动态主题与交互规范**：`RouterContainer` 在 `<ConfigProvider>` 内挂载 Antd v5 `<App>`，全站确认框与提示统一经 `App.useApp()` 消费浅/暗主题与强调色（零静态 `Modal.confirm`）；`UserProfilePopover` 资料卡内存缓存按 `${viewerId}:${targetId}` 作用域隔离并支持变更主动失效。
- **后台通用范式与审计日志页**：`useAdminTable` + `useCrudModal` 统一收口分页、筛选、并发加载状态与增删改弹窗逻辑；内置超管专属 `OperationLogs` 操作审计日志查询/详情抽屉/归档清理页面。

## 目录结构

```text
web/
├── .env / .env.{dev,test,pre,pro}   # 多环境配置（VITE_API_BASE_URL=/yolo/api/v1）
├── public/                          # 静态资源（不经 Vite 打包）
├── src/
│   ├── __tests__/                   # Vitest 单元测试（tokenStore / http / router / hooks）
│   ├── api/
│   │   ├── http/                    # Axios 实例、内存 tokenStore、Single-Flight refresh、取消/缓存
│   │   └── services/                # 按业务域划分的 RESTful /api/v1 客户端与类型
│   ├── assets/                      # styles（mixins/markdown/global）、WebP 图片、图标
│   ├── components/                  # 公共组件（DynamicForm/EChart/MarkdownEditor/SmartImage/ThemeSwitcher/RouterContainer 等）
│   ├── config/                      # 环境变量收敛与运行时配置
│   ├── hooks/                       # useAdminTable / useCrudModal / useArticleInfiniteList / useTheme 等
│   ├── layout/                      # client 与 admin 双布局
│   ├── pages/                       # client（含 ArticleDetail 6 个子组件）与 admin（含 OperationLogs）业务页
│   ├── router/                      # 静态基座 + 纯函数动态路由 transformRoutes + RequireAuth
│   ├── store/                       # Redux Toolkit 会话级全局态（user/navigation/theme/loading/draft）
│   ├── theme/                       # 独立主题引擎（engine/storage/antdTheme/styles）
│   ├── types/                       # 全局与环境变量类型声明（EntityId = string）
│   └── utils/                       # logger / authBroadcast / hljs / 通用工具
├── eslint.config.js                 # ESLint 9（0 error / 0 warning）
├── stylelint.config.js              # Stylelint 16（0 error / 0 warning，无文件豁免）
├── vite.config.ts                   # /yolo 代理、分包策略与文本 gzip 压缩
└── vitest.config.ts                 # Vitest 测试配置
```

更多说明参见根文档 [docs/project-onboarding.md](../docs/project-onboarding.md)、完整接口文档 [docs/api-reference.md](../docs/api-reference.md) 与跨工具交接单 [docs/ai/HANDOFF.md](../docs/ai/HANDOFF.md)。
