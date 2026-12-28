# 文章阅读量原子统计与防刷设计（Article View Count）

> 状态：企业级生产就绪。本文档与当前 `serve/`（NestJS 11 + TypeScript 5.8 + TypeORM + PostgreSQL 16 + Redis Lua 限流）及 `web/`（React 18 + TypeScript 5.8）源码保持严格同步。

## 1. 背景与设计目标

将阅读量统计从详情读取接口 `GET /api/v1/articles/:id` 中彻底解耦为**独立幂等/防刷上报接口 `POST /api/v1/articles/:id/views`**：

1. **高并发无锁原子计数**：直接在 PostgreSQL 行级执行 `view_count = view_count + 1` 原子更新，杜绝“先读后改再写（Read-Modify-Write）”在并发请求下互相覆盖丢数。
2. **读写职责分离**：`GET /api/v1/articles/:id` 保持纯读与 AES-256-GCM 正文信封下发，避免写锁拖慢高频阅读响应。
3. **双端协同防刷**：前端通过 **3 秒有效停留阈值 + `sessionStorage` 按天去重**过滤误触与刷新；后端通过 **`@RateLimit` Redis Lua 单 RTT 原子限流**拦截脚本高频刷量。

---

## 2. 端到端链路

```text
1. 前端打开详情：GET /yolo/api/v1/articles/:id ──> 纯读返回详情 + AES-256-GCM 正文信封
2. 有效阅读确认：文章 ID 校验一致 + 停留满 3s + 当日会话未上报
3. 异步上报计数：POST /yolo/api/v1/articles/:id/views ──> Redis Lua 限流校验 ──> PG 行内原子 +1
```

---

## 3. 后端实现（`serve/`）

### 3.1 控制器路由与限流守卫 [article.controller.ts](../../serve/src/modules/article/article.controller.ts)

- 路由签名：`POST /api/v1/articles/:id/views`
- 声明式横切装饰器：
  - `@Public()`：允许未登录游客正常贡献阅读量；
  - `@RateLimit({ windowSec: 60, max: 60, keyPrefix: 'rl:article-view' })`：由全局 `RateLimitGuard` 调用 Redis Lua 脚本按真实客户端 IP 实施每分钟最多 60 次单 RTT 原子频控，超限直接抛 `42900`；
  - `@Param('id', SnowflakeIdPipe)`：在进入业务层前校验 64 位雪花 ID 字符串合法性，非法直接拦截抛 `40000`。

### 3.2 服务层 PostgreSQL 原子自增 [article.service.ts](../../serve/src/modules/article/article.service.ts)

- 通过 TypeORM QueryBuilder 生成参数化 PostgreSQL 原子更新语句：
  ```ts
  const result = await this.articleRepo
    .createQueryBuilder()
    .update(ArticleEntity)
    .set({ viewCount: () => 'view_count + 1' })
    .where('id = :id AND status = 1 AND deleted_at IS NULL', { id: articleId })
    .execute();
  ```
- 仅对**已发布（`status = 1`）且未软删除**的文章累加计数；若受影响行数为 `0`，抛出 `AppError.notFound('文章不存在或未发布')`（`40400`）。

---

## 4. 前端实现（`web/`）

### 4.1 API 服务定义 [web/src/api/services/article/index.ts](../../web/src/api/services/article/index.ts)

- 请求路径：`POST /articles/${articleId}/views`（经 Vite `/yolo/api/v1` 代理）；
- 配置 `customizeOpt: { autoCancelRequests: false }`，防止用户在请求发出瞬间切换路由导致在途统计请求被全局取消器误中断。

### 4.2 延迟防抖与同日去重 Hook [useArticleViewReport.ts](../../web/src/hooks/useArticleViewReport.ts)

- 页面接线：[ArticleDetail/index.tsx](../../web/src/pages/client/ArticleDetail/index.tsx)
- 核心行为：
  1. 仅当详情接口返回的雪花 `id` 与当前路由 `articleId` 一致时启动计时；
  2. 检查 `sessionStorage` 键 `viewed:${articleId}:${YYYY-MM-DD}`（注：仅存储非敏感布尔去重戳，绝不存任何认证 Token），当日已上报则跳过；
  3. 停留满 `3000ms` 后异步触发上报，组件提前卸载自动 `clearTimeout`；上报异常静默吸收，绝不打断阅读体验。

---

## 5. 自动化验证

- **后端质量与单测**：`cd serve && npm run check && npm test`（覆盖 `SnowflakeIdPipe`、限流与错误码契约）。
- **前端质量与单测**：`cd web && npm run check && npm test`（Vitest 覆盖 Hook 与 HTTP 取消器策略）。
