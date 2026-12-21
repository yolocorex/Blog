# serve/AGENTS.md

本文件为后端（`serve/`）专属协作规则，补充根级 [AGENTS.md](../AGENTS.md)。后端采用 CommonJS 编写，所有约定均基于 `serve/src/` 实际源码整理；完整接口契约见 [docs/api-reference.md](../docs/api-reference.md)。

## 工程基线与跨平台命令

- **运行时与包管理**：`Node >= 20.19.0`（推荐 `24`，见 [.nvmrc](./.nvmrc)）、统一使用 `npm`；所有脚本跨平台兼容 Windows 与 macOS（已移除旧 `start.sh`）。 <!-- allow-legacy-ref -->
- **技术栈**：Node.js (CommonJS) + Koa 2 + `@koa/router` (`koa-router` 13) + `koa-body` 6 + Sequelize 6 (`mysql2`) + Redis 5 + `jsonwebtoken` + `bcryptjs` + `joi` + `pino` + `nodemailer` + `archiver` + `node:test`。
- **常用命令（在 `serve/` 下执行）**：

| 用途                 | 命令                                                        | 说明                                                                 |
| -------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------- |
| 启动开发服务         | `npm run dev`                                               | `cross-env NODE_ENV=development nodemon src/main.js`                 |
| 启动生产服务         | `npm start`                                                 | `cross-env NODE_ENV=production node src/main.js`                     |
| 全量静态门禁（必跑） | `npm run check`                                             | ESLint 9 + Prettier（须 **0 error / 0 warning**）                    |
| 单元测试（必跑）     | `npm test`                                                  | `node --test "tests/**/*.test.js"`（无需外接 DB/Redis，20/20）       |
| 数据库迁移运维       | `npm run db:migrate` / `db:status` / `db:seed` / `db:reset` | 基于 `schema_migrations` 的零依赖迁移 CLI（`db:reset` 禁止生产环境） |
| 单项校验 / 修复      | `npm run lint` / `lint:fix`、`format` / `format:check`      | 代码风格与格式化校验                                                 |

- **启动与优雅停机（`src/main.js`）**：
  1. `validateEnv()`（`src/config/index.js` Joi 强校验必填环境变量，fail-fast）。
  2. `connectRedis()` 初始化 `redisClient`（`redis@5` 结构化配置，Pub/Sub 按需建立，内置断线重连与生命周期日志）。
  3. 非生产环境按 `DB_AUTO_SYNC` 执行 `db.sequelize.sync({ force: false })`；生产环境严禁自动 `sync`，使用 `migrations/` SQL 迁移。 <!-- allow-legacy-ref -->
  4. 按 `ENABLE_COMMENT_MODULE` 开关决定是否启用 WebSocket。
  5. 监听 `SIGTERM`/`SIGINT` 执行优雅停机（停止接收新连接 → 排空在途请求 → 关闭 MySQL 与 Redis 连接池）。
- **全局中间件顺序（`src/app/app.js`）**：`app.proxy = true` → `requestIdMiddleware` → `securityHeadersMiddleware` → `errorCatchMiddleware`（兜底同步/异步异常与结构化 Pino 访问日志）→ `koaBody`（**未开 `multipart`**）→ `router.routes()` → `router.allowedMethods()` → `app.on('error', errHandler)`。

## 企业级分层目录约定

- `src/config/index.js`：环境变量统一加载与 Joi 强校验，按域分组导出；环境变量模板见 `serve/.env.example`。
- `src/common/`：横切基础设施：
  - `AppError.js`：统一业务异常类（携带 `code`、`status`、`message`、`details`）。
  - `idGenerator.js`：64 位雪花 ID 生成器（返回字符串，杜绝 `AUTO_INCREMENT` 遍历漏洞）。
  - `logger.js`：基于 `pino` 的结构化日志（自动脱敏 `password`/`token`/`cookie`/`authorization` 等敏感字段）。
  - `response.js`：向 `ctx` 注入 `ctx.ok(data, message)` 统一响应封装（附带 `requestId` 与 `timestamp`）。
  - `pagination.js`：页码分页与游标分页通用参数解析器。
  - `transaction.js`：`withTransaction(fn)` 自动提交与异常自动回滚包装器，防止事务泄漏。
- `src/infra/`：外部依赖适配器：
  - `authToken.service.js`：AccessToken / RefreshToken 签发、Redis 会话族管理、Refresh Rotation 轮换、重放攻击检测与全族吊销、`HttpOnly` Cookie 设置/清除。
  - `storage.service.js`：GitHub 图床上传/删除适配器（带安全路径校验与超时控制）。
  - `mail.service.js`：SMTP 验证码发送器（带超时与脱敏日志）。
- `src/validators/`：按业务域拆分的 Joi 校验规则（`common` / `user` / `article` / `category` / `tag` / `favorite` / `route` / `dashboard`），`constant/schema.js` 仅作聚合重导出。
- `src/constant/`：`err.type.js` 收敛为 **12 个正交 `ErrorCode` 枚举**；`schema.js` 聚合重导出 `src/validators/`。
- `src/model/`：`index.js` 自动扫描 `*.model.js` 并执行 `associate(models)`。**全部 10 张表（含 `operation_logs`）主键与外键均为 `BIGINT UNSIGNED` 非自增雪花 ID，全库采用逻辑外键（关联均设 `constraints: false`，删除级联由 Service 在 `withTransaction` 内显式完成）**；`src/db/sequelize.js` 默认 `underscored: true`、`timestamps: true`、`paranoid: true`（硬删除表需显式设 `paranoid: false`）。
- `src/router/`：`index.js` 自动挂载全部路由模块（含 `health.router.js`、`operationLog.router.js` 及全部 `/api/v1/*` 业务路由；注意用户路由已统一命名为 `user.router.js`）。
- `src/middleware/`：含 `requestId`、`securityHeaders`、`errorCatch`、`rateLimit`、`operationLog`（声明式 AOP 审计日志：深度脱敏、超长正文截断、异步 Fail-Open 落库）、`auth`、`upload`、`validator` 及各业务前置校验。
- `src/controller/` & `src/service/`：Controller 仅做入参拆解、调用 Service、`ctx.ok` 响应与临时文件清理；Service 专注领域逻辑与数据访问。

