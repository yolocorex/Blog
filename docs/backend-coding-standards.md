# 后端企业级编码与多人协同开发规范（NestJS + TypeScript 5.8 + PostgreSQL 16）

> [!IMPORTANT]
> 本规范为 `yolo-blog` 后端服务（`serve/`）的**工程强制基线**，适用于所有多人协同功能开发、数据库变更与 Code Review。核心架构红线与编译器/ESLint 规则已通过双端 Git Hooks（`pre-commit` / `commit-msg` / `pre-push`）自动化强制守护。

---

## 1. 技术栈与工具链对齐基线

为降低全栈团队在前端（`web/`）与后端（`serve/`）之间切换的心智负担，双端核心语言与静态检查工具版本严格对齐：

| 维度 | 版本 / 方案 | 工程约束说明 |
| --- | --- | --- |
| **Node.js 运行时** | `>= 20.19.0`（推荐 `24`） | 统一参考 `serve/.nvmrc` |
| **TypeScript** | `~5.8.3`（与 `web/` 完全一致） | 开启 `strict: true`、`noUnusedLocals`、`noUnusedParameters`、`noImplicitOverride` |
| **应用框架** | NestJS `^11.0.0` | 模块化 DI 容器、`@nestjs/platform-express` + 原生 `ws` 实时网关 |
| **数据库与 ORM** | PostgreSQL `16` + TypeORM `^0.3` + `pg` | 全库 21 张业务表统一 64-bit 雪花主键、`TIMESTAMPTZ`、`JSONB`、禁用物理外键 |
| **缓存与消息总线** | Redis `^5.8.0` | 结构化配置连接、Single-Flight 热点缓存、Lua 原子限流、Pub/Sub 多实例广播 |
| **代码门禁** | ESLint `^9.34` + `typescript-eslint@^8.41` + Prettier `^3.6` | 开启 `projectService: true` 类型感知校验，必须 **0 error / 0 warning** |
| **测试框架** | `tsc -p tsconfig.spec.json` + Node 原生 `node:test` | 完整保留 `emitDecoratorMetadata` 验证 NestJS DI 装配，内存 Mock 秒级回归 |

---

## 2. 模块化分层与低耦合架构规范

### 2.1 单向依赖流与物理分层

后端严格遵循**单向依赖架构**，严禁跨层逆向调用或循环依赖（`forwardRef` 在本仓库视为架构坏味道，**全面禁止**）：

```mermaid
flowchart TD
  Client["HTTP / WebSocket 客户端"]
  Pipeline["全局管道层\nRequestIdInterceptor -> JwtAuthGuard -> RbacGuard -> RateLimitGuard\n-> Pre-Interceptor(Decrypt/Upload) -> ValidationPipe"]
  Controller["Controller 协议适配层\n仅负责路由装饰器、DTO 绑定、响应文案声明"]
  Service["Service 领域服务层\n承载业务规则、归属权校验、TransactionService 短事务编排"]
  EventBus["DomainEventBus 进程内事件总线\n主事务 Commit 后异步派发通知与 WS 广播"]
  DataInfra["数据与外部基础设施层\nTypeORM Repository / CacheService / RedisService / StorageService / MailService"]

  Client --> Pipeline --> Controller --> Service
  Service --> DataInfra
  Service -.->|"emitAsync (Post-Commit)"| EventBus
  EventBus -.->|"零耦合订阅"| NotificationAndWs["NotificationService / RealtimeGatewayService"]
```

> [!WARNING]
> **ESLint 自动化架构护栏（`serve/eslint.config.mjs`）**：
> 1. `src/modules/**/*.controller.ts` **严禁导入** `typeorm` 或 `database/entities` —— 所有数据库查询与事务必须封装在同模块的 `*.service.ts` 中。
> 2. `src/common/**`、`src/config/**`、`src/database/**` **严禁反向导入** `modules/`、`infra/` 或 `realtime/`；若底层守卫/拦截器需要调用上层能力（如 `RbacGuard` 查角色权限码、`OperationLogInterceptor` 写审计表），必须通过 `Symbol` 注入令牌（DI Token）依赖反转。

### 2.2 目录职责与文件拆分阈值

