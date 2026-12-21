/* eslint-disable no-console */
/*
 * @Description: 企业级零依赖数据库迁移与初始化 CLI（支持 schema_migrations 版本追踪、SHA-256 校验、种子导入与非生产安全重置）
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const mysql = require('mysql2/promise');

const { getDbConfig } = require('../src/config/index.js');

const MIGRATIONS_DIR = path.resolve(__dirname, '../migrations');
const SEEDS_DIR = path.resolve(__dirname, '../../sql/blog');

/** 初始种子按逻辑依赖顺序导入（自动跳过空文件） */
const SEED_FILES = [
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
 * 计算 SQL 文件内容 SHA-256 校验和，用于检测已执行迁移是否被意外篡改
 */
function sha256(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * 校验数据库标识符安全性，防标识符注入
 */
function assertSafeDatabaseName(dbName) {
  if (!dbName || !/^[a-zA-Z0-9_$-]+$/.test(dbName)) {
    throw new Error(`非法的数据库名: ${String(dbName)}`);
  }
}

/**
 * 扫描待管理的标准版本迁移文件（按文件名升序，自动跳过存量专用 *_upgrade_legacy_* 脚本）
 */
function listMigrationFiles() {
  if (!fs.existsSync(MIGRATIONS_DIR)) return [];
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql') && !file.includes('_upgrade_legacy_'))
    .sort();
}

/**
 * 建立支持多语句执行的 MySQL 运维连接
 */
async function createConnection(cfg, includeDatabase = true) {
  return mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    ...(includeDatabase ? { database: cfg.database } : {}),
    charset: 'utf8mb4',
    connectTimeout: cfg.connectTimeoutMs,
    multipleStatements: true,
    ...(cfg.ssl ? { ssl: { rejectUnauthorized: true } } : {})
  });
}

/**
 * 确保版本追踪表 schema_migrations 存在
 */
async function ensureMigrationsTable(conn) {
  await conn.query(`
    CREATE TABLE IF NOT EXISTS \`schema_migrations\` (
      \`version\` VARCHAR(128) NOT NULL COMMENT '迁移脚本文件名（唯一版本标识）',
      \`checksum\` VARCHAR(64) NOT NULL COMMENT '脚本 SHA-256 校验和',
      \`execution_ms\` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '执行耗时（毫秒）',
      \`executed_at\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '执行时间',
      PRIMARY KEY (\`version\`)
    ) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='数据库结构迁移版本追踪表';
  `);
}

/**
 * 查询已执行的迁移版本映射表
 */
async function loadAppliedMigrations(conn) {
  const [rows] = await conn.query(
    'SELECT `version`, `checksum`, `execution_ms`, `executed_at` FROM `schema_migrations` ORDER BY `version` ASC'
  );
  const map = new Map();
  for (const row of rows) {
    map.set(row.version, row);
  }
  return map;
}

/**
 * 执行全部待应用的版本迁移脚本
 */
async function runMigrate(cfg) {
  const conn = await createConnection(cfg, true);
  try {
    await ensureMigrationsTable(conn);
    const applied = await loadAppliedMigrations(conn);
    const files = listMigrationFiles();

    let executedCount = 0;
    for (const file of files) {
      const fullPath = path.join(MIGRATIONS_DIR, file);
      const sql = fs.readFileSync(fullPath, 'utf8');
      const checksum = sha256(sql);

      if (applied.has(file)) {
        const record = applied.get(file);
        if (record.checksum !== checksum) {
          console.warn(
            `[WARN] 已执行迁移 ${file} 内容校验和发生变化（已记录: ${record.checksum.slice(0, 8)}..., 当前: ${checksum.slice(0, 8)}...）`
          );
        } else {
          console.log(`[SKIP] ${file} (已执行)`);
        }
        continue;
      }

      const startedAt = Date.now();
      await conn.query(sql);
      const elapsed = Date.now() - startedAt;

      await conn.execute(
        'INSERT INTO `schema_migrations` (`version`, `checksum`, `execution_ms`) VALUES (?, ?, ?)',
        [file, checksum, elapsed]
      );
      executedCount += 1;
      console.log(`[OK]   ${file} (${elapsed}ms)`);
    }

    console.log(
      `\n迁移完成：本次新执行 ${executedCount} 个脚本，总计管理 ${files.length} 个脚本。`
    );
  } finally {
    await conn.end();
  }
}

/**
 * 查看当前数据库迁移版本状态
 */
async function runStatus(cfg) {
  const conn = await createConnection(cfg, true);
  try {
    await ensureMigrationsTable(conn);
    const applied = await loadAppliedMigrations(conn);
    const files = listMigrationFiles();

    console.log(`数据库: ${cfg.database} (${cfg.host}:${cfg.port})\n`);
    for (const file of files) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
      const checksum = sha256(sql);
      const record = applied.get(file);

      if (!record) {
        console.log(`  [PENDING]  ${file}`);
      } else if (record.checksum !== checksum) {
        console.log(`  [MODIFIED] ${file}  (executed_at: ${record.executed_at})`);
      } else {
        console.log(`  [APPLIED]  ${file}  (${record.execution_ms}ms, ${record.executed_at})`);
      }
    }
  } finally {
    await conn.end();
  }
}

/**
 * 按序导入初始种子数据并补齐种子文章发布时间与字数
 */
async function runSeed(cfg) {
  const conn = await createConnection(cfg, true);
  try {
    for (const file of SEED_FILES) {
      const fullPath = path.join(SEEDS_DIR, file);
      if (!fs.existsSync(fullPath)) continue;
      const sql = fs.readFileSync(fullPath, 'utf8').trim();
      if (!sql) continue;

      const startedAt = Date.now();
      await conn.query(sql);
      console.log(`[SEED] ${file} (${Date.now() - startedAt}ms)`);
    }

    // 补全种子文章的发布时间与正文字数
    await conn.query(
      'UPDATE `articles` SET `published_at` = `created_at`, `word_count` = CHAR_LENGTH(`content`) WHERE `published_at` IS NULL'
    );
    console.log('\n种子数据导入与字段回填完成。');
  } finally {
    await conn.end();
  }
}

/**
 * 仅限非生产环境：一键重建空库 -> 执行全部迁移 -> 导入初始种子
 */
async function runReset(cfg) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('安全拦截：禁止在生产环境（NODE_ENV=production）执行 db:reset！');
  }

  assertSafeDatabaseName(cfg.database);

  const serverConn = await createConnection(cfg, false);
  try {
    console.log(`[RESET] 正在重建数据库 \`${cfg.database}\`...`);
    await serverConn.query(`DROP DATABASE IF EXISTS \`${cfg.database}\``);
    await serverConn.query(
      `CREATE DATABASE \`${cfg.database}\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    console.log(`[RESET] 数据库 \`${cfg.database}\` 重建完成。\n`);
  } finally {
    await serverConn.end();
  }

  await runMigrate(cfg);
  console.log('');
  await runSeed(cfg);
}

async function main() {
  const command = process.argv[2];
  const cfg = getDbConfig();

  if (!cfg.host || !cfg.user || !cfg.database) {
    throw new Error(
      '缺少必要的 MySQL 环境变量（MYSQL_HOST / MYSQL_USER / MYSQL_DATABASE），请检查 serve/.env'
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
      console.error('用法: node scripts/db.js <migrate|status|seed|reset>');
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(`[DB CLI ERROR] ${err.message}`);
  process.exit(1);
});
