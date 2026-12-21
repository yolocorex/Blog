# yolo-blog 企业级 API 接口文档（v1）

> 本文档覆盖 `yolo-blog` 全栈项目升级后的全部 `/api/v1` RESTful 接口、系统探针、零 Storage 双 Token 轮换鉴权协议、64-bit 雪花 ID 规范、分级限流与全量分段错误码字典。文档与 `serve/src/router/*.router.js` 及 `web/src/api/services/` 源码严格保持一致。

---

## 一、接入总则

### 1.1 Base URL 与代理契约

| 端侧 / 场景 | 访问前缀 | 说明 |
| --- | --- | --- |
| **前端业务请求** | `/yolo/api/v1` | 由 `web/.env*` 中 `VITE_API_BASE_URL` 配置；Vite/Nginx 剥离 `/yolo` 转发至后端 |
| **后端业务路由** | `http://localhost:8090/api/v1` | 后端未启用 CORS，浏览器侧必须经同源 `/yolo` 代理访问 |
| **高可用探针** | `GET /health`、`GET /ready` | 挂载于服务根路径，供容器/负载均衡存活与就绪探测 |

### 1.2 零 Storage 双 Token 鉴权与 Refresh Rotation 流程

- **AccessToken（短效，默认 `15m`）**：仅存放于前端内存模块 `tokenStore`，**严禁写入 `localStorage` / `sessionStorage`**；通过请求头 `Authorization: Bearer <accessToken>` 传递。
- **RefreshToken（长效，默认 `7d`）**：仅由服务端写入 `HttpOnly; SameSite=Lax`（生产自动开启 `Secure`）Cookie `refresh_token`，前端 JS 无法读取；每次刷新执行单次使用轮换（Rotation），旧 `jti` 写入 Redis `refresh_used:{jti}`（5 分钟窗口），若检测到旧 Token 重放立即吊销该用户全部在线会话并返回 `40102`。
- **并发 `401` 单飞刷新**：前端 `refresh.ts` 对并发触发的 `401` 仅发出 1 次 `POST /api/v1/auth/refresh`，其余请求排队复用新 Token 自动重放。

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (Memory tokenStore)
  participant P as Vite / Nginx (/yolo)
  participant S as Koa Backend (/api/v1)
  participant R as Redis (Session & Replay)

  B->>P: POST /yolo/api/v1/auth/login (withCredentials)
  P->>S: POST /api/v1/auth/login
  S->>R: SET refresh_token:user:{userId} = jti1 (EX 7d)
  S-->>B: 200 { accessToken } + Set-Cookie: refresh_token (HttpOnly)
  Note over B: AccessToken 仅驻留内存，零 Storage 落盘

  B->>P: GET /yolo/api/v1/favorites/articles (Bearer expiredToken)
  P->>S: GET /api/v1/favorites/articles
  S-->>B: 401 { code: "40100" }

  B->>P: POST /yolo/api/v1/auth/refresh (Single-Flight + HttpOnly Cookie)
  P->>S: POST /api/v1/auth/refresh
  S->>R: 检查 user_status / refresh_used:{jti1} / active jti
  S->>R: SET refresh_used:{jti1} = 1 (EX 300) & SET active = jti2
  S-->>B: 200 { accessToken: newToken, user } + Set-Cookie: newRefresh
  B->>P: 自动重放原请求 (Bearer newToken)
  P->>S: GET /api/v1/favorites/articles
  S-->>B: 200 { code: "200", data }