```text
serve/src/
├── main.ts                  # 启动引导、全局管道装配、WS 挂载与 SIGINT/SIGTERM 优雅停机
├── app.module.ts            # 根模块组装与全局 Guard / Interceptor / Filter 注册
├── config/                  # 启动期环境变量 Fail-Fast 强校验与 PG/Redis 结构化配置
├── common/                  # 零业务耦合横切底座（AppError、Snowflake、Pino 脱敏日志、DomainEventBus、装饰器、DTO、守卫、拦截器、过滤器）
├── database/                # PostgreSQL TypeORM Entities（按 RBAC/内容/社交/治理 4 域内聚）、TransactionService、RedisService、CacheService
├── infra/                   # 外部适配器与安全基础设施（双 Token Rotation、防暴破锁定、禁言校验、RSA 密码加解密、AES 文章加密、SMTP、GitHub 图床）
├── realtime/                # 原生 ws WebSocket 网关（连接限额、发送背压保护、心跳探活、Redis Pub/Sub 跨节点同步）
└── modules/                 # 17 个高内聚业务模块（health / site-setting / role / route / dict / operation-log / auth-user / category / tag / article / favorite / notification / comment / dm / announcement / dashboard / api-docs）
```

- **单文件体积护栏**：单个 `.ts` 文件建议控制在 **500 行以内**（复杂核心领域 Service 上限不超过 700 行）。当控制器端点超过 12 个或含大段纯计算/静态配置时，必须按子职责拆分（例如 `auth-user/` 拆分为 `app-init.controller.ts`、`auth.controller.ts`、`user.controller.ts`；`api-docs/` 目录按业务域拆分为 `catalog/*.catalog.ts`）。

---

## 3. TypeScript 严格类型与代码风格规范

1. **零 `any` 铁律**：
   - 全局开启 `@typescript-eslint/no-explicit-any: 'error'`。
   - 处理外部未知输入（如 `catch (err: unknown)`、第三方 Webhook、JSON 解析）一律声明为 `unknown`，再通过 `instanceof`、`isAppError(err)` 或自定义类型谓词（Type Predicate，如 `isValidEntityId(val): val is EntityId`）安全收窄。
2. **区分值导入与纯类型导入（保护 NestJS DI 元数据）**：
   - 开启 Type-Aware `@typescript-eslint/consistent-type-imports`（配合 `parserOptions.projectService: true`）。
   - **纯接口与类型**（如 `EntityId`、`AuthUserClaims`、`Repository`、`EntityManager`、`Request`、`Response`）必须使用 `import type`。
   - **NestJS 构造器注入的 Service 类**以及**控制器 `@Body()` / `@Query()` 装饰的 DTO 类**必须保留**值导入**，切勿手写改为 `import type`，否则 TypeScript 编译后会擦除运行时类引用导致 DI 注入或 `ValidationPipe` 失效！
   - **严禁用 `tsx` / `esbuild` 直接启动 NestJS 应用或运行 DI 测试**：`esbuild` 不支持生成 `emitDecoratorMetadata`（`design:paramtypes`），会导致未显式标注 `@Inject()` 的构造参数（如 `Reflector`、各领域 `Service`）在运行时变为 `undefined` 并抛出 `UndefinedDependencyException`。开发启动必须走 `nest start --watch`，构建走 `nest build`，测试走 `tsc -p tsconfig.spec.json`（三套增量缓存文件 `tsBuildInfoFile` 物理隔离；`tsx` 仅限用于无装饰器依赖注入的独立运维脚本 `scripts/db.ts`）。
3. **64-bit 雪花 ID 全链路 `string`（ADR-002）**：
   - PostgreSQL `BIGINT`（8 字节有符号整数，上限约 `9.22 × 10^18`）超出 JavaScript `Number.MAX_SAFE_INTEGER`（`2^53 - 1`）。
   - 所有主键与逻辑外键在 Entity、DTO、Service、JSON 响应中统一使用 `EntityId`（`type EntityId = string`）。**严禁**对 ID 调用 `Number(id)` 或 `parseInt(id, 10)`；需数值比大小时（如私聊规范对 `canonicalUserPair`）一律使用原生 `BigInt(id)`。
   - 注意：`pg` 驱动对 `COUNT(*)` / `SUM(...)` 聚合列同样返回 `string`，聚合统计数值出参须显式使用 `Number(row.cnt || 0)` 转为安全整数。
