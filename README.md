# yolo-blog 企业级全栈个人博客系统

前后端分离的企业级个人博客与内容社区系统，涵盖**前台沉浸式阅读与实时社交互动**、**RBAC 分级管理后台**与**多人并行协同工程门禁体系**。

## 技术架构

- **前端（`web/`）**：React 18 + TypeScript `~5.8.3`（严格模式）+ Vite 7 + React Router 6 + Redux Toolkit + Ant Design 5（Apple HIG 双端明暗主题引擎）+ Axios + SCSS + 按需 `echarts/core` + `md-editor-rt` / `react-markdown` + Vitest
- **后端（`serve/`）**：Node.js 24 + **NestJS 11 + TypeScript `~5.8.3`（严格模式，与前端同版本对齐）+ TypeORM + PostgreSQL 16 + Redis 5 + 原生 `ws` WebSocket 网关 + Pino 结构化脱敏日志 + `node:test`**
- **安全与高并发设计**：
  - **零 Storage 双 Token 认证**：内存闭包 `AccessToken` + `HttpOnly` Cookie `RefreshToken` 单次使用轮换（Rotation）+ `40102` 重放窃取整族吊销
  - **端到端传输保护**：RSA-OAEP-256 登录/改密传输加密 + 登录防暴破阶梯锁定 + 公开文章详情每请求随机派生 AES-256-GCM 密文信封 + `TRUST_PROXY` 单跳防伪造 IP + `ILIKE` 通配符转义与 WS `16KB` 帧限额
  - **分布式数据规范**：全库 **23 张 PostgreSQL 业务表**统一采用 64 位非自增雪花 ID（全链路 `EntityId = string`）+ 逻辑外键 + `TransactionService` 短事务（事务内零外部网络 I/O）
  - **高并发与低耦合**：`CacheService` 进程内 Single-Flight 防击穿 + 随机 TTL 抖动防雪崩 + 空值哨兵防穿透、Redis Lua 单 RTT 原子限流、事务后异步 `DomainEventBus` 解耦通知与实时推送（零 `forwardRef`）
  - **质量与测试基线**：后端 **23 个套件 / 73 项单测通过（73/73）**、前端 Vitest **39/39 通过**、双端 ESLint/TS/Stylelint/Prettier **0 error / 0 warning**、AI 上下文门禁 **31/31 合规**

## 核心功能矩阵

- **前台阅读与社交端**：
  - 首页瀑布流游标浏览、热门排行、全局检索、分类/标签多维聚合
  - 文章详情（AES-256-GCM 正文解封、`rehype-sanitize` 防 XSS 渲染、目录导航、阅读量防刷上报、幂等收藏）
  - 两级附图评论（最热/最新切换、PostgreSQL 窗口函数子回复预览、置顶、点赞、`@` 提及）
  - **统一站内信与社交中心（`/notify`）**：聚合互动通知（**9 类**含好友申请/通过）、一对一实时私聊（WebSocket，**支持非好友自由私信**）、**双向好友管理**（好友列表/备注名/收发申请/搜索添加，兼容旧 `/friends` 自动重定向）与全站横幅/弹窗公告
  - 用户主页与互相关注、个人资料与安全中心（全站 Antd v5 `<App>` 动态主题弹窗与确认框）
- **后台管理端（RBAC 四级权限 + 三级动态路由树）**：
  - 数据看板（超管全站 / 创作者个人双视角、7 日趋势与 84 日创作热力图）
  - 文章管理与先审后发工作流（在线 Markdown 创作、`.md` 导入、单篇/批量 `.zip` 流式导出、超管审核中心）
  - 分类管理（事务联动动态导航路由）、标签管理、评论审核治理、系统公告定时发布
  - 用户治理（角色分配、定时禁言、防暴破解锁、软删恢复）、角色与三级菜单按钮权限树、数据字典、站点外观配置、AOP 操作审计日志检索归档、在线 OpenAPI 3.0 接口文档

## 快速启动

```bash
# 1. 启动本地 PostgreSQL 16 + Redis（或连接已有实例，配置 serve/.env，模板见 serve/.env.example）
docker compose up -d

# 2. 初始化 PostgreSQL 数据库迁移与种子数据并启动后端（默认 :8090）
cd serve
npm install
npm run db:migrate && npm run db:seed
npm run dev

# 3. 启动前端开发服务（默认 :3000，Vite 自动代理 /yolo/api/v1 -> :8090/api/v1）
cd ../web
npm install
npm run dev
```

## 工程文档索引

- 项目上手指南：[docs/project-onboarding.md](./docs/project-onboarding.md)
- 后端企业级协同编码规范：[docs/backend-coding-standards.md](./docs/backend-coding-standards.md)
- 完整 RESTful `/api/v1` 接口规范：[docs/api-reference.md](./docs/api-reference.md)
- AI 跨会话上下文 SSOT：[docs/ai/PROJECT_CONTEXT.md](./docs/ai/PROJECT_CONTEXT.md) / [docs/ai/ARCHITECTURE_DECISIONS.md](./docs/ai/ARCHITECTURE_DECISIONS.md) / [docs/ai/HANDOFF.md](./docs/ai/HANDOFF.md)

## 项目演示

### 前端

![Xnip2026-12-28_23-14-22](https://cdn.jsdelivr.net/gh/yolocorex/cloudImg/blog/mdImage/Xnip2026-12-28_23-14-22.png)

### 控制端

![Xnip2026-12-28_23-14-43](https://cdn.jsdelivr.net/gh/yolocorex/cloudImg/blog/mdImage/Xnip2026-12-28_23-14-43.png)

## 开源地址

https://github.com/yolocorex/Blog.git