```

### 1.3 64-bit 非自增雪花 ID 规范

- 全库 10 张表（含 `operation_logs`）主键与外键均采用 **非自增 64-bit Snowflake `BIGINT UNSIGNED`**，趋势递增适配 InnoDB 聚簇索引，同时阻断自增 ID 遍历与业务规模泄露风险。
- 所有请求参数、路径参数及 JSON 响应中的实体 ID **一律使用十进制字符串 `string`**（如 `"260053436530167808"`），校验正则 `/^[1-9]\d{0,19}$/`，杜绝 JS `Number` 53-bit 安全整数精度截断。

### 1.4 角色权限矩阵（数值越小权限越高）

| 角色值 | 角色名称 | 典型权限范围 |
| --- | --- | --- |
| `1` | 超级管理员 | 全站完全控制权（用户管理、分类改删、系统内置标签、动态路由、全站文章） |
| `2` | 普通管理员 | 仪表盘、本人文章增改删导、新增分类、非内置且未引用标签的改删 |
| `3` | 普通用户 | 个人中心（资料/头像/密码/邮箱）、收藏夹管理、前台阅读 |
| `4` | 游客（未登录） | 公开文章列表/热门/详情/阅读上报、分类与标签只读、登录注册 |

### 1.5 统一响应信封与分页契约

- **成功响应（HTTP 200）**：
  ```json
  {
    "code": "200",
    "data": {},
    "message": "操作成功",
    "requestId": "9f6b5c12-4a2b-4d0e-9e6a-0c8e7a123456",
    "timestamp": 1766155200000
  }
  ```
- **普通分页响应 `data`**（后台列表统一强制 `pageSize <= 100`）：
  ```json
  {
    "list": [],
    "total": 42,
    "pageNum": 1,
    "pageSize": 10
  }
  ```
- **游标分页响应 `data`**（前台瀑布流统一采用 `limit + 1` 精准判定 `hasMore`）：
  ```json
  {
    "list": [],
    "nextCursor": { "lastId": "260053436530167808", "lastSortValue": "2026-12-19 20:00:00" },
    "hasMore": true
  }
  ```
- **限流响应头**：触发限流中间件的接口均返回 `X-RateLimit-Limit`、`X-RateLimit-Remaining`，超限时返回 HTTP `429`、`Retry-After`（秒）与错误码 `42900`。

### 1.6 企业级正交错误码字典（12 个稳定语义码）

> 错误码按错误类别严格正交收敛为 **12 个稳定码**（供程序分支与监控聚合），由 `AppError` 语义工厂方法按具体业务场景动态传入精准提示 `message`，`errHandler` 按错误码前 3 位严格映射标准 HTTP 状态码并附带 `requestId`。

| 枚举名 (`ErrorCode`) | 错误码 | HTTP 状态 | 默认提示与适用范围 |
| --- | --- | --- | --- |
| `BAD_REQUEST` | `40000` | 400 | 请求参数不合法、雪花 ID 格式非法、上传文件类型/大小/内容不合法 |
| `UNAUTHORIZED` | `40100` | 401 | 登录状态已失效、未携带或无效/过期 Token |
| `AUTH_KICKED` | `40101` | 401 | 账号已在其他设备登录（单点互踢） |
| `AUTH_REPLAY_DETECTED` | `40102` | 401 | 检测到 RefreshToken 重放异常，已强制吊销全会话下线 |
| `AUTH_ACCOUNT_DISABLED` | `40103` | 401 | 账号已被软删除或停用 |
| `FORBIDDEN` | `40300` | 403 | 角色权限不足、非资源归属人越权操作、被禁言 |
| `NOT_FOUND` | `40400` | 404 | 请求的资源不存在（用户 / 文章 / 分类 / 标签 / 审计日志等） |
| `CONFLICT` | `40900` | 409 | 唯一性冲突或状态冲突（重名/重邮箱/标题已存在/标签已被使用/禁删自身等） |
| `BUSINESS_ERROR` | `42200` | 422 | 请求格式正确但业务规则校验未通过（账号密码错误、验证码错误、邮箱未注册等） |
| `TOO_MANY_REQUESTS` | `42900` | 429 | 接口限流或邮件验证码发送频控 |
| `INTERNAL_ERROR` | `50000` | 500 | 服务器内部未捕获异常（屏蔽底层堆栈，完整错误仅写入 `pino` 日志） |
| `UPSTREAM_ERROR` | `50200` | 502 | 外部上游依赖服务异常（GitHub 图床上传、SMTP 邮件服务异常） |

---

## 二、分业务域 API 规范（10 大类）

### 1. 系统探针与初始化

#### 1.1 存活探针 `GET /health`
- **鉴权**：匿名
- **成功响应（HTTP 200）**：
  ```json
  { "code": "200", "data": { "status": "ok", "uptime": 1234.5 }, "message": "ok", "requestId": "...", "timestamp": 1766155200000 }
  ```

#### 1.2 就绪探针 `GET /ready`
- **鉴权**：匿名（实时探测 MySQL `SELECT 1` 与 Redis `PING`；任一不可达返回 HTTP `503`）
- **成功响应（HTTP 200）**：
  ```json
  { "code": "200", "data": { "status": "ready", "mysql": "up", "redis": "up" }, "message": "ready", "requestId": "...", "timestamp": 1766155200000 }
  ```

#### 1.3 应用初始化与动态路由 `GET /api/v1/app/init`
- **鉴权**：`optionalAuth`（未登录返回 `user: null` 与 `role=4` 公共路由；已登录按 DB 最新角色下发路由）
- **成功响应**：
  ```json
  {
    "code": "200",
    "data": {
      "user": {
        "userId": "260053436530167808",
        "username": "yolo",
        "email": "yolo@example.com",
        "role": 1,
        "banned": false,
        "avatar": "https://cdn.jsdelivr.net/...",
        "bio": "全栈开发者",
        "lastLoginAt": "2026-12-19 22:00:00",
        "createdAt": "2026-01-01 00:00:00"
      },
      "routes": [
        { "id": "1001", "path": "frontend", "name": "frontend", "component": "ArticleExplorer", "categoryId": "101", "sortOrder": 1, "meta": { "title": "前端", "type": "category", "categoryId": "101", "icon": "icon-frontend" } }
      ]
    },
    "message": "操作成功"
  }
  ```

---

### 2. 认证与会话

| 接口 | 方法与路径 | 鉴权 | 限流（每 IP） | 请求体关键字段 |
| --- | --- | --- | --- | --- |
| 发送邮箱验证码 | `POST /api/v1/auth/email-codes` | 匿名 | 5 次 / 60s（+ 60s 冷却与小时限额） | `email`, `type`(`register`/`reset`/`update`) |
| 用户注册并登录 | `POST /api/v1/auth/register` | 匿名 | 15 次 / 60s | `username`(4~16位), `email`, `code`(6位), `password` |
| 获取密码加密公钥 | `GET /api/v1/auth/public-key` | 匿名 | — | 返回 `keyId` / `publicKey`(SPKI PEM) / `algorithm=RSA-OAEP-256`；登录、注册、重置/修改密码、换绑邮箱的密码字段须加密为 `enc:v1:<keyId>:<base64>`（公钥过期返回 `40000` + `data.reason=STALE_PUBLIC_KEY`；`AUTH_REQUIRE_ENCRYPTED_PASSWORD=true` 时拒绝明文） |
| 账号密码登录 | `POST /api/v1/auth/login` | 匿名 | 15 次 / 60s | `username` 与 `email` 二选一, `password` |
| 轮换刷新双 Token | `POST /api/v1/auth/refresh` | `HttpOnly` Cookie | 30 次 / 60s | 无（服务端读取 `refresh_token` Cookie） |
| 邮箱验证码重置密码 | `POST /api/v1/auth/password-resets` | 匿名 | 15 次 / 60s | `email`, `code`(6位), `password`（成功后吊销全会话） |
| 退出登录 | `POST /api/v1/auth/logout` | `optionalAuth` | — | 无（清 Cookie + 拉黑 `jti` + 删 Redis 会话） |

- **登录/注册成功响应示例**：
  ```json
  {
    "code": "200",
    "data": {
      "userId": "260053436530167808",
      "username": "yolo",
      "email": "yolo@example.com",
      "avatar": "",
      "bio": "",
      "role": 1,
      "banned": false,
      "createdAt": "2026-12-19 22:00:00",
      "accessToken": "eyJhbGciOiJIUzI1NiIs..."
    },
    "message": "登录成功"
  }
  ```
- **典型错误码**：`40000`、`40100`~`40103`、`40900`、`42200`、`42900`。

---

### 3. 当前用户中心（均强制 `auth`）

| 接口 | 方法与路径 | 请求类型 / 字段 | 返回要点 |
| --- | --- | --- | --- |
| 修改个人资料 | `PATCH /api/v1/users/me/profile` | JSON：`username?`、`bio?`（至少一项，**严禁传 `userId`/`role`/`banned`**） | `{ accessToken }`（重签内存 Token） |
| 上传/更换头像 | `POST /api/v1/users/me/avatar` | `multipart/form-data`：`avatar`（png/jpeg/jpg/webp，<= 5MB） | `{ avatar, accessToken }`（事务提交后异步删旧图） |
| 修改登录密码 | `PUT /api/v1/users/me/password` | JSON：`oldPassword`、`newPassword` | `null`（强制吊销全部旧会话并清 Cookie） |
| 更换绑定邮箱 | `PUT /api/v1/users/me/email` | JSON：`password`、`email`、`code`(6位 `update` 验证码) | `null` |

---

### 4. 后台用户管理（均强制 `auth` + `role = 1` 超级管理员）

| 接口 | 方法与路径 | 请求参数 / 请求体 | 说明 |
| --- | --- | --- | --- |
| 分页查询用户 | `GET /api/v1/admin/users` | Query：`pageNum`, `pageSize`(<=100), `username?`, `role?`(1/2/3), `registerDate?`(`YYYYMMDD,YYYYMMDD`), `isDeleted?`(0/1) | 自动排除当前超管自身 |
| 修改指定用户 | `PATCH /api/v1/admin/users/:id` | Path：`id`；Body：`username?`, `role?`(1/2/3), `banned?`(boolean), `bio?` | 与个人资料接口彻底解耦 |
| 删除单个用户 | `DELETE /api/v1/admin/users/:id` | Path：`id`（雪花 ID） | 软删除，禁删自身(`40900`)，同步清会话并断 WS |
| 批量删除用户 | `POST /api/v1/admin/users/batch-delete` | Body：`{ ids: string[] }`（1~100 项） | 同上 |
| 恢复单个用户 | `POST /api/v1/admin/users/:id/restore` | Path：`id` | 恢复软删除并移除 Redis `user_status` |
| 批量恢复用户 | `POST /api/v1/admin/users/batch-restore` | Body：`{ ids: string[] }`（1~100 项） | 同上 |

---

### 5. 文章阅读、后台管理与上传

| 接口 | 方法与路径 | 鉴权与权限 | 请求参数 / 请求体 | 说明 |
| --- | --- | --- | --- | --- |
| 前台游标文章流 | `GET /api/v1/articles` | 匿名 | Query：`keyword?`, `categoryId?`, `tagId?`, `sort?`(`new`/`hot`), `lastId?`, `lastSortValue?`, `limit?`(<=50) | 仅返 `status=1`，剔除 `content`，置顶优先 |
| 热门文章榜 | `GET /api/v1/articles/hot` | 匿名 | Query：`pageNum?`, `pageSize?`(<=50) | 仅返 `status=1`，按 `viewCount DESC` |
| 单篇文章详情 | `GET /api/v1/articles/:id` | `optionalAuth` | Path：`id`（雪花 ID） | 仅 `status=1` 公开；草稿/归档仅作者与超管可预览 |
| 文章阅读量上报 | `POST /api/v1/articles/:id/views` | 匿名（60 次/60s 限流） | Path：`id` | 原子 `view_count + 1` |
| 后台文章分页列表 | `GET /api/v1/admin/articles` | `auth` + `role <= 2` | Query：`pageNum`, `pageSize`(<=100), `keyword?`, `categoryId?`, `tagId?`, `author?`(超管), `status?`(0/1/2), `isTop?`, `publishTimeRange?`, `sort?` | 普管强制隔离仅查本人；列表不返 `content` |
| 在线创建文章 | `POST /api/v1/articles` | `auth` + `role <= 2` | `multipart/form-data`：`title`(4~50), `summary`(16~150), `content`, `categoryId`, `tagIds`(JSON 数组 1~5 项), `status?`, `isTop?`, `image?`(<=5MB) | 返回 `{ id }`，自动统计 `wordCount` |
| 导入 Markdown 文章 | `POST /api/v1/articles/import` | `auth` + `role <= 2` | `multipart/form-data`：`file`(`.md` <=5MB), `title`, `summary`, `categoryId`, `tagIds`, `status?`, `isTop?`, `image?` | 自动解析 Frontmatter，返回 `{ id }` |
| 编辑单篇文章 | `PUT /api/v1/articles/:id` | `auth` + `role <= 2`（普管校验归属） | Path：`id`；`multipart/form-data` 同创建（`content`/`image` 可选） | 事务提交后再异步删旧封面 |
| 删除单篇文章 | `DELETE /api/v1/articles/:id` | `auth` + `role <= 2`（普管校验归属） | Path：`id` | 物理删除并级联清关联标签 |
| 批量删除文章 | `POST /api/v1/articles/batch-delete` | `auth` + `role <= 2`（普管校验全部归属） | Body：`{ ids: string[] }`（1~100 项） | 事务内原子删除 |
| 导出文章 | `GET /api/v1/articles/export` | `auth` + `role <= 2` | Query：`ids?`（逗号分隔雪花 ID；缺省导出权限内全量） | 单篇直出 `.md`，多篇/全量安全打包 `.zip` |
| 上传文章配图 | `POST /api/v1/uploads/article-images` | `auth` + `role <= 2` | `multipart/form-data`：`images`（单/多张，单图 <= 10MB） | 返回 `{ imageUrls: string[] }` |

---

### 6. 分类管理

| 接口 | 方法与路径 | 鉴权与权限 | 请求参数 / 请求体 | 说明 |
| --- | --- | --- | --- | --- |
| 分页查询分类 | `GET /api/v1/categories` | 匿名 | Query：`pageNum?`, `pageSize?`(<=100), `name?`, `createDate?` | 按 `sortOrder ASC, id ASC` 排序 |
| 新增分类 | `POST /api/v1/categories` | `auth` + `role <= 2` | Body：`name`, `slug`, `icon?`, `description?`, `sortOrder?` | 事务同步 `routes.category_id`，返回 `{ id }` |
| 修改分类 | `PUT /api/v1/categories/:id` | `auth` + `role = 1` | Path：`id`；Body：`name`, `slug`, `icon?`, `description?`, `sortOrder?` | 事务同步更新对应路由 |
| 删除单个分类 | `DELETE /api/v1/categories/:id` | `auth` + `role = 1` | Path：`id` | 事务同步删除对应路由 |
| 批量删除分类 | `POST /api/v1/categories/batch-delete` | `auth` + `role = 1` | Body：`{ ids: string[] }`（1~100 项） | 事务同步删除对应路由 |
| 查询分类下标签 | `GET /api/v1/categories/:id/tags` | 匿名 | Path：`id` | 返回 `[{ id, name, articleCount }]` |

---

### 7. 标签管理

| 接口 | 方法与路径 | 鉴权与权限 | 请求参数 / 请求体 | 说明 |
| --- | --- | --- | --- | --- |
| 分页查询标签 | `GET /api/v1/tags` | 匿名 | Query：`pageNum?`, `pageSize?`(<=100), `name?`, `createDate?`, `isBuiltin?`(0/1) | 返回含 `isBuiltin` 与关联文章数 |
| 新增标签 | `POST /api/v1/tags` | `auth` + `role <= 2` | Body：`{ name }` | 超管创建默认为内置标签，返回 `{ id }` |
| 修改单个标签 | `PUT /api/v1/tags/:id` | `auth` + `checkTagPermission` | Path：`id`；Body：`{ name }` | 普管仅可改非内置且未被文章引用的标签 |
| 删除单个标签 | `DELETE /api/v1/tags/:id` | `auth` + `checkTagPermission` | Path：`id` | 同上 |
| 批量删除标签 | `POST /api/v1/tags/batch-delete` | `auth` + `checkTagPermission` | Body：`{ ids: string[] }`（1~100 项） | 同上 |

---

### 8. 收藏夹（均强制 `auth`）

| 接口 | 方法与路径 | 请求参数 / 请求体 | 说明 |
| --- | --- | --- | --- |
| 游标查询收藏文章 | `GET /api/v1/favorites/articles` | Query：`categoryId?`, `lastId?`, `lastSortValue?`, `limit?`(<=50) | `limit + 1` 游标分页，返回 `{ list: [{ article }], nextCursor, hasMore }` |
| 收藏文章对应分类 | `GET /api/v1/favorites/categories` | 无 | 返回 `[{ id, name, articleCount }]` |
| 单篇幂等收藏 | `PUT /api/v1/favorites/:articleId` | Path：`articleId` | 幂等写入并事务内原子递增文章 `favorite_count` |
| 单篇幂等取消收藏 | `DELETE /api/v1/favorites/:articleId` | Path：`articleId` | 幂等移除并事务内 `GREATEST(favorite_count - 1, 0)` |
| 批量收藏/取消 | `POST /api/v1/favorites/batch` | Body：`{ articleIds: string[], action: 'add' \| 'remove' }` | 事务内批量同步记录与计数 |

---

### 9. 动态路由与后台看板

| 接口 | 方法与路径 | 鉴权与权限 | 请求参数 / 请求体 | 说明 |
| --- | --- | --- | --- | --- |
| 新增动态路由 | `POST /api/v1/admin/routes` | `auth` + `role = 1` | Body：`path`, `name`, `component`, `meta` (`{ title, type, icon?, categoryId? }`), `role?`, `parentId?`, `categoryId?`, `sortOrder?`, `isEnabled?` | 返回 `{ id }` |
| 获取仪表盘统计 | `GET /api/v1/admin/dashboard/stats` | `auth` + `role <= 2` | 无 | `Promise.all` 并行聚合 + 60s Redis 缓存；返回 `categoryCount`、`tagCount`、`articleGroupInfo`、`tagGroupInfo` |

---

### 10. 操作审计日志（仅超级管理员 `role = 1`）

> 后端全部关键写操作与认证安全操作（`auth`/`user`/`article`/`category`/`tag`/`route`/`upload`/`audit`）均通过声明式 AOP 中间件 `auditLog(...)` 异步非阻塞落库至 `operation_logs` 表，自动深度脱敏密码/验证码/Token 并截断超长正文。

| 接口 | 方法与路径 | 鉴权与权限 | 请求参数 / 请求体 | 说明 |
| --- | --- | --- | --- | --- |
| 多维分页检索日志 | `GET /api/v1/admin/operation-logs` | `auth` + `role = 1` | Query：`pageNum?`, `pageSize?`(<=100), `module?`, `action?`, `status?`(0/1), `operatorId?`, `requestId?`, `keyword?`, `startDate?`, `endDate?` | 按 `createdAt DESC, id DESC` 倒序返回操作轨迹与脱敏入参快照 |
| 查看单条日志详情 | `GET /api/v1/admin/operation-logs/:id` | `auth` + `role = 1` | Path：`id`（雪花 ID 字符串） | 返回完整操作人快照、入参、耗时 `durationMs`、失败 `errorCode`/`errorMessage` |
| 按天清理历史日志 | `DELETE /api/v1/admin/operation-logs/prune` | `auth` + `role = 1` | Body：`{ beforeDays: number }`（`30 ~ 3650`） | 清理早于 `beforeDays` 天的历史日志，返回 `{ deletedCount, beforeDays }`，且清理行为本身自动记入审计日志 |

---

## 三、附录：旧接口 → `/api/v1` 迁移对照表

| 旧版非标接口 | 企业级 `/api/v1` 新接口 | 核心变化 |
| --- | --- | --- |
| `GET /app/init` | `GET /api/v1/app/init` | 改为 `optionalAuth` + DB 最新角色 |
| `POST /auth/sendEmailCode` | `POST /api/v1/auth/email-codes` | 资源化命名 + Redis 限流 |
| `POST /auth/reset` | `POST /api/v1/auth/password-resets` | 成功后吊销全部历史会话 |
| `POST /user/logout` | `POST /api/v1/auth/logout` | 归口认证域 + 清理 HttpOnly Cookie |
| `PUT /user/profile`（自改/改他人混用） | `PATCH /api/v1/users/me/profile`<br>`PATCH /api/v1/admin/users/:id` | 个人中心与超管接口物理拆分，根绝 IDOR |
| `POST /user/avatar` / `PUT /user/password` / `PUT /user/email` | `POST /api/v1/users/me/avatar`<br>`PUT /api/v1/users/me/password`<br>`PUT /api/v1/users/me/email` | 统一收敛至 `/users/me/*` |
| `GET /user/list` / `DELETE /user` / `PUT /user/restore` | `GET /api/v1/admin/users`<br>`DELETE /api/v1/admin/users/:id` & `POST .../batch-delete`<br>`POST /api/v1/admin/users/:id/restore` & `POST .../batch-restore` | 单条与批量分离，消除 DELETE Body 兼容隐患 |
| `GET /article/scroll` / `GET /article/list` | `GET /api/v1/articles`<br>`GET /api/v1/articles/hot` | 复数资源集合命名 + `status=1` 过滤 |
| `GET /article/admin/list` | `GET /api/v1/admin/articles` | 补齐 `role<=2` 门禁，支持 `status`/`isTop` |
| `POST /article/create/content` / `POST /article/import/file` | `POST /api/v1/articles`<br>`POST /api/v1/articles/import` | 修正 `uploadMiddleware` 先于 `joiValidate` |
| `DELETE /article` / `GET /article/output` | `DELETE /api/v1/articles/:id` & `POST .../batch-delete`<br>`GET /api/v1/articles/export` | 普管归属权校验 + 流安全防路径穿越导出 |
| `POST /article/upload/image` | `POST /api/v1/uploads/article-images` | 归口独立上传域，限制单图 <= 10MB |
| `POST /article/favorites` | `PUT /api/v1/favorites/:articleId`<br>`DELETE /api/v1/favorites/:articleId`<br>`POST /api/v1/favorites/batch` | 收藏归口 `/favorites` 资源，单篇幂等 |
| `GET/POST/DELETE /category*` & `/tag*` | `/api/v1/categories*` & `/api/v1/tags*` | 复数资源化 + 单删/批删分立 |
| `POST /route` / `GET /dashboard/stats` | `POST /api/v1/admin/routes`<br>`GET /api/v1/admin/dashboard/stats` | 统一归口 `/admin/*` 管理域 |