4. **禁 `console.*` 与敏感日志脱敏**：
   - `src/**/*.ts` 全面开启 `no-console: 'error'`。所有日志必须注入 `AppLoggerService`（底层封装 `pino` 并通过 `AsyncLocalStorage` 自动挂载当前请求的 `requestId`，同时自动脱敏 `password`、`token`、`cookie`、`authorization` 等敏感路径）。

---

## 4. 默认安全（Default-Deny）、鉴权与统一错误处理规范

### 4.1 默认拒绝的声明式鉴权体系

全局注册 `JwtAuthGuard` + `RbacGuard` + `RateLimitGuard`，**新增任何 Controller 接口默认均要求携带有效 Bearer AccessToken**：

| 场景 | 必挂装饰器组合 | 示例 |
| --- | --- | --- |
| 完全公开只读/认证入口 | `@Public()` | `@Public() @Get('articles/hot')` |
| 游客可访问、登录态增强 | `@OptionalAuth()` | `@OptionalAuth() @Get('app/init')` |
| 限定角色等级（1 超管 / 2 普管） | `@MinRoleLevel(2)` | `@MinRoleLevel(2) @Post('articles')` |
| 限定角色编码 | `@Roles('super_admin')` | `@Roles('super_admin') @Controller('admin/roles')` |
| 限定细粒度菜单/按钮权限码 | `@Permissions('admin:comments')` | `@Permissions('admin:comments') @Get('admin/comments')` |
| 高频或敏感写接口防刷 | `@RateLimit({ prefix, windowSeconds, max })` | `@RateLimit({ prefix: 'auth_strict', windowSeconds: 60, max: 15 })` |
| 关键写操作与安全动作审计 | `@AuditLog({ module, action, description, targetType })` | 自动脱敏快照并异步 Fail-Open 写入 `operation_logs` |

### 4.2 DTO 白名单防越权（Mass Assignment 防御）

- 所有请求体（`@Body()`）与复杂查询参数（`@Query()`）必须定义 `class-validator` DTO 类。
- 全局 `ValidationPipe` 已开启 `whitelist: true` 与 `transform: true`：任何未在 DTO 中声明的字段（例如普通用户在修改个人资料时恶意注入 `roleId: '1'` 或 `banned: false`）均会被自动静默剥离，从根源阻断水平与垂直越权（IDOR）。
- 涉及密码传输的接口必须挂载 `@DecryptPasswords('password')`（或 `['oldPassword', 'newPassword']`），在 `ValidationPipe` 执行前原地解密 `enc:v1:<keyId>:<base64>` RSA-OAEP-256 密文信封。

### 4.3 12 个正交错误码与 `AppError` 工厂（ADR-004）

- 业务层抛错统一使用 `AppError` 静态语义工厂（如 `throw AppError.notFound('文章不存在')`、`throw AppError.conflict('角色编码已存在')`、`throw AppError.business('验证码错误')`）。
- **严禁**新增模块私有 5 位错误码；**严禁**在 Controller 中用无区分 `try / catch` 吞掉未知异常并返回笼统报错。未预期系统异常统一交由全局 `AllExceptionsFilter` 记录完整错误堆栈，并对外返回脱敏的 HTTP `500` + `code: '50000'`。

---

## 5. 高并发与 PostgreSQL 16 性能工程规范

### 5.1 短事务铁律（Zero External I/O Inside Transactions）

> [!CAUTION]
> **严禁在 `TransactionService.runInTransaction(async (manager) => { ... })` 回调内部发起任何外部网络 I/O 或慢操作**（包括 GitHub 图床上传/删除、SMTP 邮件发送、Redis Pub/Sub 广播、耗时加密运算）！
> 外部慢 I/O 会导致 PostgreSQL 行锁与连接池连接被长时间占死，高并发下数秒内即可拖垮整库连接池。

标准三段式写操作范式：
1. **事务前**：完成权限校验、唯一性预检及外部图床上传（记录已上传 URL 以便失败补偿）；
2. **短事务内**：仅执行纯 PostgreSQL 表写入、逻辑外键关联同步与行内原子计数更新（耗时控制在 `< 15ms`）；
3. **事务提交后（Post-Commit）**：主动失效关联 Redis 缓存、通过 `DomainEventBus.emitAsync(...)` 异步派发站内信与 WebSocket 广播、异步清理替换下来的旧图片；若第 2 步事务抛错回滚，在 `catch` 中调用 `storageService.cleanupGitHubImageSafely(...)` 异步回收新上传的孤儿图片。