## 接口开发、鉴权与数据库规范

1. **统一响应与 12 个正交错误码**：
   - 成功：统一调用 `ctx.ok(data, message)`，输出 `{ code: '200', data, message, requestId, timestamp }`。
   - 失败：直接 `throw AppError.badRequest/unauthorized/forbidden/notFound/conflict/business/tooManyRequests/upstream('明确提示文案')`，由顶层 `errorCatchMiddleware` → `errHandler` 统一映射为严格 RESTful HTTP 状态码与 12 个正交 `ErrorCode`（`40000`~`50200`）。**禁止**在 Controller 中写吞掉 500 堆栈的泛化 `catch`，未捕获系统异常统一落 `50000` 并写 `pino.error` 堆栈日志。
   - **操作审计日志**：所有新增关键写操作与安全认证路由须挂载 `auditLog({ module, action, description, targetType })`。
2. **鉴权、限流与防越权**：
   - `auth`：仅校验 `Authorization: Bearer <token>`、Redis 有效会话与黑名单/软删除状态（**不再于普通业务请求中隐式续期**；客户端收到 `401` 后显式调用 `POST /api/v1/auth/refresh` 走 Refresh Token Rotation）。
   - `optionalAuth`：允许游客放行，有合法 Bearer Token 时解析并注入 `ctx.state.user`。
   - `hadAdminPermission(level)`：校验 `ctx.state.user.role <= level`（`1` 超管、`2` 普管、`3` 普通用户、`4` 游客）。
   - **强制归属权校验**：用户资料修改仅作用于 `ctx.state.user.userId`；普通管理员（`role = 2`）修改/删除文章强制校验 `article.userId === currentUserId`，标签删改禁止触碰 `isBuiltin` 或已引用标签。
   - 登录、刷新、发送验证码、上传、阅读上报等敏感或写接口必须挂 `rateLimit(...)`。
3. **参数校验与文件上传顺序**：
   - 普通 JSON/Query 接口：`joiValidate(schema)`（支持 `query` / `body` / `params`）。
   - **含文件上传的 `multipart/form-data` 接口**：**必须将 `uploadMiddleware(...)` 置于 `joiValidate(...)` 之前**（全局 `koaBody` 未开 `multipart: true`），并在 Controller 的 `finally` 中调用 `clearCacheFiles(ctx.state.uploadedFilepaths)` 清理临时文件。
4. **Sequelize、Snowflake ID 与 Redis v5 规范**：
   - 任何跨表写操作统一使用 `withTransaction(async (transaction) => { ... })`，严禁手写裸事务遗漏 `rollback`。
   - 所有 Snowflake ID 比较与传递均使用 `String(id)`，禁止 `Number(id)` 或 `parseInt(id)`。
   - `Model.destroy({ where, transaction })` 的 `transaction` 必须放在同一个 options 对象内；严禁在 `Sequelize.literal(...)` 中拼接用户输入。
   - Redis v5（`redis@^5.8`）设置过期必须使用 `{ EX: seconds }` 对象语法并 `await`；`mGet` 必须传数组 `mGet([k1, k2])`。

## 变更地图：新增一个 `/api/v1` 资源接口

1. `src/model/xxx.model.js`：使用 `BIGINT.UNSIGNED` 雪花主键 + `attachSnowflakeIdHook`、合理复合索引、显式声明 `paranoid` 与 `associate`。生产变更同步追加 `migrations/` SQL 脚本。
2. `src/constant/err.type.js`：在对应业务段追加 5 位错误码（禁止重复码）。
3. `src/validators/xxx.validator.js`：新增 Joi Schema（ID 字段复用 `common.validator.js` 的 `snowflakeIdSchema`）并在 `constant/schema.js` 重导出。
4. `src/middleware/xxx.middleware.js`（按需）：编写存在性/唯一性/归属权前置校验。
5. `src/service/xxx.service.js`：从 `../model/index` 引入模型，封装 CRUD 与 `withTransaction`，导出单例。
6. `src/controller/xxx.controller.js`：调用 Service、返回 `ctx.ok(...)`、`finally` 清理上传临时文件。
7. `src/router/xxx.router.js`：挂载于 `/api/v1/<plural-resource>`，按 `rateLimit` → `auth` → `hadAdminPermission` → (`uploadMiddleware`) → `joiValidate` → 业务中间件 → Controller 顺序编排。
8. 同步更新 `docs/api-reference.md` 与 `web/src/api/services/<domain>/`，并补充 `serve/tests/` 单元测试。

## 休眠模块边界（Phase 7 范围）

- 评论与通知模块（`comment.controller.js` / `comment.router.js` / `comment.service.js` / `notification.service.js` / `app/socket.js`）由 `ENABLE_COMMENT_MODULE=false` 默认隔离（且已排除在 ESLint/Prettier 校验之外），待 Phase 7 统一按新表结构重构；无关任务中勿触碰。
