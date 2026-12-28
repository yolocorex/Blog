# Blog 项目上手指南（Onboarding Guide）

> 本文档面向接手或首次阅读 `yolo-blog` 仓库的开发者，所有内容均基于当前仓库源码（前端 React 18 + TS `~5.8.3` / 后端 NestJS 11 + TS `~5.8.3` + TypeORM + PostgreSQL 16 + Redis 5）、[serve/migrations/](../serve/migrations/) 与 [sql/postgres/](../sql/postgres/) 脚本核实整理。后端多人协同编码规范请参阅 [docs/backend-coding-standards.md](./backend-coding-standards.md)，完整接口契约请参阅 [docs/api-reference.md](./api-reference.md)。

---

## 1. 项目全景与架构

`yolo-blog` 是一个前后端分离的企业级全栈个人博客与内容社区系统，完整覆盖：
- **前台阅读与实时社交**：首页/分类游标瀑布流、热门榜、全局搜索、AES-256-GCM 正文保护与防 XSS Markdown 渲染、阅读量防刷上报、幂等收藏夹、两级附图评论、用户主页与互相关注、一对一 WebSocket 私聊、7 类站内互动通知、系统横幅/弹窗公告、个人安全中心。
- **后台管理与治理**：双视角数据看板（全站 / 创作者个人）、文章先审后发工作流与导入导出、分类管理（事务联动动态路由）、标签管理、评论治理、公告定时发布、用户治理（角色/定时禁言/防暴破解锁/软删恢复）、RBAC 角色与三级菜单按钮权限树、数据字典、站点外观配置、声明式 AOP 操作审计日志、在线 OpenAPI 3.0 接口文档。

### 1.1 系统拓扑与请求流

```mermaid
flowchart LR
  Browser["浏览器 SPA (web/, :3000)"]
  ViteProxy["Vite / Nginx 同源代理 (/yolo -> :8090)"]
  Nest["NestJS 11 服务 (serve/, :8090, HTTP /api/v1 + 原生 ws)"]
  PG["PostgreSQL 16 (TypeORM, 21 张业务表 + schema_migrations)"]
  Redis["Redis 5 (双 Token 会话族 / Lua 限流 / Single-Flight 多级缓存)"]
  GitHub["GitHub 仓库 + jsDelivr CDN (图床)"]
  SMTP["SMTP 邮件服务 (验证码投递)"]

  Browser -->|"HTTP /yolo/api/v1/* & WS"| ViteProxy
  ViteProxy -->|"HTTP /api/v1/* & WS"| Nest
  Nest --> PG
  Nest --> Redis
  Nest -->|"事务外异步上传/清理图片"| GitHub
  Nest -->|"事务外发送验证码"| SMTP
```

### 1.2 核心架构设计特征

1. **零 Storage 双 Token + Refresh Rotation + RSA/AES 传输安全**：
   - 前端**严禁向 `localStorage` / `sessionStorage` 写入任何 Token**；`AccessToken` 仅保存在内存闭包（[web/src/api/http/tokenStore.ts](../web/src/api/http/tokenStore.ts)）。
   - `RefreshToken` 仅存于 `HttpOnly; SameSite=Lax; Path=/` Cookie（`refresh_token`），配合 Redis 会话族执行单次轮换（Rotation）与 5 分钟窗口重放检测（命中即抛 `40102` 吊销整族会话）；多标签页通过 `BroadcastChannel` 同步认证态。
   - 登录/注册/改密采用 **RSA-OAEP-256** 非对称加密传输；公开文章详情正文采用每请求随机派生的 **AES-256-GCM** 加密信封（`contentProtected`）。
2. **64 位非自增雪花 ID 与全库逻辑外键（全链路 `EntityId = string`）**：
   - 全库 21 张业务表主键及关联列均采用 `BIGINT` 非自增 64 位雪花 ID（[serve/src/common/snowflake/id-generator.ts](../serve/src/common/snowflake/id-generator.ts)），前后端序列化、DTO 校验与路由参数一律使用十进制 `string`。
   - **全库禁用物理 `FOREIGN KEY`**：TypeORM 全局启用 `createForeignKeyConstraints: false`，跨表级联更新/清理统一在 [TransactionService.runInTransaction](../serve/src/database/transaction.service.ts) 短事务内显式完成，且**严禁在事务块内执行外部网络 I/O**。
