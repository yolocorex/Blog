# yolo-blog 企业级 API 接口与实时通信规范（v2 / RESTful `/api/v1`）

> 本文档覆盖 `yolo-blog` 全栈系统（后端 **NestJS 11 + TypeScript `~5.8.3` + TypeORM + PostgreSQL 16 + Redis 5** / 前端 **React 18 + TypeScript `~5.8.3`**）的全部 **18 个业务领域 RESTful `/api/v1` 接口（84 项内置 OpenAPI 目录条目）**、**系统高可用探针**、**原生 `ws` WebSocket 实时事件协议**、**零 Storage 双 Token + RSA/AES 传输加密契约**、**64-bit 雪花 ID 规范**与 **12 个正交错误码字典**。

---

## 一、接入总则与安全契约

### 1.1 Base URL 与同源代理契约

| 端侧 / 场景 | 访问前缀 | 说明 |
| --- | --- | --- |
| **前端业务 HTTP 请求** | `/yolo/api/v1` | 由 `web/.env*` 中 `VITE_API_BASE_URL` 配置；Vite / Nginx 仅剥离 `/yolo` 转发至后端 `http://localhost:8090/api/v1` |
| **后端业务路由** | `http://localhost:8090/api/v1` | 后端未开放宽松全局 CORS，浏览器侧统一经同源代理访问 |
| **WebSocket 实时网关** | `ws://<host>/yolo/ws` → `ws://localhost:8090/ws` | 基于 `@nestjs/platform-ws` 原生 WebSocket，共享 HTTP `:8090` 端口 |
| **系统高可用探针** | `GET /health`、`GET /ready` | 挂载于服务根路径（排除 `/api/v1` 前缀），供容器与负载均衡探测 |

### 1.2 零 Storage 双 Token、RSA 密码加密与 AES-256-GCM 正文信封

1. **AccessToken（短效，默认 `15m`）**：仅驻留前端内存闭包（[web/src/api/http/tokenStore.ts](../web/src/api/http/tokenStore.ts)），**严禁写入 `localStorage` / `sessionStorage`**；通过 `Authorization: Bearer <accessToken>` 发送。后端 `JwtAuthGuard` 默认拦截一切未标注 `@Public()` / `@OptionalAuth()` 的接口（Default-Deny），并通过 Redis `MGET` 单次 RTT 核验吊销黑名单与用户状态。
2. **RefreshToken（长效，默认 `7d`）**：仅存于服务端签发的 `HttpOnly; SameSite=Lax; Path=/` Cookie `refresh_token`。每次调用 `POST /api/v1/auth/refresh` 执行单次轮换（Rotation），旧 `jti` 记入 Redis `refresh_used:{jti}`（5 分钟窗口）；一旦检测到旧 Token 被重放，立即吊销该用户整族会话并返回 `40102`。
3. **RSA-OAEP-256 密码传输保护**：前端提交登录、注册、重置密码、修改密码、换绑邮箱前，先调用 `GET /api/v1/auth/public-key` 获取 SPKI PEM 公钥与 `keyId`，将明文密码加密为 `enc:v1:<keyId>:<base64>`，后端由 `@DecryptPasswords(...)` 自动解封。
4. **AES-256-GCM 文章正文信封**：公开文章详情 `GET /api/v1/articles/:id` 返回每请求随机派生的 `contentProtected`（含 `alg: 'AES-256-GCM'`、`iv`、`tag`、`ciphertext` 等），前端在内存中实时验签解封渲染。
5. **网关防伪造与输入边界基线**：默认仅信任单层反向代理跳数（`TRUST_PROXY=1`，自动收敛危险的布尔 `true`），防止客户端伪造 `X-Forwarded-For` 绕过 IP 限流与防暴破；注册/重置/新密码强制 `@Length(6, 64)`，登录密码强制 `@MaxLength(128)`；全站 PostgreSQL `ILIKE` 模糊检索统一转义 `%`、`_`、`\` 通配符。

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser (Memory tokenStore)
  participant P as Vite / Nginx (/yolo)
  participant S as NestJS 11 Backend (/api/v1)
  participant R as Redis 5 (Session & Lua RateLimit)

  B->>P: GET /yolo/api/v1/auth/public-key
  S-->>B: 200 { keyId, algorithm: "RSA-OAEP-256", publicKey }
  B->>P: POST /yolo/api/v1/auth/login (enc:v1:<keyId>:<cipher>)
  P->>S: POST /api/v1/auth/login
  S->>R: SET refresh_token:user:{userId} = jti1 (EX 7d)
  S-->>B: 200 { accessToken, ...user } + Set-Cookie: refresh_token (HttpOnly)

  B->>P: GET /yolo/api/v1/favorites/articles (Bearer expiredToken)
  S-->>B: 401 { code: "40100" }

  B->>P: POST /yolo/api/v1/auth/refresh (Single-Flight + HttpOnly Cookie)
  S->>R: 校验 refresh_used:{jti1} -> 轮换 active = jti2
  S-->>B: 200 { accessToken: newToken, user } + Set-Cookie: newRefresh
  B->>P: 自动重放原请求 (Bearer newToken)
  S-->>B: 200 { code: "200", data }
```

