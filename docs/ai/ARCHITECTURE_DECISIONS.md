# 架构决策记录（ARCHITECTURE_DECISIONS）

> **用途**：记录项目不可随意推翻的关键工程决策（`ADR-001` ~ `ADR-009`）。任何 AI 助手在重构或新增功能前，须先核对「**后果与禁回滚红线**」，避免无意回退企业级基线。

---

## ADR-001：零 Storage 双 Token + Refresh Token Rotation

- **状态**：已采纳并上线（2026-12）
- **背景**：历史上采用单 Token 存入 `localStorage('token')` <!-- allow-legacy-ref -->，存在 XSS 直接窃取长期凭据与无法检测重放的风险。
- **决策**：
  - 短效 `AccessToken`（默认 15 分钟）仅驻留前端闭包内存（`tokenStore.ts`），通过 `Authorization: Bearer <token>` 发送；
  - 长效 `RefreshToken` 仅存 `HttpOnly; SameSite=Lax; Path=/` Cookie（`refresh_token`）；
  - 后端借助 Redis 维护会话族（`session` + `refresh_used`），每次刷新执行单次轮换（Rotation）；若检测到已消费旧 Token 被重放，返回 `40102` 并吊销整条会话族；
  - 前端 `refresh.ts` 执行并发 `401` Single-Flight 合并刷新，`authBroadcast.ts` 通过 `BroadcastChannel` 实现多标签页登录/登出同步。
- **后果与禁回滚红线**：
  - 严禁将任何 Token 写入 `localStorage` / `sessionStorage`；
  - 严禁在后端响应体中明文下发 `refreshToken`；
  - 页面刷新需依赖 `POST /api/v1/auth/refresh` 静默换取内存 AccessToken。
- **关键文件**：[tokenStore.ts](../../web/src/api/http/tokenStore.ts)、[refresh.ts](../../web/src/api/http/refresh.ts)、[authBroadcast.ts](../../web/src/utils/authBroadcast.ts)、[authToken.service.js](../../serve/src/infra/authToken.service.js)

---

## ADR-002：非自增 64-bit Snowflake 主键与全链路 `string`（`EntityId`）

- **状态**：已采纳并上线（2026-12）
- **背景**：自增整型主键易暴露业务体量并遭到顺序爬虫遍历；而 JavaScript `Number` 最大安全整数仅为 `2^53 - 1`，直接反序列化 64 位雪花 ID 会产生精度丢失。
- **决策**：
  - 全库 10 张业务表主键与逻辑外键统一采用非自增 `BIGINT UNSIGNED` 64 位雪花 ID（`idGenerator.js` 生成）；
  - 后端 JSON 序列化、Joi 校验、前端 TypeScript `EntityId` 及 URL 路由参数全链路统一使用 `string`。
- **后果与禁回滚红线**：
  - 禁止新增 `AUTO_INCREMENT` 业务主键；
  - 禁止在前端对 ID 执行 `Number(id)`、`parseInt(id)` 或数值比较（`===` 字符串比较即可）。
- **关键文件**：[idGenerator.js](../../serve/src/common/idGenerator.js)、[web/src/api/http/types.ts](../../web/src/api/http/types.ts)

---

## ADR-003：全库逻辑外键与事务显式级联

- **状态**：已采纳并上线（2026-12）
- **背景**：物理 `FOREIGN KEY` 约束在批量导入、迁移重放、分库扩展及跨表并发更新时极易引发锁竞争与执行顺序报错（如历史上手动跑迁移脚本遇到列缺失或外键阻塞）。
- **决策**：
  - 全库移除所有物理 `FOREIGN KEY` 约束，保留对应逻辑外键索引（`idx_*`）；
  - 所有 Sequelize 模型关联显式设置 `constraints: false`；
  - 关联清理与置空（如删文章清标签/收藏、删分类置空关联文章与路由）全部在 Service 层 `withTransaction` 事务内显式完成。
- **后果与禁回滚红线**：
  - 新增迁移 SQL 严禁声明 `CONSTRAINT ... FOREIGN KEY`；
  - 新增涉及父子表删除/改动的写操作必须包在 `withTransaction` 中显式处理孤儿数据。
