# Blog 项目上手指南（Onboarding Guide）

> 本文档面向接手或首次阅读 `yolo-blog` 仓库的开发者，所有内容均基于当前仓库源码、企业级改造后的架构与 `serve/migrations/`、`sql/blog/` 脚本核实整理。完整接口契约请参阅 [docs/api-reference.md](./api-reference.md)。

---

## 1. 项目全景与架构

这是一个前后端分离的企业级个人博客系统（`yolo-blog`），支持**前台阅读与互动**（首页/分类游标浏览、全局搜索、文章详情与防 XSS 渲染、阅读量去重上报、收藏、个人中心、登录注册）和**后台内容管理**（数据看板、文章发布/导入导出、分类管理与动态路由联动、标签管理、用户管理）。

### 1.1 系统拓扑与请求流

```mermaid
flowchart LR
  Browser["浏览器 SPA (web/, :3000)"]
  ViteProxy["Vite Dev Proxy (/yolo -> :8090, 仅去 /yolo)"]
  Koa["Koa2 RESTful /api/v1 服务 (serve/, :8090)"]
  MySQL["MySQL (Sequelize ORM, 10 张业务表 + schema_migrations, 雪花 ID + 逻辑外键)"]
  Redis["Redis 5 (结构化配置/会话族/限流/验证码)"]
  GitHub["GitHub 仓库 + jsDelivr CDN (图床)"]
  SMTP["QQ SMTP (验证码邮件)"]

  Browser -->|"HTTP /yolo/api/v1/*"| ViteProxy
  ViteProxy -->|"HTTP /api/v1/*"| Koa
  Koa --> MySQL
  Koa --> Redis
  Koa -->|"头像/封面/MD配图上传"| GitHub
  Koa -->|"注册/重置/换绑验证码"| SMTP
```

### 1.2 核心设计特征

1. **零 Storage 双 Token + Refresh Rotation 认证体系**：
   - 前端**严禁向 `localStorage` / `sessionStorage` 写入任何 Token**；AccessToken 仅保存在闭包内存（`web/src/api/http/tokenStore.ts`）。
   - RefreshToken 仅存于 `HttpOnly; SameSite=Lax; Path=/` Cookie（`refresh_token`），并在 Redis 维护会话族与已使用标记；前端刷新页面或遭遇 `401` 时通过 Single-Flight 合并调用 `POST /api/v1/auth/refresh` 完成单次轮换，检测到旧 RefreshToken 重放即自动吊销整条会话族；多标签页通过 `BroadcastChannel` 同步认证态。
2. **非自增 64 位雪花 ID 与全库逻辑外键（全链路 `string`）**：
   - 全库 10 张业务表主键及逻辑外键均采用 `BIGINT UNSIGNED` 非自增 64 位雪花 ID（`serve/src/common/idGenerator.js`），消除自增主键遍历与数据量泄露风险；接口与前端全链路以 `string`（`EntityId`）传输，规避 JS 浮点精度丢失。
   - **全库禁用物理 `FOREIGN KEY`**：保留对应二级索引，Sequelize 关联统一 `constraints: false`，跨表清理/置空在 Service `withTransaction` 事务内显式执行。
3. **后端驱动的动态路由**：
   - 前端仅保留 `/`（首页）和 `/article/:id`（详情）两个静态基座路由。应用启动、登录、登出或分类变动时调用 `GET /api/v1/app/init`，由后端按角色（`1`~`4`）下发 `routes`，前端经纯函数 `transformRoutes` 构建动态路由树。
4. **企业级可观测与高可用基座**：
   - 后端内置 `X-Request-Id` 链路追踪、`pino` 结构化脱敏日志、安全响应头、Redis 通用限流、`/health` & `/ready` 探针、Joi 启动配置强校验以及 `SIGTERM`/`SIGINT` 优雅停机。