### 1.3 64-bit 非自增雪花 ID 与 RBAC 权限分级

- **雪花 ID 字符串契约**：全库 **23 张 PostgreSQL 业务表**主键与逻辑外键统一采用 64-bit Snowflake `BIGINT`（[id-generator.ts](../serve/src/common/snowflake/id-generator.ts)），全链路 JSON 序列化、路径参数（`SnowflakeIdPipe`）与前端 TS `EntityId` **一律使用十进制 `string`**（正则 `/^[1-9]\d{0,19}$/`）。
- **RBAC 角色等级（数值越小权限越高）**：
  - `1`（`super_admin` 超级管理员）：全站最高治理权限（用户/角色/三级动态路由/数据字典/站点配置/文章审核/系统公告/审计日志/在线 API 文档）。
  - `2`（`admin` 普通管理员）：个人维度数据看板、本人文章创作/导入导出、新增分类、非内置且未引用标签的维护、本人文章下评论置顶/管理。
  - `3`（`user` 普通用户）：个人资料与安全设置、文章收藏、评论附图互动、用户互相关注、一对一私聊、站内通知与公告已读。
  - `4`（`guest` 游客）：公开文章浏览/搜索/详情/阅读上报、分类/标签/字典/有效公告/公开用户主页只读访问。

### 1.4 统一响应信封、分页契约与 12 个正交错误码

- **统一成功响应（HTTP 200，由 `ResponseTransformInterceptor` 包装；二进制导出流由 `@SkipEnvelope()` 豁免）**：
  ```json
  {
    "code": "200",
    "data": {},
    "message": "操作成功",
    "requestId": "9f6b5c12-4a2b-4d0e-9e6a-0c8e7a123456",
    "timestamp": 1766155200000
  }
  ```
- **标准页码分页 `data`**：`{ "list": [], "total": 42, "pageNum": 1, "pageSize": 10 }`（`pageSize <= 100`）。
- **雪花游标分页 `data`**：`{ "list": [], "nextCursor": { "lastId": "...", "lastSortValue": "..." }, "hasMore": true }`。
- **12 个正交 `ErrorCode`（由 `AppError` 语义工厂抛出，`AllExceptionsFilter` 严格映射 HTTP 状态码；就绪探针不可用额外使用 HTTP `503`）**：

| 枚举名 (`ErrorCode`) | 错误码 | HTTP 状态 | 语义与典型触发场景 |
| --- | --- | --- | --- |
| `BAD_REQUEST` | `40000` | 400 | DTO 校验不合法、雪花 ID 格式非法、RSA 公钥过期、上传文件超限或类型不符 |
| `UNAUTHORIZED` | `40100` | 401 | 未携带、伪造或已过期的 AccessToken / RefreshToken |
| `AUTH_KICKED` | `40101` | 401 | 账号已在其他设备登录或权限变更触发会话失效 |
| `AUTH_REPLAY_DETECTED` | `40102` | 401 | 检测到旧 RefreshToken 重放，已自动吊销该用户整族会话 |
| `AUTH_ACCOUNT_DISABLED` | `40103` | 401 | 账号已被软删除或处于封禁锁定状态 |
| `FORBIDDEN` | `40300` | 403 | RBAC 角色/权限码不足、非资源归属人越权（防 IDOR）、用户处于禁言期 |
| `NOT_FOUND` | `40400` | 404 | 目标实体（用户/文章/分类/标签/评论/会话/角色/路由/字典/日志）不存在 |
| `CONFLICT` | `40900` | 409 | 唯一约束冲突或状态互斥（重名/重邮箱/内置数据禁删/禁删自身/路由存在子节点） |
| `BUSINESS_ERROR` | `42200` | 422 | 业务规则未通过（密码错误、防暴破锁定、验证码错误、菜单树超 3 级或成环） |
| `TOO_MANY_REQUESTS` | `42900` | 429 | Redis Lua 接口限流或邮件发送冷却频控（附 `Retry-After` 响应头） |
| `INTERNAL_ERROR` | `50000` | 500 | 未预期内部异常（对外屏蔽 SQL 与堆栈细节，完整上下文仅写入脱敏 Pino 日志） |
| `UPSTREAM_ERROR` | `50200` | 502 | 外部依赖调用失败（GitHub CDN 图床、SMTP 邮件网关超时或报错） |