3. **默认拒绝（Default-Deny）鉴权与声明式横切 AOP 管道**：
   - 全局 `APP_GUARD`（`JwtAuthGuard` → `RbacGuard` → `RateLimitGuard`）默认保护全部路由，仅显式标记 `@Public()` 或 `@OptionalAuth()` 的接口对游客开放；`JwtAuthGuard` 通过 Redis `MGET` 单次 RTT 核验吊销黑名单与用户状态。
   - 全局 `APP_INTERCEPTOR`（`RequestIdInterceptor` → `OperationLogInterceptor` → `ResponseTransformInterceptor`）与 `AllExceptionsFilter` 统一完成链路追踪、敏感字段深度脱敏审计落库、统一响应信封包装及 12 个正交 `ErrorCode` 映射。
4. **低耦合领域事件总线与高并发防护**：
   - **零 `forwardRef` 循环依赖**：[DomainEventBus](../serve/src/common/events/domain-event-bus.service.ts) 在主事务提交后异步投递评论、点赞、收藏、关注、私信、公告事件至通知模块与 WebSocket 网关。
   - **防击穿/雪崩/穿透**：[CacheService.getOrSet](../serve/src/database/redis/cache.service.ts) 内置进程内 Single-Flight Promise 合并、±10% 随机 TTL 抖动与空值短哨兵；`RateLimitGuard` 采用 Redis Lua 脚本单 RTT 原子限流；数据库配置 `statement_timeout = 15000ms` 熔断慢查询。

---

## 2. 技术栈与多人协同工具链基线

| 维度 | 前端 (`web/`) | 后端 (`serve/`) |
| --- | --- | --- |
| 运行时 / 语言 | React `^18.2` + TypeScript `~5.8.3`（`strict: true`） | Node.js `>=20.19`（推荐 `24`）+ TypeScript `~5.8.3`（与前端完全同版本严格模式） |
| 核心框架 | Vite `^7.0` + React Router `^6.14` | NestJS `^11.0`（Express HTTP + `@nestjs/platform-ws` 原生 WebSocket） |
| 数据与缓存 | Redux Toolkit `^2.9` + Axios `^1.10` | TypeORM `^0.3.20` + PostgreSQL `16`（`pg ^8.13`）+ Redis `^5.8` |
| UI / Markdown | Ant Design `^5.26` + Motion `^12.23` + 按需 `echarts/core` + `md-editor-rt` / `react-markdown` | Markdown Frontmatter 解析导入、`archiver` 流式 `.zip` 批量导出 |
| 校验与安全 | 内存 `tokenStore` + Single-Flight `refresh` + RSA-OAEP-256 / WebCrypto AES-GCM | `class-validator` + `class-transformer`（`whitelist: true`）+ `jsonwebtoken` + `bcryptjs` + Node `crypto` |
| 质量与协同门禁 | ESLint 9 + Stylelint 16 + Prettier 3（0/0）+ Vitest（**39/39**） | Type-Aware ESLint 9（含 `no-restricted-imports` 分层边界）+ `tsc --noEmit` + Prettier 3（0/0）+ `node:test`（**54+/54+**） |

---

## 3. 仓库目录结构

