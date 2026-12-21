# 跨工具开发交接单（HANDOFF）

> **维护规则**：本文件只保留**最新快照**（原地覆盖刷新，不无限追加流水账）。静态全景见 [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md)，决策红线见 [ARCHITECTURE_DECISIONS.md](./ARCHITECTURE_DECISIONS.md)。

## 1. 当前快照

- **更新时间**：`2026-12-20`
- **当前分支**：`main`
- **工作区状态**：**大量企业级改造处于未提交（uncommitted）状态**。在执行任何 Git 写操作前，必须先经用户明确确认；不要自行 `git reset` / `git checkout` / `git commit`。
- **最近验证基线**：
  - 后端 `serve/`：`npm run check` 0 error / 0 warning；`npm test` **32/32 通过**；本地 `db:migrate` 6 个迁移脚本全部 `[APPLIED]`
  - 前端 `web/`：`npm run check` 0 error / 0 warning；`npm test` **30/30 通过**；`npm run build` 通过
  - 上下文门禁：`node scripts/check-ai-context.mjs` 校验通过

## 2. 已完成里程碑

1. **企业级全栈升级（Phase 1~6）**：零 Storage 双 Token + Rotation + Single-Flight 刷新 + `BroadcastChannel`、全库 64 位非自增雪花 ID（全链路 `EntityId = string`）、RESTful `/api/v1/*`、后端分层与 `node:test`、前端 Vite 分包与 WebP 优化、`useAdminTable` / `useCrudModal`、Vitest、双端 Husky 三道钩子、[docs/api-reference.md](../api-reference.md) 与 [docs/project-onboarding.md](../project-onboarding.md)。
2. **前端主题引擎抽离（`web/src/theme/`）**：防 FOUC 内联脚本、三态 `light/dark/system`、旧 `{ isDark }` 迁移、跨标签同步、480ms View Transition、Antd/MarkdownEditor/EChart 全链路暗色联动。
3. **后端 12 个正交 `ErrorCode` 与 `AppError`**：收敛 65 个碎片化错误码为 12 个语义码，迁移全部活跃中间件与控制器，补齐前端 `409`/`422` 兜底提示。
4. **操作审计日志全栈落地**：`operation_logs` 第 10 张业务表 + `auditLog` AOP（脱敏/截断/Fail-Open 异步）+ `/api/v1/admin/operation-logs` + 后台 `OperationLogs` 查询/详情抽屉/清理弹窗页面 + `routes.id=18` 幂等注册。
5. **数据库表结构审计、连接加固与迁移 CLI**：全库移除物理外键改用逻辑外键（`constraints: false` + 事务显式级联）、`ROW_FORMAT=DYNAMIC`、时间列默认值、`users.last_login_ip`、补充高频复合索引、`redis@5` 结构化配置与按需 Pub/Sub、`sequelize.js` 加固、`/ready` 并行硬超时探测、零依赖 `serve/scripts/db.js` + `schema_migrations`。
6. **跨工具 AI 上下文体系**：`docs/ai/*` SSOT、全主流工具薄垫片、双端 Skills 校准、`scripts/check-ai-context.mjs` 自动校验并接入 `pre-push`。
7. **跨平台启动前进程清理**：`scripts/clean-dev-processes.mjs`（macOS / Linux / Windows，10/10 单测）接入双端 `predev` 与 `clean:port`。
8. **企业级后台治理大升级**：RBAC 升级为 `roles` + `role_routes` + `users.role_id` + `requireRole`/`requirePermission`；新增 `dict_types` + `dict_items`（Redis 缓存失效 + `useDict`）；新增结构化 `apiCatalog.js` + OpenAPI 3.0.3 + 在线调试 `ApiDocs`（仅超管可见）；新增 `Roles`/`Routes`/`Dictionaries`/`ApiDocs` 四大后台页面。
9. **Cupertino 视觉体系、三级菜单树、企业级多页签与全栈 Web/H5 响应式（本次最新）**：
   - 修复 `db:reset` 顺序导致 `routes 1~17` 缺少 `role_routes` 授权问题（新增 `sql/blog/role_routes.sql` + 迁移 `20261220_005_backfill_seed_role_routes.sql`），恢复前台分类过滤栏（不额外加「全部」项）并将后台 `Dashboard` 侧栏名改为「首页」；
   - 主题切换升级为 macOS / iOS 原生全局柔和叠化（`520ms` `cubic-bezier(0.32, 0.72, 0, 1)` Cross-Dissolve + 不支持 View Transitions 系统的 `360ms` CSS 颜色渐变优雅降级），配色焕新为 Cupertino 通透浅色（`#F5F5F7` + `#007AFF`）与纯净石墨深色（`#121214` + `#1C1C1E` + `#0A84FF`），双端毛玻璃悬浮顶栏 + 移动端文章详情底部 iOS 阅读坞；
   - 后台新增企业级多页签栏 `AdminTabsBar`（固定「首页」首签、悬浮显示关闭图标、右键 6 项菜单含无白屏局部刷新、HTML5 拖拽排序与 `sessionStorage` 顺序记忆，登出自动清空）；
   - 前后台路由菜单全面支持最多 **三级树结构**（`MAX_ROUTE_DEPTH = 3`，支持 `directory` 目录分组、子树高度与环路强校验、关键词筛选自动保留祖先目录链与受控默认全展开表格）。