### 5.2 热点缓存防击穿 / 防雪崩 / 防穿透（`CacheService`）

- 读多写少高频接口（全站配置 `/site/config`、动态路由与 RBAC 权限码、数据字典 `/dicts`、未读通知汇总、仪表盘聚合）统一通过 `CacheService.getOrSet(key, ttlSec, loader, options)` 访问：
  - **Single-Flight 并发回源合并**：热点 Key 失效瞬间涌入的并发请求在进程内共享同一个回源 `Promise`，对 PostgreSQL 仅产生 **1 次** 查询；
  - **TTL 随机抖动（Jitter）**：自动叠加 `0 ~ 10%` 随机过期偏移，避免批量缓存同时失效；
  - **禁止阻塞命令**：批量按前缀清理缓存必须调用基于非阻塞游标的 `cacheService.delByPrefix(prefix)`（底层使用 `SCAN`），**严禁在生产代码中使用 `KEYS *`**。

### 5.3 PostgreSQL 高性能查询与并发计数规范

1. **SQL 原子计数器**：浏览量、收藏数、点赞数、评论回复数、私聊未读数的增减**严禁“先 SELECT 读出数值、JS 加减后再 UPDATE 写回”**，必须使用 PostgreSQL 行级原子表达式并配合 `GREATEST(..., 0)` 防止并发下溢为负数：
   ```ts
   await manager
     .createQueryBuilder()
     .update(ArticleEntity)
     .set({ favoriteCount: () => 'GREATEST(favorite_count - 1, 0)' })
     .where('id IN (:...ids)', { ids })
     .execute();
   ```
2. **并发幂等写入**：关注、收藏、点赞、已读回执、私聊规范会话创建等幂等动作，统一使用联合唯一索引 + `.orIgnore()`（即 PostgreSQL `INSERT ... ON CONFLICT DO NOTHING`），依靠返回值判断是否真实新增，避免高并发双击抛 `23505` 异常。
3. **列表禁查大字段与游标分页**：
   - 文章列表与收藏列表**必须显式排除 `TEXT content` 字段**；后台多条件翻页优先采用“第 1 步仅查当前页主键 `id` + 第 2 步 `WHERE id IN (...)` 加载关联元数据”的两步延迟关联法，标签筛选使用 `EXISTS (SELECT 1 FROM article_tags ...)` 避免多对多 `JOIN` 行膨胀。
   - 前台无限滚动流与私聊历史消息优先采用基于复合索引的 **Keyset 游标分页（`limit + 1` 探测 `hasMore`）**，消除深翻页 `OFFSET` 性能退化。
4. **全库逻辑外键与迁移不可变纪律（ADR-003 / ADR-009）**：
   - 所有 TypeORM 关联保持 `createForeignKeyConstraints: false`，禁止在迁移 SQL 中添加物理 `FOREIGN KEY`。
   - 结构变更必须在 `serve/migrations/` 下新增递增命名脚本 `YYYYMMDD_NNN_<desc>.sql`，**严禁修改已执行过的历史迁移脚本**（`scripts/db.ts` 会校验 `schema_migrations` 中的 SHA-256 指纹）。

---

## 6. 企业级 TSDoc 代码注释规范（Why over What）

高质量注释的核心价值是**解释业务意图、并发/安全不变量与架构权衡（Why）**，而非逐行翻译 TypeScript 语法（What）：

1. **文件头模块说明（`@fileoverview`）**：每个 `.ts` 文件顶部必须包含 `@fileoverview` 简述模块职责，核心服务建议附 `@description` 列出关键安全或高并发设计不变量。
2. **Public API 契约注释**：所有导出的纯函数、`Service` 公共方法、自定义装饰器必须编写中文 TSDoc，按需标注 `@param`、`@returns` 与 `@throws {AppError}`（注明触发的正交错误码，如 `` `40300` `` / `` `40900` ``）。
3. **关键复杂逻辑行内注释**：在并发竞态处理、密码学信封拼装、SQL 窗口函数、缓存失效时机、跨表级联顺序等非直观代码处，必须写明原因。
4. **整洁度红线**：严禁提交注释掉的废弃代码块（Git 历史已完整留存）；若确有临时阶段性待办，统一使用 `// TODO(作者名): 具体上下文与计划清理条件`。