```text
Blog/
├── README.md                           # 仓库总览、功能矩阵与快速启动
├── AGENTS.md / CLAUDE.md               # 根级 AI 协作契约入口
├── .editorconfig / .gitattributes      # 跨平台 UTF-8 / LF / 2 空格统一约束
├── docker-compose.yml                  # 本地 PostgreSQL 16 + Redis 7 容器编排（零硬编码密码）
├── docs/
│   ├── project-onboarding.md           # 本文档（项目上手指南）
│   ├── backend-coding-standards.md     # 后端企业级 NestJS + TS + PG 多人协同研发规范
│   ├── api-reference.md                # 完整 RESTful /api/v1 接口与 WebSocket 协议文档
│   ├── ai/                             # 跨工具 AI 上下文 SSOT（PROJECT_CONTEXT / ADR / GLOSSARY / HANDOFF）
│   └── features/article-view-count.md  # 阅读量原子上报特性设计说明
├── scripts/
│   ├── check-ai-context.mjs            # AI 上下文与核心文档防腐蚀校验门禁（死链/脱敏/旧事实/预算）
│   └── clean-dev-processes.mjs         # 跨平台开发端口挂起进程清理工具
├── sql/postgres/                       # 10 份幂等 PostgreSQL 初始种子脚本（ON CONFLICT DO NOTHING）
├── serve/                              # NestJS 11 + TS 5.8 + PostgreSQL 16 后端服务（默认 :8090）
│   ├── AGENTS.md / CLAUDE.md / README.md
│   ├── .env.example                    # PostgreSQL / Redis / JWT / SMTP / GitHub 环境变量模板
│   ├── eslint.config.mjs               # Type-Aware ESLint 9 + 分层架构边界守卫
│   ├── tsconfig.json / nest-cli.json   # 严格模式 TS 编译配置
│   ├── scripts/db.ts                   # PostgreSQL 迁移与种子 CLI（migrate / status / seed / reset）
│   ├── migrations/                     # PostgreSQL 16 版本化迁移脚本（schema_migrations SHA-256 追踪）
│   ├── tests/                          # 全量 TypeScript 单元测试与管线集成测试
│   └── src/
│       ├── main.ts                     # 启动装配、全局前缀 (/api/v1，排除 /health & /ready)、WS 适配器与优雅停机
│       ├── app.module.ts               # 根模块：注册全局 Guard / Pipe / Interceptor / Filter 与 17 个业务模块
│       ├── config/                     # 启动期环境变量 Fail-Fast 强校验与类型化配置服务
│       ├── common/                     # 12 正交 ErrorCode、AppError、雪花 ID、Pino 日志、DomainEventBus、装饰器、DTO、Pipe、Guard、Interceptor、Filter
│       ├── database/                   # TypeORM PostgreSQL 模块、21 张强类型 Entity、TransactionService、RedisService、Single-Flight CacheService
│       ├── infra/                      # 双 Token 会话轮换、登录防暴破、封禁水位、RSA 密码加解密、AES-GCM 正文信封、SMTP 邮件、GitHub 图床
│       ├── realtime/                   # 原生 ws 实时网关（连接鉴权、心跳、背压保护、单用户连接上限、定向/广播推送）
│       └── modules/                    # 17 个高内聚垂直业务模块（health / auth-user / article / category / tag / favorite / comment / notification / dm / announcement / dashboard / role / route / dict / site-setting / operation-log / api-docs）
└── web/                                # React 18 + TS 5.8 + Vite 7 前端应用（默认 :3000）
    ├── AGENTS.md / CLAUDE.md / README.md
    ├── .husky/                         # 双端 Git 钩子（pre-commit / commit-msg / pre-push）
    ├── vite.config.ts / vitest.config.ts
    └── src/
        ├── __tests__/                  # Vitest 单元测试套件（39/39）
        ├── theme/                      # 独立主题引擎（防 FOUC + 三态 + 跨标签同步 + Antd/Editor/EChart 联动）
        ├── router/index.tsx            # 静态基座 + 纯函数三级菜单树转换 transformRoutes + RequireAuth
        ├── api/                        # http（内存 tokenStore / Single-Flight refresh）、services（按域拆分）、websocket 客户端
        ├── store/                      # Redux Toolkit 会话级全局态
        ├── layout/ & pages/            # client 前台页面与 admin 后台管理页面
        └── components/ & hooks/ & utils/
```

---

## 4. PostgreSQL 16 数据模型概览（21 张业务表 + `schema_migrations`）

全库统一采用 **64 位雪花主键（`BIGINT` → TS `EntityId = string`）**、**逻辑外键（无物理 `FOREIGN KEY`）**、**`TIMESTAMPTZ` 时区时间戳**、**`JSONB` 结构化扩展列** 与 **`set_updated_at()` 自动更新触发器**（完整 DDL 见 [20261222_001_init_postgres_enterprise_schema.sql](../serve/migrations/20261222_001_init_postgres_enterprise_schema.sql)）：

```mermaid
erDiagram
  roles ||--o{ users : "role_id"
  roles ||--o{ role_routes : "role_id"
  routes ||--o{ role_routes : "route_id"
  routes ||--o{ routes : "parent_id (max depth 3)"
  categories ||--o{ routes : "category_id"
  users ||--o{ articles : "author_id"
  categories ||--o{ articles : "category_id"
  articles ||--o{ article_tags : "article_id"
  tags ||--o{ article_tags : "tag_id"
  users ||--o{ favorites : "user_id"
  articles ||--o{ favorites : "article_id"
  users ||--o{ user_follows : "follower_id / following_id"
  articles ||--o{ comments : "article_id"
  comments ||--o{ comment_likes : "comment_id"
  users ||--o{ notifications : "recipient_id / actor_id"
  dm_conversations ||--o{ dm_messages : "conversation_id"
  announcements ||--o{ announcement_reads : "announcement_id"
  dict_types ||--o{ dict_items : "dict_code"
```

