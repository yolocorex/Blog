---
name: add-api-endpoint
description: 在后端 serve/（NestJS 11 + TypeScript 5.8 + PostgreSQL 16）下新增或修改符合企业级规范的 RESTful /api/v1 接口（含 class-validator DTO、Default-Deny 鉴权、12 码 AppError、@AuditLog AOP、短事务与 node:test 单测）。
---

# 新增后端 RESTful 接口（add-api-endpoint）

动手前先核对完整规范：[docs/backend-coding-standards.md](../../../../docs/backend-coding-standards.md)。

## 1. 模块化分层与单向依赖约定

严格遵循 `Controller -> Service -> TypeORM Repository / Infra` 单向依赖（ESLint 已开启物理拦截，Controller 严禁直接导入 `typeorm` 或 `database/entities`）：

- **DTO**：`serve/src/modules/<domain>/dto/<domain>.dto.ts`（使用 `class-validator` + `class-transformer`；64 位雪花 ID 统一挂载 `@IsSnowflakeId()`；纯类型用 `import type`，DTO 与 DI 注入类保留值导入）。
- **Service**：`serve/src/modules/<domain>/<domain>.service.ts`（承载业务规则、普通管理员资源归属校验、`TransactionService.runInTransaction` 短事务、`CacheService` 缓存失效与 `DomainEventBus.emitAsync` 事务后异步事件发布）。
- **Controller**：`serve/src/modules/<domain>/<domain>.controller.ts`（由于 `main.ts` 已设全局前缀 `api/v1`，`@Controller('tags')` 即对应 `/api/v1/tags`，切勿重复写 `'api/v1'`）。

## 2. 默认安全（Default-Deny）装饰器与短事务清单

1. **鉴权与 RBAC**：全局 `JwtAuthGuard` 默认拒绝未登录请求：
   - 完全公开接口必须显式挂 `@Public()`；游客降级接口挂 `@OptionalAuth()`；
   - 管理后台接口按需挂 `@Roles('super_admin')`、`@Permissions('admin:xxx')` 或 `@MinRoleLevel(2)`。
2. **限流、密码解密与文件上传**：
   - 高频/敏感接口挂 `@RateLimit({ prefix: '...', windowSeconds: 60, max: 15 })`；
   - 含加密密码字段挂 `@DecryptPasswords('password')`；
   - Multipart 上传挂 `@UploadFiles(config, maxMb)` 并在 Service `finally` 中调用 `clearCacheFiles(...)`。
3. **操作审计 AOP**：所有关键写操作与安全认证接口挂载声明式 `@AuditLog({ module, action, description, targetType })`。
4. **短事务铁律**：**严禁**在 `runInTransaction` 内部发起 GitHub 图床上传、SMTP 发信或 WS 推送；计数增减必须用 PostgreSQL 行内原子表达式 `GREATEST(col - 1, 0)`。

## 3. 错误处理与 TSDoc 注释

- 统一使用 `AppError` 12 个正交语义工厂（`serve/src/common/errors/app.error.ts`），严禁新增模块私有 5 位错误码或泛化 `catch` 吞堆栈。
- 类、Public 方法与复杂并发/安全逻辑必须补齐中文 TSDoc（`@param`、`@returns`、`@throws {AppError}`）。

## 4. 跨端同步与验证门禁

1. 同步登记 `serve/src/modules/api-docs/catalog/*.catalog.ts`，并更新 [docs/api-reference.md](../../../../docs/api-reference.md) 与前端 `web/src/api/services/<domain>/{types,index}.ts`。
2. 在 `serve/tests/` 下补充 TypeScript `node:test` 单元测试。
3. 在 `serve/` 下运行：`npm run check && npm run build && npm test`（须 0 error / 0 warning 且全量单测通过）。