**标准示例**：

```ts
/**
 * 在单一短事务内幂等切换文章收藏状态并原子维护收藏计数
 *
 * @description
 *   为什么采用 orIgnore + 差集原子更新而非直接 count(*) 回填：
 *   高并发双击收藏时，PostgreSQL `ON CONFLICT DO NOTHING` 可无锁忽略重复行，
 *   仅当 `identifiers.length > 0` 确认真实插入成功时才触发 `favorite_count + 1`，兼顾 O(1) 写入吞吐与计数零漂移。
 *
 * @param operator 当前已认证用户上下文
 * @param articleIds 目标文章雪花 ID 列表（单次上限 100）
 * @param action `'add'` 收藏 | `'remove'` 取消收藏
 * @returns 空载荷 `null`
 * @throws {AppError} `40400` 包含不存在的目标文章 ID
 */
```

---

## 7. 多人协同工作流与 PR 准入自检清单（Checklist）

### 7.1 新增业务模块/接口标准六步法

1. **定义实体与迁移（如需改表）**：在 `src/database/entities/` 更新对应领域实体并在 `ALL_ENTITIES` 注册；编写 `serve/migrations/YYYYMMDD_NNN_<desc>.sql` 并运行 `npm run db:migrate`。
2. **编写强类型 DTO**：在 `src/modules/<domain>/dto/` 定义请求入参 DTO，雪花 ID 统一挂载 `@IsSnowflakeId()`。
3. **实现领域 Service**：封装数据库读写、资源归属权校验、`TransactionService.runInTransaction` 短事务、`CacheService` 缓存失效与 `DomainEventBus.emitAsync` 领域事件发布。
4. **实现薄层 Controller**：挂载 `@Public()` / `@MinRoleLevel()` / `@Permissions()`、`@RateLimit()`、`@AuditLog()`、`@ResponseMessage()`，并在 `AppModule` 注册模块。
5. **同步接口目录与跨端文档**：在 `src/modules/api-docs/catalog/*.catalog.ts` 对应分片登记接口元数据，同步更新 `docs/api-reference.md` 与前端 `web/src/api/services/<domain>/`。
6. **补充单元测试**：在 `serve/tests/` 下补充 DTO 边界、权限规则与核心逻辑的 `node:test` 用例。

### 7.2 提交与 Pull Request 10 项必检清单

在提交代码或发起 PR 前，开发者必须在本地确认以下全部检查项通过：

- [ ] **1. 零裸 `any` 与纯类型分离**：无 `any`、无 `console.*`，DI 注入类与 DTO 类保持值导入，接口类型使用 `import type`。
- [ ] **2. 默认安全鉴权**：新增公开接口是否已显式标注 `@Public()` 或 `@OptionalAuth()`？管理接口是否配置了 `@Roles` / `@Permissions` / `@MinRoleLevel` 及普通管理员资源归属权校验？
- [ ] **3. 雪花 ID 精度安全**：全链路是否保持 `string`（`EntityId`），无 `Number(id)` / `parseInt(id)`？
- [ ] **4. 短事务合规**：`runInTransaction` 内是否绝对不包含 HTTP 请求、图床上传、发邮件或 WS 推送？
- [ ] **5. 并发与大数据字段安全**：列表查询是否排除了大字段 `content`？计数器增减是否使用了 SQL 原子表达式？
- [ ] **6. 操作审计覆盖**：关键写操作与安全操作是否挂载了 `@AuditLog(...)`？
- [ ] **7. 企业级 TSDoc 注释**：新增类、Public 方法与复杂并发/安全逻辑是否具备清晰的中文 TSDoc？
- [ ] **8. 敏感信息零泄露**：确认未硬编码任何真实密码/Token/密钥，未改动或提交 `serve/.env`。
- [ ] **9. 后端全量门禁全绿**：执行 `cd serve && npm run check && npm run build && npm test` 全部 `0 error / 0 warning` 通过。
- [ ] **10. AI 上下文门禁通过**：若更新了架构、脚本或文档路径，执行 `node scripts/check-ai-context.mjs` 退出码为 `0`。