5. **模块边界说明（Phase 7 预留）**：
   - **主链路已完备**：认证与安全会话、文章浏览/搜索/阅读量上报/收藏、个人资料维护、后台看板/文章/分类/标签/用户全量 CRUD、前后端单元测试与全套静态门禁。
   - **休眠预留模块**：评论与通知模块当前通过 `ENABLE_COMMENT_MODULE=false` 隔离关闭（前端 `services/comment/` 为空、`websocket/` 未接入、`Notify` 与 `LifeNotes` 为占位页；后端 `comment.*` / `notification.service.js` / `socket.js` 留待 Phase 7 重构）。

---

## 2. 技术栈与工程基线

| 维度 | 前端 (`web/`) | 后端 (`serve/`) |
|---|---|---|
| 运行时 / 语言 | React `^18.2` + TypeScript `~5.8`（`strict: true`） | Node.js `>=20.19`（推荐 `24`，CommonJS） |
| 核心框架 | Vite `^7.0` + React Router `^6.14` | Koa `^2.16` + koa-router `^13.0` + koa-body `^6.0` |
| 状态 / 数据 | Redux Toolkit `^2.9` + Axios `^1.10` | Sequelize `^6.37` + mysql2 `^3.14` + redis `^5.8` |
| UI / 动效 / 图表 | Ant Design `^5.26`（`darkAlgorithm`）+ Motion `^12.23` + 按需 `echarts/core` | — |
| Markdown | 编辑：懒加载 `md-editor-rt`；阅读：`react-markdown` + `rehype-sanitize` + 18 门按需 `hljs` | 解析导入 `.md`（剥离 front-matter）、`archiver` 打包导出 `.zip` |
| 鉴权与校验 | 内存 `tokenStore` + Single-Flight `refresh` + `BroadcastChannel` + `RequireAuth` | `jsonwebtoken` + `bcryptjs` + `joi` + Redis Rotation 会话族 |
| 样式 / 日志 / 规范 | 独立 `src/theme/` 模块（防 FOUC + 三态 + 跨标签同步 + Antd/Editor/EChart 暗色对齐）+ ESLint 9 + Stylelint 16 + Prettier 3（全 0/0） | `pino` 结构化脱敏日志 + `operation_logs` AOP 操作审计日志 + 12 个正交 `ErrorCode` + ESLint 9 + Prettier 3（全 0/0） |
| 测试与 Git 钩子 | Vitest（`npm test`，16/16）+ 双端 Husky（`pre-commit`/`commit-msg`/`pre-push`） | Node 原生 `node:test`（`npm test`，20/20）+ 双端 Husky 校验 + AI 上下文校验 |

---

## 3. 仓库目录结构