---

## 二、18 个业务领域 RESTful 接口清单

### 1. 系统探针与应用初始化（`health` / `auth-user`）

| 接口说明 | 方法与路径 | 鉴权 | 响应 `data` / 说明 |
| --- | --- | --- | --- |
| 存活探针 | `GET /health` | `@Public()` | `{ status: "UP", uptimeSeconds: 120 }`（零 DB/Redis I/O） |
| 就绪探针 | `GET /ready` | `@Public()` | 并行带硬超时探测 PG + Redis：`{ status: "READY", checks: { postgres: { status: "UP", latencyMs }, redis: { status: "UP", latencyMs } } }`；任一异常返回 HTTP `503` |
| 应用初始化 | `GET /api/v1/app/init` | `@OptionalAuth()` | 返回 `{ user, routes }`；未登录下发 `guest` 公开路由，已登录按 DB 实时角色下发授权三级菜单树与 `permissions` 权限码集 |

### 2. 认证与安全会话（`auth-user` / `AuthController`）

| 接口说明 | 方法与路径 | 鉴权与限流 | 请求体 / 返回要点 |
| --- | --- | --- | --- |
| 获取 RSA 加密公钥 | `GET /api/v1/auth/public-key` | `@Public()` | 返回 `{ keyId, algorithm: "RSA-OAEP-256", publicKey }` |
| 发送邮箱验证码 | `POST /api/v1/auth/email-codes` | `@Public()` + Lua 限流 | `{ email, type: "register" \| "reset" \| "update" }`（60s 冷却 + 小时配额） |
| 注册并自动登录 | `POST /api/v1/auth/register` | `@Public()` + Lua 限流 | `{ username, email, code, password(RSA) }` → 写 `HttpOnly` Cookie 并返 `{ accessToken, ...user }` |
| 账号密码登录 | `POST /api/v1/auth/login` | `@Public()` + 防暴破状态机 | `{ username \| email, password(RSA) }`（连续失败触发 `15m -> 30m -> 60m` 阶梯锁定） |
| 静默轮换双 Token | `POST /api/v1/auth/refresh` | `@Public()` (`HttpOnly` Cookie) | 执行 Rotation 单次轮换，返回 `{ accessToken, user }` |
| 验证码重置密码 | `POST /api/v1/auth/password-resets` | `@Public()` + Lua 限流 | `{ email, code, password(RSA) }`（成功后吊销全部历史会话） |
| 退出登录 | `POST /api/v1/auth/logout` | `@OptionalAuth()` | 拉黑 AccessToken `jti`、清理 Redis 会话与 `refresh_token` Cookie |

### 3. 用户中心、互相关注与超管用户治理（`auth-user` / `UserController`）

