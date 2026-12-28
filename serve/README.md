# yolo-blog Backend (`serve/`)

基于 **Node.js 24 + NestJS 11 + TypeScript 5.8.3 + TypeORM + PostgreSQL 16 + Redis 5 + Pino** 构建的企业级高并发、低耦合个人博客后端服务。

完整多人协同开发规范请参阅 [docs/backend-coding-standards.md](../docs/backend-coding-standards.md)，接口契约请参阅 [docs/api-reference.md](../docs/api-reference.md)。

## 快速启动

要求：`Node >= 20.19.0`（推荐 `24`，见 `.nvmrc`）、PostgreSQL 16+、Redis 6+。

1. **配置环境变量**：复制 `.env.example` 为 `.env` 并填写本地 PostgreSQL（`PG_*`）、Redis、JWT、`TRUST_PROXY`（默认 `1`）、SMTP 与 GitHub 图床配置（`.env` 已被 `.gitignore` 忽略，**严禁提交**）：

```bash
cd serve
cp .env.example .env
npm install
```

2. **启动 PostgreSQL 与 Redis**（可使用仓库根目录 `docker compose up -d` 或本机服务），随后初始化表结构与种子数据：

```bash
npm run db:migrate
npm run db:seed
```

3. **启动开发或生产服务**：

```bash
# 开发热重载（基于 @nestjs/cli tsc 增量编译，完整保留装饰器 DI 元数据）
npm run dev

# 生产编译与启动
npm run build
npm start
```

默认监听端口：`8090`。健康检查探针：

- 存活探针：`GET http://localhost:8090/health`
- 就绪探针：`GET http://localhost:8090/ready`（并行带超时探测 PostgreSQL 与 Redis 连通性及毫秒延迟）

## 常用脚本

| 命令                  | 说明                                                                        |
| --------------------- | --------------------------------------------------------------------------- |
| `npm run dev`         | 跨平台开发热重载 `nest start --watch`（`predev` 自动清理挂起 `:8090` 进程） |
| `npm run start:debug` | 开发调试监听模式 `nest start --debug --watch`                               |
| `npm run build`       | 静态门禁 + `nest build` 产出 `dist/`                                        |
| `npm start`           | 生产模式运行 `node --enable-source-maps ./dist/main.js`                     |
| `npm run check`       | Type-Aware ESLint 9 + `tsc --noEmit` + Prettier（**0 error / 0 warning**）  |
| `npm test`            | `tsc -p tsconfig.spec.json` + Node 原生 `node:test`（**23 套件 / 73/73**）  |
| `npm run db:status`   | 查看 PostgreSQL 迁移版本与 SHA-256 校验和状态                               |
| `npm run db:migrate`  | 增量执行 `migrations/*.sql` 待应用脚本（若库不存在自动创建）                |
| `npm run db:seed`     | 幂等导入 `sql/postgres/*.sql` 初始种子数据                                  |
| `npm run db:reset`    | 非生产本地重建 **23 张**业务表 + `schema_migrations` + 种子（生产硬拦截）   |

## 核心架构特性

- **默认安全（Default-Deny）与零 Storage 双 Token**：全局 `JwtAuthGuard` 默认拦截未授权访问（Redis `MGET` 单次 RTT 核验会话/黑名单/锁定/删除态），RefreshToken 仅存 HttpOnly Cookie 并实施单次轮换与 `40102` 重放窃取全端踢线；`TRUST_PROXY` 默认单跳防伪造 `X-Forwarded-For`；密码传输采用 RSA-OAEP-256 并限制明文长度 `6~64`（登录上限 `128`）；WebSocket 限制 `maxPayload: 16KB` 且握手同步校验 `blacklist`；文章详情采用每请求随机派生的 AES-256-GCM 密文信封。
- **高并发热点防护与安全边界**：`CacheService.getOrSet` 内置进程内 **Single-Flight 并发回源合并** + **TTL 随机抖动** + **空值哨兵**；限流采用 **Redis Lua 单 RTT 原子脚本**；计数增减全部采用 PostgreSQL 行内原子运算 `GREATEST(col - 1, 0)`；高并发幂等插入统一采用 `ON CONFLICT DO NOTHING RETURNING`；全站 `ILIKE` 模糊检索统一转义 `%`、`_`、`\` 通配符；**短事务铁律**将外部图床/SMTP/WS I/O 严格隔离在事务之外。
- **低耦合模块化与事件驱动**：**18 个**高内聚 NestJS 领域模块（含双向确认制 `FriendModule`，私聊对非好友保持开放）+ `DomainEventBus` 事务后异步事件总线，彻底消除循环依赖（零 `forwardRef`），并由 ESLint `no-restricted-imports` 强制守护单向分层边界。