```text
Blog/
├── README.md                           # 仓库简述与演示截图
├── AGENTS.md                           # 根级 AI 协作规则
├── docs/
│   ├── project-onboarding.md           # 本文档（项目上手指南）
│   ├── api-reference.md                # 完整分类 RESTful /api/v1 接口文档
│   ├── ai/                             # 跨工具 AI 上下文 SSOT（PROJECT_CONTEXT / ADR / GLOSSARY / HANDOFF）
│   └── features/article-view-count.md  # 阅读量上报 feature 设计文档
├── scripts/check-ai-context.mjs        # 跨平台 AI 上下文防腐蚀校验门禁
├── sql/blog/                           # 9 份初始 INSERT 种子脚本（含空表占位）
├── serve/                              # Koa2 企业级后端服务（默认 :8090）
│   ├── AGENTS.md / CLAUDE.md / README.md
│   ├── .env.example                    # 环境变量模板
│   ├── scripts/db.js                   # 零依赖迁移 CLI（schema_migrations + SHA-256 校验）
│   ├── migrations/                     # 生产 DDL 迁移脚本（雪花 ID + 逻辑外键 + ROW_FORMAT=DYNAMIC）
│   ├── tests/                          # node:test 单元测试（20/20）
│   └── src/
│       ├── main.js                     # 入口：Joi 环境校验、Redis/DB 初始化、优雅停机
│       ├── app/                        # app.js（Koa 装配）、errHandler.js、socket.js
│       ├── config/                     # index.js（Joi 强校验分组配置）、config.default.js
│       ├── common/                     # AppError / idGenerator / logger / pagination / response / transaction / withTimeout
│       ├── infra/                      # authToken / storage / mail 外部依赖适配器
│       ├── constant/                   # err.type.js（12 个正交 ErrorCode）、schema.js
│       ├── validators/                 # 按业务域拆分的 Joi 校验规则
│       ├── db/                         # sequelize.js（连接池加固）、redis.js（redis@5 结构化配置 + 按需 Pub/Sub）
│       ├── middleware/                 # requestId / securityHeaders / errorCatch / rateLimit / auth / upload / operationLog 等
│       ├── model/                      # index.js 自动加载 10 张表 Sequelize 模型（constraints: false）
│       ├── router/                     # health.router（/health & /ready 并行超时探测）+ /api/v1/* 全部业务路由
│       ├── controller/                 # 入参拆解、ctx.ok 响应、临时文件清理
│       ├── service/                    # 领域服务与 withTransaction 显式级联事务
│       └── utils/index.js              # Markdown 解析与公共工具
└── web/                                # React + Vite 前端 SPA（默认 :3000）
    ├── AGENTS.md / CLAUDE.md / README.md
    ├── .husky/                         # 双端 Git 钩子（pre-commit / commit-msg / pre-push）
    ├── vite.config.ts                  # /yolo 代理、@ 别名、精简分包与文本 gzip 压缩
    ├── vitest.config.ts                # Vitest 单元测试配置
    └── src/
        ├── __tests__/                  # Vitest 单元测试（16/16）
        ├── main.tsx                    # 入口：Redux Provider + RouterContainer
        ├── config/index.ts             # 环境变量收敛（VITE_API_BASE_URL=/yolo/api/v1）
        ├── theme/                      # 独立主题引擎（防 FOUC + 三态 + 跨标签同步 + Antd/Editor/EChart 联动）
        ├── router/index.tsx            # 静态基座 + 纯函数 transformRoutes + RequireAuth
        ├── api/                        # http（内存 tokenStore/Single-Flight refresh/取消/缓存）、services（/api/v1）
        ├── store/                      # RTK（loading/theme/userInfo/navigation/draft）
        ├── layout/                     # client（三栏/单栏自适应）、admin（支持亮暗主题）
        ├── pages/                      # client（ArticleDetail 拆 6 子组件）+ admin（含 OperationLogs 审计日志页）
        ├── components/                 # 公共组件（DynamicForm / EChart / MarkdownEditor / SmartImage / ThemeSwitcher 等）
        ├── hooks/                      # 通用 Hook（useAdminTable / useCrudModal / useArticleInfiniteList 等）
        ├── assets/                     # styles（mixins / markdown / global）、WebP 静态图
        ├── types/                      # env.d.ts / global.d.ts / app/common.d.ts（EntityId = string）
        └── utils/                      # logger / authBroadcast / hljs / index
```

---

## 4. 数据模型概览

全部 10 张业务表（含 `operation_logs`，另有 `schema_migrations` 版本追踪表）统一采用 **64 位雪花 ID（`BIGINT UNSIGNED`，非自增）**、**逻辑外键（全库禁物理 FK，模型 `constraints: false`）** 与 **`ROW_FORMAT=DYNAMIC`**，后端 `serve/src/db/sequelize.js` 默认启用 `underscored: true`、`timestamps: true`、`paranoid: true`（硬删除表显式设 `paranoid: false`），并针对高频列表、游标分页、后台管理、审计检索与统计聚合配置了复合与覆盖索引（含 `idx_articles_status_created`、`idx_routes_parent_id`、`idx_comments_user_id`、`idx_notifications_{article,comment}`，完整 DDL 见 `serve/migrations/`）。

```mermaid
erDiagram
  users ||--o{ articles : "writes (SET NULL)"
  categories ||--o{ articles : "classifies (SET NULL)"
  articles ||--o{ article_tags : "tagged"
  tags ||--o{ article_tags : "tagged"
  users ||--o{ favorites : "bookmarks"
  articles ||--o{ favorites : "bookmarked"
  articles ||--o{ comments : "has"
  users ||--o{ comments : "authors (SET NULL)"
  users ||--o{ notifications : "sends / receives"
  articles ||--o{ notifications : "references"
  comments ||--o{ notifications : "references"
  categories ||--o{ routes : "category_id"
  routes ||--o{ routes : "parent_id"
```