| 接口说明 | 方法与路径 | 鉴权与权限 | 请求参数 / 说明 |
| --- | --- | --- | --- |
| 修改本人基础资料 | `PATCH /api/v1/users/me/profile` | 登录用户 | `{ username?, bio?, githubUrl?, giteeUrl? }`（DTO 白名单锁定本人，防 IDOR） |
| 上传/更换本人头像 | `POST /api/v1/users/me/avatar` | 登录用户 | `multipart/form-data: avatar`（<=5MB，事务外上传图床并异步清理旧图） |
| 修改本人密码 | `PUT /api/v1/users/me/password` | 登录用户 | `{ oldPassword(RSA), newPassword(RSA) }`（改密后吊销旧会话） |
| 换绑本人邮箱 | `PUT /api/v1/users/me/email` | 登录用户 | `{ password(RSA), email, code }` |
| 查看用户公开资料卡 | `GET /api/v1/users/:id/card` | `@OptionalAuth()` | 返回公开资料、社交链接、文章/阅读/粉丝/关注计数及当前登录者的 `isFollowing`、`friendRelation` 与 `pendingRequestId` |
| 关注 / 取消关注用户 | `POST` / `DELETE /api/v1/users/:id/follow` | 登录用户 | 幂等写入/移除 `user_follows`（`ON CONFLICT DO NOTHING RETURNING id`），事务后通过 `DomainEventBus` 推送关注通知 |
| 查询我的关注 / 粉丝列表 | `GET /api/v1/users/me/follows?type=following\|followers` | 登录用户 | 分页返回关注或粉丝列表及互关状态（`isMutual`）与统计数 |
| 超管分页查询用户 | `GET /api/v1/admin/users` | `super_admin` | 支持 `username`、`roleId`、`registerDate`、`isDeleted`、`isLocked` 筛选 |
| 超管编辑/禁言/角色分配 | `PATCH /api/v1/admin/users/:id` | `super_admin` | 支持修改 `roleId`、`banned`、`banDurationHours`（定时禁言）、解锁防暴破锁定 |
| 超管软删除 / 批量软删 | `DELETE /api/v1/admin/users/:id` & `POST .../batch-delete` | `super_admin` | 禁删自身（`40900`），同步吊销目标会话并强制断开其在线 WebSocket |
| 超管恢复 / 批量恢复 | `POST /api/v1/admin/users/:id/restore` & `POST .../batch-restore` | `super_admin` | 恢复软删除账号并清除 Redis 封禁/停用水位 |

### 4. 文章阅读、先审后发、导入导出与配图上传（`article`）

| 接口说明 | 方法与路径 | 鉴权与权限 | 核心说明 |
| --- | --- | --- | --- |
| 前台游标文章流 | `GET /api/v1/articles` | `@Public()` | `(lastSortValue, lastId)` Keyset 游标分页，仅返 `status=1`，物理排除大字段 `content` |
| 热门文章排行 | `GET /api/v1/articles/hot` | `@Public()` | 按 `view_count DESC` 返回热门已发布文章 |
| 获取文章详情 | `GET /api/v1/articles/:id` | `@OptionalAuth()` + 限流 | 公开文章返回 `AES-256-GCM` `contentProtected` 密文信封；未发布文章仅作者与超管可预览 |
| 阅读量原子上报 | `POST /api/v1/articles/:id/views` | `@Public()` + Lua 限流 | PostgreSQL `view_count = view_count + 1` 行级原子自增 |
| 后台文章分页列表 | `GET /api/v1/admin/articles` | `role <= 2` | 支持 `status`(`0`草稿/`1`已发/`2`下架/`3`待审/`4`驳回) 筛选；普管强制隔离仅查本人 |
| 新建 / 编辑文章 | `POST /api/v1/articles` & `PUT /api/v1/articles/:id` | `role <= 2` | `multipart/form-data`；开启全站先审后发开关时，普管提交发布自动转入 `status=3` 待审核 |
| 超管审核文章 | `PATCH /api/v1/admin/articles/:id/review` | `super_admin` | `{ action: "approve" \| "reject", remark? }`，审批结果实时发送站内系统通知给作者 |
| 导入 Markdown | `POST /api/v1/articles/import` | `role <= 2` | 解析 `.md` Frontmatter 与正文入库，`finally` 自动清理临时上传文件 |
| 导出文章（单篇/ZIP） | `GET /api/v1/articles/export` | `role <= 2` (`@SkipEnvelope()`) | 单篇直出 `.md`，多篇经 `archiver` 流式打包 `.zip` 直写响应流 |
| 单删 / 批量删除文章 | `DELETE /api/v1/articles/:id` & `POST .../batch-delete` | `role <= 2` | 校验归属权，短事务内级联清理 `article_tags` / `favorites` / `comments` |
| 上传文章 Markdown 配图 | `POST /api/v1/uploads/article-images` | `role <= 2` | 单/多图上传至 GitHub CDN，返回 `{ imageUrls: string[] }` |

### 5. 分类管理（`category`，事务强联动动态路由）

- `GET /api/v1/categories`（公开分页）、`GET /api/v1/categories/:id/tags`（查询分类下关联标签聚合计数）
- `POST /api/v1/categories`（`role <= 2`）、`PUT /api/v1/categories/:id`（`super_admin`）、`DELETE /api/v1/categories/:id` & `POST /api/v1/categories/batch-delete`（`super_admin`）：均在 `TransactionService` 短事务内同步维护 `routes` 表（`category_id`）及 `role_routes` 授权并失效路由缓存。

