# PostgreSQL 数据库结构迁移与版本追踪规范

本目录托管 `yolo-blog` 生产与协作环境 **PostgreSQL 16+** 标准数据库迁移脚本，由 [serve/scripts/db.ts](../scripts/db.ts) 配合 `schema_migrations` 版本表（含 SHA-256 防篡改校验）统一执行。

## 核心约束红线

1. **禁止自增主键**：所有业务表主键及关联列统一使用 64-bit Snowflake `BIGINT`（应用层签发并按 `string` 传输）。
2. **禁止物理外键**：严禁在 DDL 中声明 `FOREIGN KEY` / `REFERENCES`，统一建立逻辑外键复合/覆盖索引，级联清理由 `TransactionService.runInTransaction` 显式完成。
3. **禁止篡改已执行迁移**：已合入主干并执行过的 `.sql` 文件严禁原地修改（会触发 SHA-256 校验告警），任何表结构变更必须新增 `YYYYMMDD_NNN_<desc>.sql`。

## 常用运维命令（在 `serve/` 目录执行）

```bash
npm run db:status    # 查看所有迁移脚本的应用状态与 SHA-256 校验结果
npm run db:migrate   # 在独立事务中按序执行未应用的迁移脚本
npm run db:seed      # 幂等导入 sql/postgres/ 下的初始种子数据
npm run db:reset     # [仅限非生产环境] 重建 public schema -> 执行全部迁移 -> 导入种子
```