| 物理表 | 软删除 | 主键与关键扩展字段 |
|---|---|---|
| `users` | 是 (`deleted_at`) | 雪花 `id`、`username`(UQ)、`email`(UQ)、`password`(bcrypt)、`avatar`、`role`(`1`/`2`/`3`)、`banned`、`last_login_at`、`last_login_ip`、`token_version` |
| `articles` | 是 (`deleted_at`) | 雪花 `id`、`user_id`、`category_id`、`title`、`summary`、`content`(MEDIUMTEXT)、`cover_image`、`status`(`draft`/`published`/`archived`)、`is_pinned`、`published_at`、`view_count`、`favorite_count`、`comment_count` |
| `categories` | 否 | 雪花 `id`、`name`(UQ)、`slug`(UQ)、`icon`、`sort_order`；事务内经 `routes.category_id` 联动前台分类路由 |
| `tags` | 否 | 雪花 `id`、`name`(UQ)、`slug`、`color`、`is_builtin` |
| `article_tags` | 否 | 复合主键 `(article_id, tag_id)` + 反查索引 `(tag_id, article_id)` |
| `favorites` | 否 | 雪花 `id` + 联合唯一索引 `(user_id, article_id)` + 列表覆盖索引 `(user_id, created_at, id)` |
| `routes` | 否 | 雪花 `id`、`path`(UQ)、`name`(UQ)、`component`、`meta`(JSON)、`role`(`1`~`4`)、`parent_id`、`category_id`、`sort_order`、`is_enabled` |
| `comments` | 是 | 雪花 `id`、`level`、`root_comment_id`、`reply_to_user_id`、`is_top`（Phase 7 启用） |
| `notifications` | 是 | 雪花 `id`、`from_user_id`、`to_user_id`、`type`、`is_read`（Phase 7 启用） |
| `operation_logs` | 否 | 雪花 `id`、`request_id`、`operator_id`/`operator_name`、`module`/`action`、`target_type`/`target_id`、`request_params`(脱敏 JSON)、`status`/`error_code`、`duration_ms` |

---

## 5. 前后端协作契约与核心主链路

### 5.1 统一契约
- **请求前缀**：前端 `VITE_API_BASE_URL=/yolo/api/v1`，开发代理仅剥离 `/yolo` 转发至 `http://localhost:8090/api/v1/*`。
- **响应格式**：`{ code: string, message: string, data: T, requestId: string, timestamp: number }`
  - 成功：`code === '200'`（字符串 `'200'`），HTTP 200。
  - 失败：12 个正交语义错误码（`40000`/`40100`~`40103`/`40300`/`40400`/`40900`/`42200`/`42900`/`50000`/`50200`）严格映射对应 HTTP 状态码，由 `AppError` 语义工厂动态传入清晰文案，详见 [docs/api-reference.md](./api-reference.md)。
- **角色分级**：`1`（超级管理员）> `2`（普通管理员）> `3`（普通用户）> `4`（游客），**数值越小权限越高**。

### 5.2 核心端到端链路

#### 1. 应用启动、静默续期与动态路由初始化
```mermaid
sequenceDiagram
  participant RC as RouterContainer
  participant Refresh as POST /api/v1/auth/refresh
  participant Init as GET /api/v1/app/init
  participant Store as Redux (userInfo / navigation)

  RC->>Refresh: 内存无 AccessToken 时凭 HttpOnly Cookie 静默换票
  Refresh-->>RC: 写入内存 tokenStore（游客则无票继续）
  RC->>Init: 带 Bearer AccessToken 请求初始化
  Init-->>Store: 返回 { user, routes(role >= user.role) }
  Store-->>RC: 纯函数 transformRoutes(routes) 渲染路由树（失败展示重试页）
```