### 6. 标签管理（`tag`）

- `GET /api/v1/tags`（公开分页，附带关联文章数）、`POST /api/v1/tags`（`role <= 2`，超管创建默认标记 `isBuiltin`）、`PUT /api/v1/tags/:id`、`DELETE /api/v1/tags/:id`、`POST /api/v1/tags/batch-delete`（普通管理员禁止修改/删除内置标签或已被文章引用的标签）。

### 7. 收藏夹（`favorite`，均需登录）

- `GET /api/v1/favorites/articles`（游标分页）、`GET /api/v1/favorites/categories`（收藏分类聚合）、`PUT /api/v1/favorites/:articleId`（幂等收藏 + 原子 `+1` + 异步通知作者）、`DELETE /api/v1/favorites/:articleId`（幂等取消 + `GREATEST(favorite_count - 1, 0)`）、`POST /api/v1/favorites/batch`（批量收藏/移除）。

### 8. 两级附图评论与后台评论治理（`comment`）

- **前台阅读与互动**：
  - `GET /api/v1/articles/:articleId/comments`：分页拉取一级评论（置顶优先，支持 `hot` / `latest`），基于 PostgreSQL `ROW_NUMBER() OVER (PARTITION BY root_comment_id ...)` 单次查询附带前 2 条子回复预览与当前用户 `likedByMe` 状态。
  - `GET /api/v1/comments/:id/replies`：二级子回复独立分页。
  - `POST /api/v1/uploads/comment-images`（登录 + 限流）：上传评论附图（单条评论最多 3 张）。
  - `POST /api/v1/articles/:articleId/comments`（登录 + 禁言拦截 + 限流）：发表一级评论或二级回复（自动识别 `@用户名` 提及），事务提交后经 `DomainEventBus` 触发通知与文章房间 WS 广播。
  - `POST` / `DELETE /api/v1/comments/:id/like`（幂等点赞/取消点赞）、`PATCH /api/v1/comments/:id/pin`（文章作者或管理员互斥置顶一级评论）、`DELETE /api/v1/comments/:id`（本人、文章作者或管理员级联删除）。
- **后台评论治理**：`GET /api/v1/admin/comments`、`PATCH /api/v1/admin/comments/:id/status`（隐藏/恢复展示）、`DELETE /api/v1/admin/comments/:id` & `POST /api/v1/admin/comments/batch-delete`。

### 9. 站内互动与系统通知（`notification`，均需登录）

- `GET /api/v1/notifications`（支持按 `category` 与 `isRead` 分页筛选，覆盖评论、回复、收藏、点赞、私聊、系统公告、关注、**好友申请 (`8`)**、**好友通过 (`9`)** 共 **9 类**通知）
- `GET /api/v1/notifications/unread-summary`（经 Single-Flight `CacheService` 缓存返回 `{ totalUnread, interactionUnread, dmUnread, systemUnread, announcementUnread, byType }`，其中 `byType` 含 `friendRequest` 与 `friendAccepted`）
- `PATCH /api/v1/notifications/:id/read`、`PATCH /api/v1/notifications/read-all`、`DELETE /api/v1/notifications/:id`、`DELETE /api/v1/notifications/clear-read`。

### 10. 一对一实时私聊（`dm`，均需登录）

- `GET /api/v1/dm/conversations`（会话列表与未读数）、`POST /api/v1/dm/conversations`（按 `userLowId < userHighId` 规范对幂等开启与目标用户的会话，拦截自发私信）
- `GET /api/v1/dm/conversations/:id/messages`（雪花 `beforeId` 游标历史消息流，自动过滤单边清空水位线之前的记录）
- `POST /api/v1/dm/conversations/:id/messages`（发送私信 + 限流 + WebSocket 实时送达在线对方）
- `PATCH /api/v1/dm/conversations/:id/read`（标记会话已读）、`DELETE /api/v1/dm/conversations/:id`（单边清空会话）、`DELETE /api/v1/dm/messages/:id`（单边删除单条私信）。

### 11. 全站系统公告（`announcement`）

