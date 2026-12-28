# serve/AGENTS.md

本文件为后端（`serve/`）专属协作规则，补充根级 [AGENTS.md](../AGENTS.md)。完整多人协同编码、高并发、低耦合与 TSDoc 注释规范见 [docs/backend-coding-standards.md](../docs/backend-coding-standards.md)；完整接口契约见 [docs/api-reference.md](../docs/api-reference.md)。

## 工程基线与跨平台命令

- **运行时与包管理**：`Node >= 20.19.0`（推荐 `24`，见 [.nvmrc](./.nvmrc)）、统一使用 `npm`；全仓纯 TypeScript 编写，零 `.js` 混编。
- **技术栈**：**NestJS 11** + **TypeScript `~5.8.3`**（与 `web/` 完全一致，`strict: true`）+ **TypeORM `^0.3` (`pg`)** + **PostgreSQL 16** + **Redis 5** + `class-validator` / `class-transformer` + `jsonwebtoken` + `bcryptjs` + `pino` + `ws` + `nodemailer` + `archiver` + `node:test`。
- **常用命令（在 `serve/` 下执行）**：

| 用途                 | 命令                                                        | 说明                                                                        |
| -------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------- |
| 启动开发服务         | `npm run dev` / `npm run start:debug`                       | `cross-env NODE_ENV=development nest start --watch`（保留完整装饰器元数据） |
| 构建生产产物         | `npm run build`                                             | `clean && check && nest build`（输出 `dist/`）                              |
| 启动生产服务         | `npm start`                                                 | `cross-env NODE_ENV=production node --enable-source-maps ./dist/main.js`    |
| 全量静态门禁（必跑） | `npm run check`                                             | Type-Aware ESLint 9 + `tsc --noEmit` + Prettier（**0 error / 0 warning**）  |
| 单元测试（必跑）     | `npm test`                                                  | `tsc -p tsconfig.spec.json` + `node:test`（含 DI 元数据校验，**60/60**）    |
| PostgreSQL 迁移运维  | `npm run db:status` / `db:migrate` / `db:seed` / `db:reset` | 基于 `scripts/db.ts` 与 `schema_migrations`（`db:reset` 硬禁生产环境）      |

## 企业级分层与请求管道（`src/`）

- **请求执行顺序**：`securityHeadersMiddleware` → `cookieParser` → `RequestIdInterceptor`（`AsyncLocalStorage` 绑定 `requestId`）→ `JwtAuthGuard`（默认安全拦截 + Redis `MGET` 会话校验）→ `RbacGuard`（`@Roles` / `@MinRoleLevel` / `@Permissions`）→ `RateLimitGuard`（Redis Lua 单 RTT 原子限流）→ 前置方法拦截器（`@DecryptPasswords` / `@UploadFiles`）→ 全局 `ValidationPipe`（`whitelist: true` 防参数污染）→ `Controller` → `Service` → `ResponseTransformInterceptor` → `OperationLogInterceptor`（异步脱敏审计）→ `AllExceptionsFilter`（12 个正交错误码映射）。
- **核心目录职责**：
  - `src/config/`：`env.validation.ts` 启动期强校验 `PG_*` / `REDIS_*` / `JWT_SECRET`，结构化导出连接池与 `statement_timeout` 配置。
  - `src/common/`：零业务耦合横切层（`AppError` 12 语义工厂、64-bit `SnowflakeGenerator`、`AppLoggerService`、`DomainEventBus`、声明式装饰器、管道、守卫、拦截器、过滤器）。
  - `src/database/`：21 张表 TypeORM Entities（`rbac` / `content` / `social` / `governance` 四域）、`TransactionService`、`RedisService`、`CacheService`（进程内 Single-Flight + TTL 抖动 + Null 哨兵）。
  - `src/infra/`：`AuthTokenService`（双 Token 轮换与 `40102` 重放吊销）、`LoginSecurityService`（阶梯防暴破锁定）、`BanSecurityService`、`PasswordCryptoService`（RSA-OAEP-256）、`ArticleCryptoService`（AES-256-GCM）、`MailService`、`StorageService`。
  - `src/realtime/`：`RealtimeGatewayService` 原生 `ws` 网关（单用户 5 连接上限、1MB 背压阈值、30s 心跳、Redis Pub/Sub 跨实例广播）。
  - `src/modules/`：17 个业务领域模块（单向依赖，零 `forwardRef`）。

## 多人协同硬红线

1. **单向依赖护栏**：Controller 严禁导入 `typeorm` 或 `database/entities`；`common`/`config`/`database` 严禁反向导入 `modules`/`infra`/`realtime`。
2. **保护 NestJS DI 元数据**：纯类型使用 `import type`，但构造器注入的 Service 类与 `@Body()` / `@Query()` DTO 类**必须保留值导入**；同时 NestJS 应用启动与测试编译统一走官方 `nest` / `tsc`（严禁用基于 `esbuild` 的 `tsx` 直接启动 `src/main.ts`，因为 `esbuild` 不生成 `emitDecoratorMetadata` 会导致 DI 报 `UndefinedDependencyException`）。
3. **默认安全鉴权**：新增公开接口必须显式挂 `@Public()` 或 `@OptionalAuth()`；敏感写操作必挂 `@AuditLog(...)`。
4. **短事务与高并发规范**：`TransactionService.runInTransaction` 内部严禁执行图床上传、发邮件或 WS 广播；文章列表禁查 `TEXT content`；计数器更新必须用 PostgreSQL 原子表达式（如 `GREATEST(favorite_count - 1, 0)`）。
5. **企业级 TSDoc 注释**：所有类、Public 方法与复杂并发/加密/安全逻辑必须编写符合 [docs/backend-coding-standards.md](../docs/backend-coding-standards.md) 的中文 TSDoc 注释。
