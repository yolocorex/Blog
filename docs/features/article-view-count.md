# 文章阅读量统计（Article View Count）

> 状态：MVP 已实现。本文档基于 2026-10 当前代码整理，涉及 `serve/`（Koa 后端）与 `web/`（React 前端）两侧。

## 1. 背景与目标

文章详情接口 `GET /article/:id` 原先在查询详情时**同步**更新浏览量（读出 `viewCount` 后 `+1` 回写），存在两个问题：

- **并发丢计数**：读-改-写非原子，并发请求互相覆盖；
- **职责混杂**：读接口携带写副作用，详情查询失败会连带浏览量更新失败。

本 feature 将浏览量更新拆分为**独立的上报接口**，由前端在阅读确认后异步上报。

## 2. 方案总览

```text
旧链路：GET /article/:id ──> findOneArticle ──> updateArticleViewCount(读改写) ──> 返回详情
新链路：GET /article/:id ──> findOneArticle ──> 返回详情（纯读）
        前端详情加载完成 ──> 延迟 3s ──> POST /article/:id/view ──> SQL 原子自增
```

设计要点：

| 关注点 | 决策 |
|---|---|
| 计数原子性 | SQL 层 `view_count = view_count + 1`（`Sequelize.literal`），并发安全 |
| 上报时机 | 详情加载成功后延迟 3s，过滤"点开即关"的无效阅读 |
| 去重 | 前端 sessionStorage 按文章 + 当天去重（同标签页粒度），后端不做 |
| 鉴权 | 匿名可调（阅读统计不要求登录），防刷依赖前端去重（MVP 容忍误差） |
| 失败策略 | 上报失败静默不重试不提示（统计容忍误差）；存储不可用降级为每次上报 |

## 3. 后端实现（serve/）

### 3.1 路由 [article.router.js](../../serve/src/router/article.router.js)

```js
// 文章阅读量上报（匿名可调，前端负责会话内去重）
router.post('/:id/view', reportView);
```

无 `auth` 中间件，注册于 `GET /:id` 之后（方法不同，无路径冲突）。

### 3.2 控制器 [article.controller.js](../../serve/src/controller/article.controller.js)

- `reportView(ctx)`：取路径参数 `id`，调用 `reportArticleView(id)`；成功返回 `{ code: '200', data: null, message: '阅读量上报成功' }`；失败（主要为文章不存在）复用 `articleFindError` 错误事件。
- 同步移除了 `findById` 中原有的 `updateArticleViewCount` 调用，详情接口恢复纯读。

### 3.3 服务层 [article.service.js](../../serve/src/service/article.service.js)

```js
async reportArticleView(id) {
  const res = await Article.update(
    { viewCount: Sequelize.literal('`view_count` + 1') },
    { where: { id } },
  );
  return res[0] > 0 ? true : false;
}
```

`Article.update` 返回受影响行数，`0` 即文章不存在，据此区分成功/失败。

## 4. 前端实现（web/）

### 4.1 API 层 [src/api/services/article](../web/src/api/services/article/index.ts)

类型（[types.ts](../web/src/api/services/article/types.ts)）：

```ts
export interface ViewReport {
  Request: {
    articleId: string; // 文章 id（路径参数，无请求体）
  };
}
```

接口函数（[index.ts](../web/src/api/services/article/index.ts)）：

```ts
export const reportArticleView = (data: ViewReport['Request']) =>
  http.post({
    url: `/article/${data.articleId}/view`,
    customizeOpt: { autoCancelRequests: false }
  });
```

`autoCancelRequests: false` 为关键配置：防止路由切换时 abort 掉在途上报请求。

### 4.2 上报 Hook [src/hooks/useArticleViewReport.ts](../web/src/hooks/useArticleViewReport.ts)

```ts
export function useArticleViewReport(articleId: string, ready: boolean)
```

行为：

1. `ready` 为 `false` 或 `articleId` 为空时不做任何事（详情加载失败不计数）；
2. 读 `sessionStorage` key `viewed:{articleId}:{Y-M-D}`，存在则直接返回（当天已计）；存储不可用（如隐私模式）降级为每次上报；
3. `setTimeout` 延迟 3s（`VIEW_REPORT_DELAY`）后调用 `reportArticleView`，成功后写入去重标记；
4. 上报失败静默（`.catch` 吞掉，统计容忍误差）；组件卸载清除定时器（快速离开不计）。

### 4.3 页面接线 [src/pages/client/ArticleDetail/index.tsx](../web/src/pages/client/ArticleDetail/index.tsx)

```tsx
// 文章阅读量上报（详情加载完成且 id 与当前路由一致才计数）
useArticleViewReport(articleId as string, String(articleDatail?.id) === articleId);
```

`ready` 条件用"接口返回的文章 id === 路由 id"双重校验，避免详情数据未就绪或路由切换过渡期误计。

## 5. 已知边界与 TODO

| 项 | 说明 | 优先级 |
|---|---|---|
| 防刷 | 匿名接口可被脚本刷量；TODO：服务端按 IP/UA 限流或上报签名 | P1 |
| 去重粒度 | sessionStorage 为同标签页粒度，跨标签页/重开会重复计数；跨设备天然无法去重 | P2（MVP 容忍） |
| 失败重试 | 上报失败不重试；网络抖动场景会漏计 | P2（MVP 容忍） |
| 测试 | serve 无测试框架；web 无测试框架，本 feature 未覆盖单测 | P2 |
| 活跃阅读判定 | 目前仅"停留 3s"判定，未做滚动深度/可见性检测 | P3 |

## 6. 验证方式

- `serve/`：无 lint/test，`node --check` 语法校验 + 手动 curl `POST /article/:id/view` 观察返回与 DB `view_count` 变化。
- `web/`：`npm run lint` + `npm run build`；手动验证：打开文章详情停留 >3s 后 Network 出现 `view` 请求、同会话二次进入不再请求、停留 <3s 离开无请求。