- **前台接口**：`GET /api/v1/announcements/active`（公开查询生效时间窗口 `starts_at <= NOW() < expires_at` 内的顶部横幅与弹窗公告；登录用户自动过滤已读/已删项）、`GET /api/v1/announcements`（公告中心列表）、`POST /api/v1/announcements/:id/read`（记录已读回执）、`DELETE /api/v1/announcements/:id/dismiss`（登录用户单边移除公告）。
- **超管后台**：`GET /api/v1/admin/announcements`、`POST /api/v1/admin/announcements`、`PUT /api/v1/admin/announcements/:id`、`DELETE /api/v1/admin/announcements/:id`（发布即时生效公告时全站 WebSocket 广播）。

### 12. 双视角后台数据看板（`dashboard`）

- `GET /api/v1/admin/dashboard/stats?range=7d|30d&view=all|self`（`role <= 2`）：普通管理员后端强制锁定 `view=self`；超管可自由切换全站（`all`）与个人（`self`）视图。基于 PostgreSQL `Asia/Shanghai` 时区聚合核心概览环比、7/30 日趋势序列、84 天创作热力矩阵、分类/标签分布与待办队列，并由 `CacheService` 提供 60s Single-Flight 缓存。

### 13. RBAC 角色与权限矩阵管理（`role`，仅 `super_admin`）

- `GET /api/v1/admin/roles`、`GET /api/v1/admin/roles/options`、`POST /api/v1/admin/roles`、`PUT /api/v1/admin/roles/:id`、`DELETE /api/v1/admin/roles/:id`（内置角色防删防降权）
- `GET /api/v1/admin/roles/:id/routes`、`PUT /api/v1/admin/roles/:id/routes`（事务内全量保存角色授权路由树，内置超管核心治理页防误摘除锁死保护）。

### 14. 动态三级菜单与按钮权限路由（`route`，仅 `super_admin`）

- `GET /api/v1/admin/routes`（支持 `asTree=true` 树形返回与关键词祖先链保留）、`POST /api/v1/admin/routes`、`PUT /api/v1/admin/routes/:id`、`PATCH /api/v1/admin/routes/:id/status`、`DELETE /api/v1/admin/routes/:id`（强校验 `MAX_ROUTE_DEPTH = 3` 最大三级高度与父子防环路检测）。

### 15. 数据字典管理（`dict`）

- **公开读取（Single-Flight Redis 缓存）**：`GET /api/v1/dicts?codes=article_status,...`（批量读取）、`GET /api/v1/dicts/:code`（单编码读取）。
- **超管维护（写操作自动精确失效缓存）**：`GET` / `POST` / `PUT` / `DELETE /api/v1/admin/dict-types*` 与 `/api/v1/admin/dict-items*`。

### 16. 站点外观与全局开关配置（`site-setting`）

- `GET /api/v1/site-settings/public`（公开读取全站默认主题强调色 `theme_accent` 等外观配置）
- `GET /api/v1/admin/site-settings`、`PUT /api/v1/admin/site-settings`（超管修改全站主题色与 `article_review_enabled` 文章先审后发开关）。

### 17. AOP 操作审计日志与在线 OpenAPI 文档（`operation-log` / `api-docs`，仅 `super_admin`）

- **操作审计日志**：`GET /api/v1/admin/operation-logs`（多维分页检索）、`GET /api/v1/admin/operation-logs/:id`（脱敏入参快照与耗时详情）、`DELETE /api/v1/admin/operation-logs/prune`（支持 JSON Body `{ beforeDays }` 与 Query `?beforeDays=90` 双兼容，强制 `30 <= beforeDays <= 3650`，清理动作自身记入审计日志）。
- **在线接口文档**：`GET /api/v1/admin/api-docs`（分片聚合目录检索与在线调试元数据）、`GET /api/v1/admin/api-docs/openapi`（动态构建标准 OpenAPI `3.0.3` JSON 规范）。

### 18. 双向好友社交（`friend`，前端已合并至 `/notify?tab=friends`，与开放私聊独立并存）

> **核心策略**：好友采用双向申请确认制（规范对 `user_low_id < user_high_id` 单行存储 + `uk_friend_req_pending` 部分唯一索引防重复待处理申请）；私聊 `/api/v1/dm/*` 对**非好友用户依然完全开放**，解除好友后既有私聊记录完整保留。

