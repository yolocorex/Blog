/**
 * @fileoverview 企业级 PostgreSQL 数据库迁移与种子管理 CLI
 * @description
 *   基于 `pg` 驱动与 `schema_migrations` 追踪表提供版本化 SQL 迁移、SHA-256 防篡改校验、
 *   `sql/postgres/` 幂等种子导入以及带生产环境硬阻断保护的 `reset` 重置能力（遵循 ADR-009）。
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { Client } from 'pg';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

interface PgCliConfig {
  readonly host: string;
  readonly port: number;
  readonly user: string;
  readonly password: string;
  readonly database: string;
  readonly ssl: boolean;
  readonly connectTimeoutMs: number;
}

interface AppliedMigrationRow {
  version: string;
  checksum: string;
  execution_ms: number;
  executed_at: Date | string;
}

const MIGRATIONS_DIR = path.resolve(__dirname, '../migrations');
const SEEDS_DIR = path.resolve(__dirname, '../../sql/postgres');

/** 初始种子按逻辑依赖顺序导入（全部采用 ON CONFLICT DO NOTHING 幂等语法） */
const SEED_FILES: readonly string[] = [
  'users.sql',
  'categories.sql',
  'tags.sql',
  'routes.sql',
  'role_routes.sql',
  'articles.sql',
  'article_tags.sql',
  'favorites.sql'
];

/**
 * 从环境变量解析 PostgreSQL 运维连接配置
 *
 * @param env 进程环境变量对象
 * @returns 结构化 PG 连接参数
 */
export function resolvePgCliConfig(env: NodeJS.ProcessEnv = process.env): PgCliConfig {
  return {
    host: env.PG_HOST || '127.0.0.1',
    port: Number(env.PG_PORT) || 5432,
    user: env.PG_USER || 'root',
    password: env.PG_PASSWORD || '',
    database: env.PG_DATABASE || 'blog',
    ssl: env.PG_SSL === 'true',
    connectTimeoutMs: Number(env.PG_CONNECT_TIMEOUT_MS) || 10000
  };
}

/**
 * 计算迁移脚本内容的 SHA-256 摘要，用于检测已执行迁移是否遭到意外篡改
 *
 * @param content SQL 原始文本
 * @returns 64 位十六进制哈希字符串
 */
