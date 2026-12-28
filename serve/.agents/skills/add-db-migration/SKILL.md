---
name: add-db-migration
description: 在 serve/migrations/ 下新增或演进 PostgreSQL 16 表结构迁移（64 位非自增雪花 BIGINT、逻辑外键禁物理 FK、TIMESTAMPTZ/JSONB 与 schema_migrations SHA-256 CLI）。
---

# 新增 PostgreSQL 数据库迁移（add-db-migration）

## 1. 硬性建表规范（必检）

1. **雪花主键**：全部业务表采用 **64 位非自增雪花 ID**（PostgreSQL `BIGINT NOT NULL`），**严禁使用 `SERIAL` 或 `GENERATED AS IDENTITY` 自增主键**（`ADR-002`）。
2. **全库逻辑外键**：**严禁声明物理 `FOREIGN KEY` 约束**（`ADR-003`）。改为：
   - 为关联列创建复合/覆盖索引（`CREATE INDEX IF NOT EXISTS idx_<table>_<cols> ON ...`）；
   - 在 TypeORM Entity 关联装饰器中显式声明 `{ createForeignKeyConstraints: false }`；
   - 在 Service 层 `TransactionService.runInTransaction` 短事务内显式执行跨表级联清理或置空。
3. **PostgreSQL 16 原生类型约定**：
   - 时间列统一使用 `TIMESTAMPTZ NOT NULL DEFAULT NOW()`，需自动维护 `updated_at` 的表绑定 `set_updated_at_timestamp()` `BEFORE UPDATE` 触发器；
   - 半结构化扩展字段统一使用 `JSONB`；布尔开关使用原生 `BOOLEAN`。
4. **命名与不可变性（`ADR-009`）**：
   - 文件路径：`serve/migrations/YYYYMMDD_NNN_<short_desc>.sql`（如 `20261223_002_add_article_series.sql`）；
   - **严禁原地修改任何已执行过的迁移 SQL**（`serve/scripts/db.ts` 会核验 `schema_migrations` 中的 SHA-256 校验和）。

## 2. 配套变更清单

1. 同步更新 `serve/src/database/entities/*.entities.ts`（64 位雪花列必须绑定 `requiredSnowflakeTransformer` 或 `snowflakeStringTransformer`，新增实体同步加入 `ALL_ENTITIES`）。
2. 若涉及默认系统菜单/路由或预置字典，同步使用幂等 `INSERT ... ON CONFLICT (...) DO NOTHING` 更新 `sql/postgres/` 对应种子脚本，并核对前端 `web/src/router/index.tsx` 的 `componentMap`。
3. 同步更新 [docs/ai/PROJECT_CONTEXT.md](../../../../docs/ai/PROJECT_CONTEXT.md) 与 [serve/migrations/README.md](../../../migrations/README.md)。

## 3. 执行与验证命令（`serve/` 目录）

```bash
npm run db:status   # 查看待执行迁移与 SHA-256 校验状态
npm run db:migrate  # 在事务内增量应用新迁移脚本
npm run check       # TypeScript 类型检查 + ESLint + Prettier
npm test            # 确认后端单测无回归
```

> 安全红线：`npm run db:reset` 仅限非生产本地开发库使用（脚本内置生产环境硬拦截）；**严禁绕过环境检查或在未获用户确认时重置数据库**。