| 接口说明 | 方法与路径 | 鉴权与限流 | 参数 / 安全规则 / 响应要点 |
| --- | --- | --- | --- |
| 分页获取我的好友列表 | `GET /api/v1/friends` | 登录用户 | `pageNum` / `pageSize` / `keyword`（支持按备注名或用户名转义检索），同步返回有效 `pendingReceivedCount` |
| 搜索站内可添加用户 | `GET /api/v1/friends/users/search` | 登录用户 | `keyword` / `limit(1~20)`；**防隐私枚举**：模糊搜索仅匹配 `username`，唯有完整邮箱格式才执行 `LOWER(email)` 精确全等匹配；批量附带 `relationStatus` 与 `pendingRequestId` |
| 查询与指定用户好友关系 | `GET /api/v1/friends/relations/:userId` | 登录用户 | 返回 `{ userId, status: "self"\|"friend"\|"pending_sent"\|"pending_received"\|"none", pendingRequestId }` |
| 分页获取好友申请列表 | `GET /api/v1/friends/requests` | 登录用户 | `box=received\|sent`、`status=0\|1\|2\|3`（严格整数枚举校验，自动排除软删除申请人幽灵记录） |
| 发起好友申请 | `POST /api/v1/friends/requests` | 登录 + Lua 限流（20次/分） | `{ targetUserId, message?(<=200) }`；强制禁言拦截（`40300`）；若对方已有 `pending` 申请则在短事务内**自动撮合建立好友** |
| 同意好友申请 | `POST /api/v1/friends/requests/:id/accept` | 登录用户 | 仅接收方可操作；行锁更新状态 + 校验申请人未软删 + `ON CONFLICT DO NOTHING` 写入 `friendships`，提交后推送 `FRIEND_ACCEPTED (9)` |
| 拒绝好友申请 | `POST /api/v1/friends/requests/:id/reject` | 登录用户 | 仅接收方可操作；条件原子 `UPDATE ... WHERE status = 0` 防止并发覆盖已同意申请 |
| 撤回好友申请 | `DELETE /api/v1/friends/requests/:id` | 登录用户 | 仅申请人本人可撤回；条件原子 `UPDATE ... WHERE status = 0` 防止并发竞态 |
| 修改好友备注名 | `PATCH /api/v1/friends/:friendUserId/remark` | 登录用户 | `{ remark(<=32) }`；双向独立备注列（`remark_by_low` / `remark_by_high`）互不覆盖 |
| 解除好友关系 | `DELETE /api/v1/friends/:friendUserId` | 登录用户 | 物理删除好友关系行，**保留全部既有私聊历史记录** |

---

## 三、原生 WebSocket 实时通信协议（`RealtimeGateway`）

- **连接端点**：`ws://localhost:8090/ws?token=<accessToken>`（前端经 `/yolo/ws` 代理连接；拒绝将 `refreshToken` 用于握手，并在 Redis `MGET` 一次 RTT 中同时核验 `refresh_token:user`、`user_status`、`user_lock` 与 **`blacklist:{uid}:{jti}`**）。
- **高并发与安全保护**：单登录用户最多同时保持 **5 条**活跃连接（超出自动淘汰最旧连接），单连接发送背压阈值 **1MB**，**客户端上行单帧最大体积 `maxPayload: 16KB`**（防超大帧内存 DoS），服务端每 **30 秒**执行 `ping/pong` 心跳探活。
- **客户端上行 JSON 控制帧**：
  - `{ "type": "PING" }` → 服务端回复 `{ "type": "PONG" }`
  - `{ "type": "INIT_USER" }` → 服务端推送最新 `{ "type": "UNREAD_SUMMARY", "summary": ... }`
  - `{ "type": "WATCH_ARTICLE", "articleId": "<snowflakeId>" }` / `{ "type": "UNWATCH_ARTICLE" }` → 订阅/退订文章评论房间（强校验合法 64 位雪花 ID）
- **服务端下行 JSON 事件帧**：
  - `UNREAD_SUMMARY`：握手或状态变更后的最新未读汇总（含互动、私聊、公告与好友动态）
  - `NEW_NOTIFICATION`：新评论/回复/收藏/点赞/关注/好友申请/好友通过实时到达通知
  - `DM_READ_RECEIPT`：对方进入私聊会话触发的已读回执（`conversationId`、`readerId`、`readAt`）
  - `LOGOUT`：主动登出（`userLogout`）、单点互踢（`userKicked`）、**RefreshToken 重放窃取全端踢线（`tokenReplay`）**、密码修改/重置、账号锁定或软删时主动下发 `{ "type": "LOGOUT", "message": "..." }` 并关闭连接（Close Code `4001`）。
