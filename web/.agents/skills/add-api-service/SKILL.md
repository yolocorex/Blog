---
name: add-api-service
description: 在前端 web/src/api/services/<domain>/ 下新增或修改对接后端 RESTful /api/v1 的强类型接口服务。
---

# 新增前端 API 服务（add-api-service）

## 1. 先核对后端真实契约

打开对应的后端文件（注意后缀为 `*.router.js`）：
- `serve/src/router/<domain>.router.js`
- `serve/src/validators/<domain>.validator.js`
- `docs/api-reference.md`

确认：
- 路径位于 `/api/v1/*`（前端 `httpInstance` 的 `baseURL` 已通过 `VITE_API_BASE_URL=/yolo/api/v1` 配置，**service 内只需写相对路径，如 `/articles`、`/admin/operation-logs`**）；
- 所有实体 ID（主键、外键、查询参数、响应字段）统一为 `EntityId`（`string`），严禁声明为 `number`；
- 成功响应结构为 `CommonResponse<T>`：`{ code: '200', data: T, message: string, requestId: string, timestamp: number }`；
- 失败由 `src/api/http/index.ts` 按 HTTP 状态码与 12 个正交 `ErrorCode`（含 `409`/`422` 兜底）统一处理，特殊业务错误可在调用方捕获展示后端 `message`。

## 2. 目录与文件规范

在 `web/src/api/services/<domain>/` 下维护两个文件：

- `types.ts`：定义请求参数 DTO 与响应 VO（复用 `EntityId`、`PageParams`、`PageResult<T>` 等公共类型）。
- `index.ts`：导出语义化 API 函数，统一通过 `@/api/http` 发起请求，明确泛型返回类型与缓存/取消配置（如需）。

```ts
// web/src/api/services/example/types.ts
import type { EntityId } from '@/api/http/types';

export interface ExampleItem {
  id: EntityId;
  name: string;
  createdAt: string;
}
```

## 3. 安全与认证约定

- 严禁手动从 `localStorage` / `sessionStorage` 读写 Token；`httpInstance` 自动从内存 `src/api/http/tokenStore.ts` 注入 `Authorization: Bearer <token>` 并携带 `withCredentials: true`（HttpOnly Cookie）。
- 并发 `401` 刷新与重放由 `src/api/http/refresh.ts`（Single-Flight）统一完成，业务 service 无需自行重试刷新。

## 4. 验证

- 在 `web/` 下运行 `npm run check && npm test`；
- 若新增了公共导出或修改了契约，同步检查 `docs/api-reference.md` 与调用页面。