10. **Apple HIG 色彩层次深度精修、个人中心/收藏固化与后台布局重构（本次最新）**：
   - 浅/深色升级为清晰 Apple HIG 层次（浅 `#F2F2F7`/`#F6F6F9`/`#FFFFFF`/`#007AFF`；深 `#0B0B0D`/`#141416`/`#1C1C1E`/`#0A84FF`）；
   - 将 `/profile`、`/favorites` 以 `<RequireLogin>` 固化入基础路由并去重，修复登录用户点击无跳转；
   - 根治 `admin.scss`/`client.scss`/`markdown.scss` 中 `@include respond-*` 被桌面规则覆盖的 CSS 层叠 Bug，重构后台为 Flex+Sticky 零留白/零重叠布局，新增 1~3 级面包屑，去掉顶栏冗余「前台首页」按钮，并精修页签关闭 `×` 正中居中与红底高对比度。
11. **Phase 7 企业级评论、站内信/私聊与系统公告全栈落地（本次最新）**：
   - 新增迁移 `20261220_006_phase7_social_notify_announcement.sql`（升级 `comments`/`notifications`，新增 `comment_likes`/`dm_conversations`/`dm_messages`/`announcements`/`announcement_reads` 与 `routes 23~24`）；
   - 落地评论系统（最热/最新、互斥置顶、幂等点赞、子评论展开/收起与独立分页、后台 `Comments` 管理）、站内信中心（6 类互动通知 + 一对一实时私聊 + 顶栏铃铛红点 + WebSocket/HTTP 双通道）及系统公告（顶部毛玻璃横幅 + 重要公告防打扰弹窗 + 站内信公告 Tab + 超管 `Announcements` 管理）。

## 3. 优先级 Next Actions（下一步待办）

1. **【P0】本地数据库初始化与双端联调**：
   - 确认 `serve/.env` 已指向本地开发库后，执行：`cd serve && npm run db:reset`（非生产重建 10 张表 + `schema_migrations` + 导入种子）；
   - 分别启动 `cd serve && npm run dev` 与 `cd web && npm run dev`，检查 `GET http://localhost:8090/health` 与 `GET http://localhost:8090/ready`（需均返回 `UP` / `READY` 且含 `latencyMs`）。
2. **【P1】浏览器端到端回归抽测清单**：
   - 暗色模式刷新页面验证无白闪（防 FOUC）、三态切换与双标签同步；
   - 登录 → 刷新页面验证静默 `POST /api/v1/auth/refresh` → 一端登出验证另一标签页同步退出；
   - 超管进入「操作日志」验证筛选、详情抽屉脱敏与 `beforeDays >= 30` 清理校验；
   - 后台 `Categories` 增删改后确认动态菜单实时刷新。
3. **【P1】经用户确认后按模块拆分提交**：
   - 建议按 `refactor(db)` / `feat(audit)` / `refactor(theme)` / `refactor(error)` / `docs(ai)` 拆分提交（跳过 `.DS_Store` 和 `web/src/assets/iconfont/demo_*`）。
4. **【P2】Phase 7 演进（仅在用户明确指示时启动）**：
   - 重构评论、通知与 WebSocket 模块（清理重构前代码、对接 `web/src/services/comment/` 与占位页 `Notify`/`LifeNotes`），验收后开启 `ENABLE_COMMENT_MODULE=true`。

## 4. 一键复制：切换 AI 软件开场提示词

```text
请先按顺序阅读本仓库的：
1. AGENTS.md
2. docs/ai/HANDOFF.md
3. docs/ai/PROJECT_CONTEXT.md

涉及具体模块修改时，再按 PROJECT_CONTEXT.md 第 6 节的索引补读对应分端 AGENTS.md、ADR 或 Skill。
请先用不超过 6 行复述：当前分支与未提交现状、核心不可违反红线（零 Storage / 逻辑外键 / 12 码 / 休眠模块边界）、以及下一步优先要做的事；然后等待我确认具体任务。
```

## 5. 收工刷新协议（每轮大任务结束必做）

1. 原地更新本文件第 1~3 节（日期、验证基线、已完成项、Next Actions）；
2. 若本轮新增或推翻了架构决策，同步更新 [ARCHITECTURE_DECISIONS.md](./ARCHITECTURE_DECISIONS.md)；
3. 运行 `node scripts/check-ai-context.mjs`，确保退出码 `0`（零断链、零泄露、零过期陈述、体积合规）。
