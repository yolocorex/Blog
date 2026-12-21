# 数据库迁移指南（`serve/migrations/`）

生产环境已禁用 `sequelize.sync({ force: false })`，全库采用 **64-bit 非自增雪花 ID + 逻辑外键（禁用物理 `FOREIGN KEY`）+ 应用层事务显式级联**，所有表结构与索引演进统一通过 `schema_migrations` 版本表与内置 CLI 管理。

## 1. 本地开发环境一键初始化（推荐，对应「方式 A」）

确保已配置 `serve/.env` 且 MySQL 服务已启动，在 `serve/` 目录执行：

```bash
# 一键重建空库 -> 自动按序执行全部迁移并记录 schema_migrations -> 导入种子并回填字数/发布时间
# （已内置生产安全锁：NODE_ENV=production 时禁止执行）
npm run db:reset

# 查看当前库迁移版本追踪状态
npm run db:status
```

## 2. 生产环境 / 增量版本迁移

```bash
cd serve
# 仅执行尚未应用的新迁移脚本（自动跳过已执行版本并校验 SHA-256）
npm run db:migrate

# 仅导入初始种子数据（可选，仅限首次建库）
npm run db:seed
```

## 3. 存量旧库（`INT AUTO_INCREMENT`）无损升级步骤

若需保留旧库历史文章、用户与分类数据，请勿执行 `db:reset`，改为先备份后手工执行无损升级脚本：

```bash
# 0. 先做安全备份
mysqldump -u <user> -p <database> > backup_before_snowflake.sql

# 1. 无损升级 9 张主表（自动解除旧物理外键、补齐扩展列、升级 BIGINT UNSIGNED、回填数据与重建索引）
mysql -u <user> -p <database> < serve/migrations/20261219_001b_upgrade_legacy_schema.sql

# 2. 补建操作审计日志表与超管后台菜单路由
mysql -u <user> -p <database> < serve/migrations/20261219_002_create_operation_logs.sql
```
