---
name: add-api-endpoint
description: 在后端 serve/ 下新增或修改符合企业级规范的 RESTful /api/v1 接口（含 Joi 校验、12 码 AppError、审计日志 AOP、事务级联与单测）。
---

# 新增后端 RESTful 接口（add-api-endpoint）

## 1. 分层与命名约定

严格遵循 `router -> middleware -> controller -> service -> model` 分层：

- 路由：`serve/src/router/<domain>.router.js`（前缀 `/api/v1/<resource>`，后缀固定 `.router.js`）
- 校验器：`serve/src/validators/<domain>.validator.js`（Joi schema，64 位雪花 ID 统一按数字字符串校验）
- 控制器：`serve/src/controller/<domain>.controller.js`（薄层，调用 service，成功使用 `ctx.ok(data, message)`）
- 服务层：`serve/src/service/<domain>.service.js`（业务规则、归属校验、跨表写操作包在 `withTransaction` 内）

## 2. 中间件顺序与安全清单

1. **认证与权限**：受保护接口先挂 `auth`，管理接口按角色等级挂 `hadAdminPermission(role)`（`1` 超管 / `2` 普通管理员 / `3` 普通用户；普通管理员须校验资源归属权）。
2. **限流**：登录、注册、发邮件、上传等高风险入口挂载限流中间件。
3. **文件上传与参数校验顺序**：**涉及上传的接口必须将 `uploadMiddleware` 放在 `joiValidate` 之前**，确保 multipart 表单字段已被解析。
4. **操作审计 AOP**：所有关键写操作与认证安全操作挂载声明式 `auditLog`：
   ```js
   auditLog({
     module: 'article', // auth|user|article|category|tag|route|upload|audit
     action: 'update',
     description: '更新文章',
     targetType: 'article'
   });
   ```
   确保审计写入走异步 Fail-Open，脱敏敏感字段（密码/Token/验证码/Cookie）并截断长正文。

## 3. 错误处理（12 个正交 ErrorCode）

- 仅使用 `serve/src/common/AppError.js` 提供的语义工厂（如 `AppError.badRequest()`、`AppError.forbidden()`、`AppError.notFound()`、`AppError.conflict()`、`AppError.business()`）。
- **严禁**新增碎片化 5 位模块 CRUD 错误码。
- **严禁**在 Controller 中使用泛化 `catch` 吞掉异常堆栈并返回笼统 500 文案，直接抛出交由全局 `errHandler` 映射 HTTP 状态码与 `requestId`。

## 4. 跨端同步与验证

1. 同步更新 [docs/api-reference.md](../../../../docs/api-reference.md) 与前端 `web/src/api/services/<domain>/{types,index}.ts`。
2. 在 `serve/tests/` 补充 `node:test` 单元测试（至少覆盖参数校验、权限边界与核心成功/失败路径）。
3. 在 `serve/` 下运行：
   ```bash
   npm run check && npm test
   ```
   须 0 error / 0 warning 且全部单测通过。