- **关键文件**：[20261219_001_enterprise_snowflake_schema.sql](../../serve/migrations/20261219_001_enterprise_snowflake_schema.sql)、[transaction.js](../../serve/src/common/transaction.js)、[serve/src/model/](../../serve/src/model/)

---

## ADR-004：12 个正交 `ErrorCode` + `AppError` 语义工厂

- **状态**：已采纳并上线（2026-12）
- **背景**：旧版存在 65 个碎片化 CRUD 业务错误码（如 `101xx`~`107xx`），且部分 Controller 使用泛化 `catch` 吞掉异常堆栈返回混乱提示。
- **决策**：
  - 收敛为 12 个正交语义码（`40000`、`40100`~`40103`、`40300`、`40400`、`40900`、`42200`、`42900`、`50000`、`50200`）；
  - 业务层统一调用 `AppError` 静态工厂（如 `AppError.notFound('文章不存在')`）传入清晰中文文案，由 `errHandler` 按前 3 位严格映射 HTTP 状态码并附带 `requestId`。
- **后果与禁回滚红线**：
  - 禁止新增零散模块专属 5 位错误码；
  - 禁止在 Controller 中用无区分 `catch` 吞掉底层错误返回笼统 500 文案。
- **关键文件**：[err.type.js](../../serve/src/constant/err.type.js)、[AppError.js](../../serve/src/common/AppError.js)、[web/src/api/http/index.ts](../../web/src/api/http/index.ts)

---

## ADR-005：声明式 AOP 操作审计日志

- **状态**：已采纳并上线（2026-12）
- **背景**：关键写操作与认证安全事件需要可追溯审计能力，但不能污染业务 Service，也不能因日志写入故障导致主业务失败。
- **决策**：
  - 新增第 10 张业务表 `operation_logs`（64 位雪花 ID + 5 个复合索引）；
  - 通过声明式 `auditLog({ module, action, description, targetType })` AOP 中间件在路由层挂载；
  - 内置正则敏感键递归脱敏（密码/Token/验证码/Cookie）、字符串/数组/字节截断（单字段 200 字、总快照 4KB）与 `setImmediate` 异步 Fail-Open 落库；
  - 超管专属路由 `/api/v1/admin/operation-logs` 支持多维查询、详情抽屉与 `beforeDays >= 30` 安全归档清理（清理自身强制入日志）。
- **后果与禁回滚红线**：
  - 审计失败不得中断业务请求响应；
  - 新增关键写路由/认证路由须挂载 `auditLog`；
  - 清理接口不得放宽 30 天最小保留期限制。
- **关键文件**：[operationLog.middleware.js](../../serve/src/middleware/operationLog.middleware.js)、[operationLog.router.js](../../serve/src/router/operationLog.router.js)、[OperationLogs](../../web/src/pages/admin/OperationLogs/index.tsx)

---

## ADR-006：前端独立主题模块 `src/theme/`

- **状态**：已采纳并上线（2026-12）
- **背景**：旧版主题变量分散在 `tokens.scss` / `themes.scss` <!-- allow-legacy-ref --> 与 `global.scss` 中，存在首屏暗色白闪（FOUC）、无跟随系统三态、缺少跨标签页同步与第三方组件割裂问题。
- **决策**：
  - 统一收敛至 `web/src/theme/`（`engine.ts`、`storage.ts`、`antdTheme.ts`、`styles/{index,_light,_dark,_transition,_autofill}.scss`）；
  - `web/index.html` 内置同步防 FOUC 脚本；
  - 支持三态 `mode: 'light' | 'dark' | 'system'` + 历史 `{ isDark }` 平滑迁移 + 跨标签 `storage` 事件同步；
  - 切换动效采用 `480ms` View Transition + `flushSync` + `data-theme-transitioning` 锁；Antd、Markdown 编辑器与 ECharts 统一跟随 `resolvedTheme`。