| 业务域 | 包含数据表 | 核心设计要点 |
| --- | --- | --- |
| **RBAC 与用户（4 张）** | `users`、`roles`、`routes`、`role_routes` | 预置 `1~4` 四级角色；`users` 支持软删除、定时禁言 `banned_until` 与防暴破阶梯锁定 `locked_until`；`routes` 支持最多 3 级菜单与按钮权限码 |
| **内容与互动（6 张）** | `categories`、`tags`、`articles`、`article_tags`、`favorites`、`user_follows` | `articles.status` 支持 `0` 草稿 / `1` 已发布 / `2` 下架归档 / `3` 待审核 / `4` 审核驳回；计数统一走 `GREATEST(col - 1, 0)` 原子 SQL |
| **社交与实时消息（7 张）** | `comments`、`comment_likes`、`notifications`、`dm_conversations`、`dm_messages`、`announcements`、`announcement_reads` | `comments.images` 为 `JSONB`（<=3 张），支持窗口函数 `ROW_NUMBER()` 热评预览；私聊按 `user_low_id < user_high_id` 唯一成对并支持单边清空/删除 |
| **系统治理与字典（4 张）** | `dict_types`、`dict_items`、`site_settings`、`operation_logs` | 预置 10 组系统字典与全站主题/审核开关配置；`operation_logs` 异步脱敏记录关键写操作与认证轨迹 |

---

## 5. 本地开发、数据库迁移与全套质量门禁

### 5.1 本地启动流程

1. **配置环境变量**：复制 `serve/.env.example` 为 `serve/.env`（已被 `.gitignore` 忽略，严禁提交），按本地实例填写 `PG_*`、`REDIS_*`、`JWT_SECRET` 等参数；如需一键启动容器依赖可执行 `docker compose up -d`。
2. **执行 PostgreSQL 迁移与种子并启动后端**：
   ```bash
   cd serve
   npm install
   npm run db:status    # 查看迁移状态（数据库不存在时自动创建）
   npm run db:migrate   # 在事务内执行未应用的 PostgreSQL 迁移脚本并记录 SHA-256
   npm run db:seed      # 幂等导入 sql/postgres/*.sql 初始种子数据
   npm run dev          # 启动 NestJS 开发服务（默认 :8090，含 /health 与 /ready）
   ```
3. **启动前端**：
   ```bash
   cd web
   npm install
   npm run dev          # 访问 http://localhost:3000
   ```

### 5.2 提交前必跑全量门禁

```bash
# 1. 后端：Type-Aware ESLint 9 + tsc 严格类型检查 + Prettier + 生产构建 + 单测/集成测试
cd serve && npm run check && npm run build && npm test

# 2. 前端：ESLint 9 + 双 tsconfig 类型检查 + Stylelint 16 + Prettier + 构建 + Vitest
cd web && npm run check && npm run build && npm test

# 3. 仓库根：AI 上下文与核心文档防腐蚀校验
node scripts/check-ai-context.mjs
```

---

## 6. 新成员按顺序必读的 8 组核心源码

1. [serve/src/main.ts](../serve/src/main.ts) + [serve/src/app.module.ts](../serve/src/app.module.ts) — NestJS 全局前缀、AOP 守卫/管道/拦截器/异常过滤器装配顺序与优雅停机。
2. [serve/src/common/guards/jwt-auth.guard.ts](../serve/src/common/guards/jwt-auth.guard.ts) + [serve/src/infra/auth-token.service.ts](../serve/src/infra/auth-token.service.ts) — Default-Deny 默认鉴权、Redis `MGET` 单 RTT 核验、双 Token Rotation 与 `40102` 重放整族吊销。
3. [serve/src/database/redis/cache.service.ts](../serve/src/database/redis/cache.service.ts) + [serve/src/database/transaction.service.ts](../serve/src/database/transaction.service.ts) — Single-Flight 防击穿缓存层与“事务内零外部网络 I/O”短事务封装。
4. [serve/src/common/events/domain-event-bus.service.ts](../serve/src/common/events/domain-event-bus.service.ts) + [serve/src/realtime/realtime.module.ts](../serve/src/realtime/realtime.module.ts) — 事务后异步领域事件解耦与原生 `ws` 实时推送网关。
5. [serve/src/modules/article/article.controller.ts](../serve/src/modules/article/article.controller.ts) + [serve/src/modules/article/article.service.ts](../serve/src/modules/article/article.service.ts) — 标准领域模块范式（游标分页、AES-256-GCM 正文信封、先审后发状态机、流式导出）。
6. [web/src/components/RouterContainer/index.tsx](../web/src/components/RouterContainer/index.tsx) + [web/src/router/index.tsx](../web/src/router/index.tsx) — 前端启动链路、多标签状态广播与三级动态路由树转换。
7. [web/src/api/http/tokenStore.ts](../web/src/api/http/tokenStore.ts) + [web/src/api/http/refresh.ts](../web/src/api/http/refresh.ts) — 前端零 Storage 内存 Token 与并发 `401` Single-Flight 静默换票。
8. [docs/backend-coding-standards.md](./backend-coding-standards.md) — 多人协同分层红线、Google TS Style + 中文 TSDoc 注释规范与新增接口 7 步 SOP。
