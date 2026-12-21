# yolo-blog Backend (`serve/`)

基于 **Node.js 24 + Koa 2 + Sequelize 6 + MySQL + Redis 5 + Pino** 的企业级个人博客后端服务（全链路 `/api/v1` RESTful API + 64 位雪花 ID + 零 Storage 双 Token 轮换认证）。

## 快速启动

要求：`Node >= 20.19.0`（推荐 `24`，见 `.nvmrc`）、MySQL 8+、Redis 6+。

1. **配置环境变量**：复制 `.env.example` 为 `.env` 并填写本地 MySQL、Redis、JWT、SMTP 与 GitHub 图床配置（`.env` 已被 `.gitignore` 忽略，**严禁提交**）：

```bash
cd serve
cp .env.example .env
npm install
```

2. **启动 MySQL 与 Redis**（以 macOS Homebrew 为例）：

```bash
brew services start mysql
brew services start redis
```

3. **启动服务**：

```bash
npm run dev
```

默认监听端口：`8090`。健康检查探针：

- 存活探针：`GET http://localhost:8090/health`
- 就绪探针：`GET http://localhost:8090/ready`（校验 MySQL 与 Redis 连通性）

> 生产环境请关闭 `DB_AUTO_SYNC=false`，使用 `npm run db:migrate`（`serve/scripts/db.js` + `schema_migrations` SHA-256 校验）管理数据库结构。

## 常用脚本

| 命令                          | 说明                                                                  |
| ----------------------------- | --------------------------------------------------------------------- |
| `npm run dev`                 | 跨平台开发热重载（`predev` 自动清理挂起/假死 `:8090` 进程）           |
| `npm run clean:port`          | 手动清理占用 `:8090` 的挂起/假死开发进程（加 `-- --force-own` 强替）  |
| `npm start`                   | 生产模式启动（`cross-env NODE_ENV=production node src/main.js`）      |
| `npm run check`               | 静态门禁：ESLint 9 + Prettier（0 error / 0 warning）                  |
| `npm test`                    | 运行 Node 原生 `node:test` 单元测试（`tests/**/*.test.js`，20/20）    |
| `npm run db:status`           | 查看迁移版本与 SHA-256 校验和状态                                     |
| `npm run db:migrate`          | 增量执行 `migrations/` 下待应用脚本                                   |
| `npm run db:seed`             | 导入 `sql/blog/` 初始种子数据                                         |
| `npm run db:reset`            | 非生产本地重建 10 张业务表 + `schema_migrations` + 种子（生产硬拦截） |
| `npm run lint:fix` / `format` | 自动修复代码规范与格式                                                |

## 核心架构特性

- **零 Storage 双 Token + Refresh Rotation**：AccessToken 仅由前端驻留内存，RefreshToken 存入 `HttpOnly; SameSite=Lax` Cookie 并与 Redis 会话族联动；单次使用轮换并自动检测重放攻击（触发整族会话吊销）。
- **64 位雪花 ID 与逻辑外键**：全部 10 张业务表（含 `operation_logs`）主键与逻辑外键均采用 `BIGINT UNSIGNED` 非自增雪花 ID（API 全链路 `string` 传输）、`ROW_FORMAT=DYNAMIC`，禁用物理外键（模型 `constraints: false`，Service `withTransaction` 显式级联）。
- **12 个正交 ErrorCode 与操作审计日志**：统一 `AppError` 语义工厂映射标准 HTTP 状态码；声明式 `auditLog` AOP 中间件对关键写/认证操作执行脱敏截断与 Fail-Open 异步落库，超管经 `/api/v1/admin/operation-logs` 查询与安全清理。
- **高可用与可观测性**：Joi 启动环境强校验（fail-fast）、`redis@5` 结构化配置与按需 Pub/Sub、`X-Request-Id` 全链路追踪、`pino` 结构化脱敏日志、Redis 限流、`/ready` 并行带超时探测（返回 `latencyMs`）、安全响应头与优雅停机（`SIGTERM`/`SIGINT`）。
- **清晰分层**：`common`（横切基础）→ `infra`（外部依赖适配）→ `validators`（领域校验）→ `middleware` → `controller` → `service` → `model`。

## 目录结构

```text
serve/
├── .env.example                     # 环境变量模板（含必填项与说明）
├── scripts/db.js                    # 零依赖数据库迁移与初始化 CLI
├── migrations/                      # 生产数据库 DDL 迁移脚本（雪花 ID + 逻辑外键 + 索引）
├── tests/                           # node:test 单元测试（20/20）
├── src/
│   ├── main.js                      # 入口：环境校验、Redis/DB 初始化、优雅停机
│   ├── app/                         # app.js（中间件链装配）、errHandler.js、socket.js
│   ├── config/                      # index.js（Joi 校验与分组配置）、config.default.js
│   ├── common/                      # AppError / idGenerator / logger / pagination / response / transaction / withTimeout
│   ├── infra/                       # authToken.service / storage.service / mail.service
│   ├── constant/                    # err.type.js（12 个正交 ErrorCode）、schema.js（聚合导出）
│   ├── validators/                  # 按业务域拆分的 Joi 校验规则
│   ├── db/                          # sequelize.js（连接池加固）与 redis.js（结构化配置 + 按需 Pub/Sub）
│   ├── middleware/                  # requestId / securityHeaders / errorCatch / rateLimit / auth / upload / operationLog 等
│   ├── model/                       # 10 张业务表 Sequelize 模型（全雪花 ID，constraints: false）
│   ├── router/                      # health.router + 全部 /api/v1/* 业务路由
│   ├── controller/                  # HTTP 入参拆解、ctx.ok 响应、临时文件清理
│   ├── service/                     # 核心领域逻辑与 withTransaction 显式级联事务
│   └── utils/                       # 通用辅助工具
├── eslint.config.js                 # ESLint 9 配置
└── package.json
```

完整接口契约与错误码字典参见 [docs/api-reference.md](../docs/api-reference.md)，全栈上手指南参见 [docs/project-onboarding.md](../docs/project-onboarding.md)，跨工具交接单参见 [docs/ai/HANDOFF.md](../docs/ai/HANDOFF.md)。
