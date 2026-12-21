---
name: add-db-migration
description: 在 serve/migrations/ 下新增或调整 MySQL 表结构迁移（64 位非自增雪花 ID、逻辑外键禁物理 FK、ROW_FORMAT=DYNAMIC 与 schema_migrations CLI）。
---

# 新增数据库迁移（add-db-migration）

## 1. 硬性建表规范（必检）

1. **主键**：全部业务表采用 **64 位非自增雪花 ID**（`BIGINT UNSIGNED NOT NULL`），**严禁新增 `AUTO_INCREMENT` 业务主键**（`ADR-002`）。
2. **逻辑外键**：**严禁声明物理 `FOREIGN KEY` 约束**（`ADR-003`）。改为：
   - 保留关联字段的二级索引（`INDEX idx_<table>_<col>`）；
   - 在对应 Sequelize 模型关联中显式声明 `constraints: false`；
   - 在 Service 层 `withTransaction` 事务内显式执行级联删除或置空。
3. **表选项与字符集**：
   ```sql
   ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci ROW_FORMAT=DYNAMIC
   ```
4. **时间列默认值**：显式配置 `created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP` 与 `updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`。
5. **命名与不可变性**：
   - 文件路径：`serve/migrations/YYYYMMDD_NNN_<short_desc>.sql`（如 `20261221_003_add_article_pin.sql`）；
   - **严禁原地篡改已执行过的迁移 SQL**（`schema_migrations` 会通过 SHA-256 校验和拦截漂移）。

## 2. 配套变更清单

1. 同步更新 `serve/src/model/*.model.js`（字段类型、注释、`constraints: false`）。
2. 若涉及父子表删除/更新逻辑，同步补齐 Service 层 `withTransaction` 事务级联清理。
3. 若涉及默认系统菜单/路由（如 `routes` 表），同步使用幂等 `INSERT IGNORE` 更新 `sql/blog/routes.sql`，并确认前端 `web/src/router/index.tsx` 的 `componentMap`。
4. 同步更新 `docs/ai/PROJECT_CONTEXT.md` 与 `serve/migrations/README.md`。

## 3. 执行与验证命令（`serve/` 目录）

```bash
npm run db:status   # 查看待执行迁移与校验和状态
npm run db:migrate  # 增量执行未应用的迁移脚本
npm run check       # 检查代码与 Markdown 格式
npm test            # 确认后端单测无回归
```

> 安全红线：`npm run db:reset` 仅限非生产本地开发库使用（脚本已内置生产环境硬拦截）；**严禁绕过环境检查或在未获用户确认时清空数据库**。