- **后果与禁回滚红线**：
  - 禁止在业务 SCSS 中散落硬编码浅/深色值覆盖全局主题，统一引用 CSS 变量；
  - 禁止将 `::view-transition` / `:-webkit-autofill` 规则放回 `global.scss`。
- **关键文件**：[web/src/theme/index.ts](../../web/src/theme/index.ts)、[web/src/store/modules/theme/index.ts](../../web/src/store/modules/theme/index.ts)、[web/index.html](../../web/index.html)

---

## ADR-007：Vite 分包固定 `preload-helper` 至 `vendor-react`

- **状态**：已采纳并上线（2026-12）
- **背景**：若将懒加载重依赖（如 `echarts`、`md-editor-rt`、`highlight.js`）硬编码进 `manualChunks`，会导致 Vite 将 `vite/preload-helper` 误打入重包或触发首屏静态预加载，首屏体积暴增。
- **决策**：
  - 显式固定 `vite/preload-helper` 至 `vendor-react`；
  - 保持 `EChart`、`MarkdownEditor` 等重包走动态 `import()` 自然拆包，确保首屏预加载 JS 控制在 `~999 KB`（Gzip `~323 KB`）。
- **后果与禁回滚红线**：
  - 禁止随意将懒加载重型图表/编辑器库加入首屏静态 `manualChunks`；
  - 变更构建配置后须校验 `web/dist/index.html` 的 `<link rel="modulepreload">` 集合。
- **关键文件**：[web/vite.config.ts](../../web/vite.config.ts)

---

## ADR-008：`redis@5` 结构化配置、MySQL 加固与 `/ready` 并行探测

- **状态**：已采纳并上线（2026-12）
- **背景**：旧版 Redis 连接使用字符串拼接 URL，密码含特殊字符时易解析失败，且缺少生命周期日志与 Pub/Sub 按需建立；健康探针缺少硬超时保护，依赖卡死时会拖垮探针线程。
- **决策**：
  - `redis.js` 改用 `redis@5` 结构化配置对象，按需创建 Pub/Sub 订阅客户端，补齐重连/错误生命周期日志；
  - `sequelize.js` 显式配置 `utf8mb4`、`connectTimeout`、SSL 选项与连接重试；
  - `/ready` 通过 `Promise.all` 并行探测 MySQL 与 Redis 并套 `withTimeout`（默认 `2500ms`），返回各依赖 `status` 与 `latencyMs`，任一异常返回 HTTP `503`（`code: '50300'`）。
- **后果与禁回滚红线**：
  - 禁止将 Redis 密码拼接进 URL 字符串；
  - 禁止在 `/health` 存活探针中查询数据库或 Redis。
- **关键文件**：[redis.js](../../serve/src/db/redis.js)、[sequelize.js](../../serve/src/db/sequelize.js)、[withTimeout.js](../../serve/src/common/withTimeout.js)、[health.router.js](../../serve/src/router/health.router.js)

---

## ADR-009：零外部依赖 `schema_migrations` 迁移 CLI

- **状态**：已采纳并上线（2026-12）
- **背景**：开发期曾依赖 `sequelize.sync({ force: false })` <!-- allow-legacy-ref --> 自动建表，与生产迁移 SQL 易产生表结构漂移（例如缺少 `category_id` 等新列）。
- **决策**：
  - 维护零外部依赖运维脚本 `serve/scripts/db.js`，基于 `schema_migrations` 表追踪已执行版本与 SHA-256 校验和；
  - 生产环境禁止使用 `sequelize.sync` <!-- allow-legacy-ref -->，全部变更走 `serve/migrations/YYYYMMDD_NNN_<desc>.sql` + `npm run db:migrate`；
  - `db:reset` 强制校验非生产环境，防止误删库。
- **后果与禁回滚红线**：
  - 已执行过的迁移 SQL 严禁原地篡改（会触发 SHA-256 校验失败）；任何结构调整必须新增版本文件；
  - 严禁绕过 `db:reset` 环境保护逻辑。
- **关键文件**：[serve/scripts/db.js](../../serve/scripts/db.js)、[serve/migrations/README.md](../../serve/migrations/README.md)