#### 2. 前台文章浏览、搜索与阅读量上报
- **游标列表**：`ArticleExplorer` → `useArticleInfiniteList`（`(lastSortValue, lastId)` 游标分页）→ `GET /api/v1/articles/feed`。
- **热门榜**：`ArticleRankingList` → `GET /api/v1/articles`（按 `viewCount DESC`）。
- **详情与阅读量**：`ArticleDetail`（6 个拆分纯子组件 + `rehype-sanitize` 防 XSS）→ `GET /api/v1/articles/:id` → `useArticleViewReport`（3s 延迟 + 同日去重）→ `POST /api/v1/articles/:id/views`（原子自增 + 限流）。

#### 3. 后台文章发布、导入导出与分类联动
- **列表与弹窗**：`Articles` / `Categories` / `Tags` / `Users` 统一基于 `useAdminTable` + `useCrudModal`。
- **在线发布 / 编辑**：`POST /api/v1/articles` / `PUT /api/v1/articles/:id`（编辑时先按 ID 拉取完整 Markdown `content`）；传图走 `POST /api/v1/articles/images`。
- **导入 / 导出**：导入 `.md` 走 `POST /api/v1/articles/import`（先 `uploadMiddleware` 后 `joiValidate`）；导出走 `GET /api/v1/articles/export`（单篇 `.md` / 多篇 `.zip`）。
- **分类变更联动路由**：`POST/PUT/DELETE /api/v1/categories*` 在 `withTransaction` 内按 `category_id` 同步 `routes` 表，前端卸载页面时重置 `phase = 'initializing'` 刷新导航。

---

## 6. 本地开发与验证指南

### 6.1 启动顺序
1. **准备后端环境变量**：复制 `serve/.env.example` 为 `serve/.env` 并填好 MySQL、Redis、JWT、SMTP 与 GitHub 图床配置（严禁提交到 Git）。
2. **初始化数据库与启动后端**：
   ```bash
   cd serve
   npm install
   npm run db:reset   # 仅非生产本地开发库：重建 10 张业务表 + schema_migrations + 导入种子
   npm run dev        # 默认 :8090；健康检查 GET /health 与 GET /ready
   ```
   增量变更请使用 `npm run db:status` / `npm run db:migrate`（生产环境严禁 `db:reset` 与自动建表 sync，全部走 `serve/migrations/` 版本脚本）。
3. **启动前端**：
   ```bash
   cd web
   npm install
   npm run dev   # 访问 http://localhost:3000
   ```

### 6.2 改动后全套验证门禁
```bash
# 前端：ESLint + TS + Stylelint + Prettier + 构建 + Vitest
cd web && npm run check && npm run build && npm test

# 后端：ESLint + Prettier + node:test
cd serve && npm run check && npm test
```

---

## 7. 新手按顺序必读的 8 个核心文件

1. `serve/src/main.js` + `serve/src/app/app.js` — 启动配置校验、高可用中间件链与优雅停机。
2. `serve/src/common/idGenerator.js` + `serve/src/model/index.js` — 64 位雪花 ID 与 10 张业务表逻辑外键模型（`constraints: false`）。
3. `serve/src/infra/authToken.service.js` + `serve/src/middleware/auth.middleware.js` — 零 Storage 双 Token、Refresh Rotation 与重放吊销机制。
4. `serve/src/router/article.router.js` + `serve/src/controller/article.controller.js` — RESTful `/api/v1`、限流、上传校验顺序与 `withTransaction`。
5. `web/src/components/RouterContainer/index.tsx` — 前端入口、暗色 `ConfigProvider`、多标签广播与启动重试兜底。
6. `web/src/router/index.tsx` — 静态基座 + 纯函数 `transformRoutes` + 后台 `RequireAuth`。
7. `web/src/api/http/tokenStore.ts` + `web/src/api/http/refresh.ts` + `web/src/api/http/index.ts` — 内存 Token、Single-Flight 并发刷新与请求拦截链。
8. `web/src/hooks/useAdminTable.ts` + `web/src/theme/index.ts` — 后台表格通用范式与独立企业级主题模块（防 FOUC + 三态 + 全站令牌）。

> 跨 IDE / AI 模型接手时，请先阅读 [docs/ai/HANDOFF.md](./ai/HANDOFF.md) 与 [docs/ai/PROJECT_CONTEXT.md](./ai/PROJECT_CONTEXT.md)。