export function sha256(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * 校验数据库标识符安全性，阻断 DDL 标识符拼接注入风险
 *
 * @param dbName 目标数据库名称
 * @throws {Error} 标识符含非法字符时抛出
 */
export function assertSafeDatabaseName(dbName: string): void {
  if (!dbName || !/^[a-zA-Z0-9_$-]+$/.test(dbName)) {
    throw new Error(`非法的数据库名: ${String(dbName)}`);
  }
}

/**
 * 扫描 PostgreSQL 版本迁移文件（按字典序升序）
 *
 * @returns 排序后的迁移脚本文件名列表
 */
function listMigrationFiles(): string[] {
  if (!fs.existsSync(MIGRATIONS_DIR)) return [];
  return fs
    .readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort();
}

/**
 * 创建并连接 PostgreSQL 客户端
 *
 * @param cfg PG 连接配置
 * @param databaseOverride 可选覆盖数据库名（例如连接默认 postgres 系统库执行建库）
 * @returns 已建立连接的 pg Client
 */
async function createPgClient(cfg: PgCliConfig, databaseOverride?: string): Promise<Client> {
  const client = new Client({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: databaseOverride ?? cfg.database,
    connectionTimeoutMillis: cfg.connectTimeoutMs,
    ssl: cfg.ssl ? { rejectUnauthorized: true } : undefined
  });
  await client.connect();
  return client;
}

/**
 * 确保目标业务数据库存在；若尚未创建则连接 `postgres` 维护库自动创建 UTF8 数据库
 *
 * @param cfg PG 连接配置
 */
async function ensureDatabaseExists(cfg: PgCliConfig): Promise<void> {
  assertSafeDatabaseName(cfg.database);
  const adminClient = await createPgClient(cfg, 'postgres');
  try {
    const existsRes = await adminClient.query<{ exists: boolean }>(
      'SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname = $1) AS exists',
      [cfg.database]
    );
    if (!existsRes.rows[0]?.exists) {
      await adminClient.query(
        `CREATE DATABASE "${cfg.database}" WITH ENCODING 'UTF8' TEMPLATE template0`
      );
      console.log(`[INIT] 已自动创建 PostgreSQL 数据库 "${cfg.database}"`);
    }
  } finally {
    await adminClient.end();
  }
}

/**
 * 确保迁移版本追踪表 `schema_migrations` 已初始化
 *
 * @param client 已连接的 pg Client
 */
async function ensureMigrationsTable(client: Client): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS "schema_migrations" (
      "version" VARCHAR(128) NOT NULL,
      "checksum" VARCHAR(64) NOT NULL,
      "execution_ms" INTEGER NOT NULL DEFAULT 0,
      "executed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "pk_schema_migrations" PRIMARY KEY ("version")
    );
  `);
}

/**
 * 读取当前库中已应用的全部迁移记录映射表
 *
 * @param client 已连接的 pg Client
 * @returns version -> AppliedMigrationRow 映射
 */
async function loadAppliedMigrations(client: Client): Promise<Map<string, AppliedMigrationRow>> {
  const res = await client.query<AppliedMigrationRow>(
    'SELECT "version", "checksum", "execution_ms", "executed_at" FROM "schema_migrations" ORDER BY "version" ASC'
  );
  return new Map(res.rows.map((row) => [row.version, row]));
}

/**
 * 执行增量迁移：每个迁移脚本在独立事务中原子执行，失败立即回滚并中断
 *
 * @param cfg PG 连接配置
 */
async function runMigrate(cfg: PgCliConfig): Promise<void> {
  await ensureDatabaseExists(cfg);
  const client = await createPgClient(cfg);
  try {
    await ensureMigrationsTable(client);
    const applied = await loadAppliedMigrations(client);
    const files = listMigrationFiles();
    let executedCount = 0;

    for (const file of files) {
      const fullPath = path.join(MIGRATIONS_DIR, file);
      const sql = fs.readFileSync(fullPath, 'utf8');
      const checksum = sha256(sql);
      const existing = applied.get(file);

      if (existing) {
        if (existing.checksum !== checksum) {
          throw new Error(
            `迁移防篡改校验失败: ${file} 的 SHA-256 与已执行记录不一致！请勿篡改已执行迁移，应新增迁移版本文件。`
          );
        }
        console.log(`[SKIP] ${file} (已应用)`);
        continue;
      }

      const startedAt = Date.now();
      await client.query('BEGIN');
      try {
        await client.query(sql);
        const elapsed = Date.now() - startedAt;
        await client.query(
          'INSERT INTO "schema_migrations" ("version", "checksum", "execution_ms") VALUES ($1, $2, $3)',
          [file, checksum, elapsed]
        );
        await client.query('COMMIT');
        executedCount += 1;
        console.log(`[OK]   ${file} (${elapsed}ms)`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }

    console.log(
      `\nPostgreSQL 迁移完成：本次新增应用 ${executedCount} 个脚本，总计 ${files.length} 个脚本。`
    );
  } finally {
    await client.end();
  }
}

/**
 * 打印当前数据库迁移版本与完整性状态
 *
 * @param cfg PG 连接配置
 */
async function runStatus(cfg: PgCliConfig): Promise<void> {
  await ensureDatabaseExists(cfg);
  const client = await createPgClient(cfg);
  try {
    await ensureMigrationsTable(client);
    const applied = await loadAppliedMigrations(client);
    const files = listMigrationFiles();

    console.log(`PostgreSQL 数据库: ${cfg.database} (${cfg.host}:${cfg.port})\n`);
    for (const file of files) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      const checksum = sha256(sql);
      const record = applied.get(file);
      if (!record) {
        console.log(`  [PENDING]  ${file}`);
      } else if (record.checksum !== checksum) {
        console.log(`  [MODIFIED] ${file}  (executed_at: ${String(record.executed_at)})`);
      } else {
        console.log(
          `  [APPLIED]  ${file}  (${record.execution_ms}ms, ${String(record.executed_at)})`
        );
      }
    }
  } finally {
    await client.end();
  }
}

/**
 * 按序幂等导入 `sql/postgres/` 初始种子并回填种子文章的发布时间与正文字数
 *
 * @param cfg PG 连接配置
 */
async function runSeed(cfg: PgCliConfig): Promise<void> {
  const client = await createPgClient(cfg);
  try {
    for (const file of SEED_FILES) {
      const fullPath = path.join(SEEDS_DIR, file);
      if (!fs.existsSync(fullPath)) continue;
      const sql = fs.readFileSync(fullPath, 'utf8').trim();
      if (!sql) continue;

      const startedAt = Date.now();
      await client.query(sql);
      console.log(`[SEED] ${file} (${Date.now() - startedAt}ms)`);
    }

    await client.query(
      'UPDATE "articles" SET "published_at" = "created_at", "word_count" = CHAR_LENGTH("content") WHERE "published_at" IS NULL'
    );
    console.log('\nPostgreSQL 种子数据导入与字段回填完成。');
  } finally {
    await client.end();
  }
}

/**
 * 仅限非生产环境：安全清空并重建 `public` Schema -> 执行全部迁移 -> 导入种子数据
 *
 * @param cfg PG 连接配置
 * @throws {Error} 生产环境调用时立即阻断
 */
async function runReset(cfg: PgCliConfig): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('安全红线拦截：严禁在生产环境（NODE_ENV=production）执行 db:reset！');
  }

  await ensureDatabaseExists(cfg);
  const client = await createPgClient(cfg);
  try {
    console.log(`[RESET] 正在重置 PostgreSQL 数据库 "${cfg.database}" (public schema)...`);
    await client.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
    console.log(`[RESET] Schema 重建完成。\n`);
  } finally {
    await client.end();
  }

  await runMigrate(cfg);
  console.log('');
  await runSeed(cfg);
}

async function main(): Promise<void> {
  const command = process.argv[2];
  const cfg = resolvePgCliConfig();

  if (!cfg.host || !cfg.user || !cfg.database) {
    throw new Error(
      '缺少必要的 PostgreSQL 环境变量（PG_HOST / PG_USER / PG_DATABASE），请检查 serve/.env'
    );
  }

  switch (command) {
    case 'migrate':
      await runMigrate(cfg);
      break;
    case 'status':
      await runStatus(cfg);
      break;
    case 'seed':
      await runSeed(cfg);
      break;
    case 'reset':
      await runReset(cfg);
      break;
    default:
      console.error('用法: tsx scripts/db.ts <migrate|status|seed|reset>');
      process.exit(1);
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[PG CLI ERROR] ${message}`);
    process.exit(1);
  });
}
