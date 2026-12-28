/* eslint-disable no-console */
/**
 * 零依赖跨平台 AI 上下文防腐蚀校验门禁
 *
 * 校验项：
 * 1. 必备 SSOT、工具入口垫片与 Skills 文件存在且非空
 * 2. Markdown 相对链接与 Claude @import 引用目标存在（无死链）
 * 3. 无敏感凭证/私钥泄露
 * 4. 核心 AI 规则与 Skill 中无已淘汰的过期旧事实（支持 <!-- allow-legacy-ref --> 显式反面引用豁免）
 * 5. 薄入口垫片与全景卡体积预算（防止文档膨胀浪费 Token）
 *
 * 用法（仓库根目录）：
 *   node scripts/check-ai-context.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

/** 必备文件清单（相对于仓库根目录） */
const REQUIRED_FILES = [
  "AGENTS.md",
  "CLAUDE.md",
  "web/AGENTS.md",
  "web/CLAUDE.md",
  "serve/AGENTS.md",
  "serve/CLAUDE.md",
  "docs/ai/PROJECT_CONTEXT.md",
  "docs/ai/ARCHITECTURE_DECISIONS.md",
  "docs/ai/GLOSSARY.md",
  "docs/ai/HANDOFF.md",
  ".cursor/rules/00-project-context.mdc",
  ".cursor/rules/10-frontend.mdc",
  ".cursor/rules/20-backend.mdc",
  ".cursor/rules/30-database.mdc",
  ".github/copilot-instructions.md",
  ".windsurfrules",
  ".clinerules",
  ".agents/skills/handoff-context/SKILL.md",
  "web/.agents/skills/pre-pr-check/SKILL.md",
  "web/.agents/skills/add-api-service/SKILL.md",
  "web/.agents/skills/scaffold-page/SKILL.md",
  "web/.agents/skills/add-rtk-slice/SKILL.md",
  "serve/.agents/skills/add-api-endpoint/SKILL.md",
  "serve/.agents/skills/add-db-migration/SKILL.md",
  "README.md",
  "serve/README.md",
  "web/README.md",
  "docs/project-onboarding.md",
  "docs/backend-coding-standards.md",
  "docs/api-reference.md",
  "docs/features/article-view-count.md",
];

/** 体积预算（最大行数） */
const LINE_BUDGETS = [
  { file: "CLAUDE.md", maxLines: 80 },
  { file: "web/CLAUDE.md", maxLines: 80 },
  { file: "serve/CLAUDE.md", maxLines: 80 },
  { file: ".cursor/rules/00-project-context.mdc", maxLines: 60 },
  { file: ".cursor/rules/10-frontend.mdc", maxLines: 60 },
  { file: ".cursor/rules/20-backend.mdc", maxLines: 60 },
  { file: ".cursor/rules/30-database.mdc", maxLines: 60 },
  { file: ".github/copilot-instructions.md", maxLines: 80 },
  { file: ".windsurfrules", maxLines: 80 },
  { file: ".clinerules", maxLines: 80 },
  { file: "docs/ai/PROJECT_CONTEXT.md", maxLines: 240 },
];

/** 敏感凭证/私钥模式 */
const SECRET_PATTERNS = [
  {
    label: "Private Key",
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/,
  },
  { label: "GitHub PAT", regex: /\bghp_[A-Za-z0-9]{20,}\b/ },
  {
    label: "GitHub Fine-grained PAT",
    regex: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  },
  {
    label: "OpenAI/Anthropic-like API Key",
    regex: /\bsk-[A-Za-z0-9_-]{20,}\b/,
  },
  { label: "AWS Access Key", regex: /\bAKIA[0-9A-Z]{16}\b/ },
  {
    label: "Hardcoded Secret Assignment",
    regex:
      /\b(?:DB_PASSWORD|PG_PASSWORD|REDIS_PASSWORD|JWT_SECRET|GITHUB_TOKEN|MAIL_PASS)\s*=\s*["']?(?!your_|replace_with_|example|<|\$\{|""|''|\s*$)[^\s"'`#]{8,}/i,
  },
];

/** 已淘汰历史事实黑名单（含 <!-- allow-legacy-ref --> 的行将被豁免） */
const STALE_FACT_PATTERNS = [
  {
    label: "过期认证说明 localStorage('token')",
    regex: /localStorage(?:\.getItem|\.setItem)?\(\s*['"]token['"]/i,
  },
  {
    label: "过期后端路由后缀 .route.js",
    regex: /\b[a-zA-Z]+\.route\.js\b/,
  },
  {
    label: "过期依赖 echarts-for-react",
    regex: /\becharts-for-react\b/,
  },
  {
    label: "过期表述 无测试框架",
    regex: /无测试框架/,
  },
  {
    label: "过期表述 无 husky",
    regex: /无\s*husky/i,
  },
  {
    label: "过期脚本 start.sh",
    regex: /\bstart\.sh\b/,
  },
  {
    label: "过期建表表述 sequelize.sync({ force: false })",
    regex: /sequelize\.sync\(\s*\{\s*force:\s*false\s*\}\s*\)/,
  },
  {
    label: "过期样式路径 src/assets/styles/tokens.scss",
    regex: /src\/assets\/styles\/tokens\.scss/,
  },
  {
    label: "过期样式路径 themes.scss",
    regex: /\bthemes\.scss\b/,
  },
  {
    label: "已淘汰旧后端依赖 koa-router / koa-body / mysql2",
    regex: /\b(?:koa-router|koa-body|mysql2)\b/i,
  },
  {
    label: "已删除旧后端 JS 入口或脚本路径 (serve/scripts/db.js | serve/src/main.js)",
    regex: /\bserve\/(?:scripts\/db|src\/main)\.js\b/,
  },
  {
    label: "已物理移除的旧版数据库目录与文案 (legacy-mysql | sql/blog | MySQL 数据库 | nodemon)",
    regex: /(?:legacy-mysql|sql\/blog|MySQL\s*数据库|\bnodemon\b)/,
  },
  {
    label: "禁止使用丢失装饰器元数据的 tsx watch 启动 NestJS main.ts",
    regex: /\btsx\s+watch\s+\.?\/?src\/main\.ts\b/,
  },
];

const errors = [];

/**
 * 校验必备文件存在且非空
 */
function checkRequiredFiles() {
  for (const rel of REQUIRED_FILES) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) {
      errors.push(`[MISSING] 缺少必备上下文文件: ${rel}`);
      continue;
    }
    const stat = fs.statSync(abs);
    if (stat.size === 0) {
      errors.push(`[EMPTY] 上下文文件为空: ${rel}`);
    }
  }
}

/**
 * 校验单个文件中的相对 Markdown 链接与 Claude @import 引用
 */
function checkLinksInFile(rel, content) {
  const dir = path.dirname(path.join(ROOT, rel));
  const lines = content.split(/\r?\n/);
  let inCodeBlock = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;

    // 1. Markdown [text](target)
    const mdLinkRegex = /\[[^\]]*\]\(([^)]+)\)/g;
    let match;
    while ((match = mdLinkRegex.exec(line)) !== null) {
      const rawTarget = match[1].trim();
      if (
        !rawTarget ||
        rawTarget.startsWith("#") ||
        rawTarget.startsWith("http://") ||
        rawTarget.startsWith("https://") ||
        rawTarget.startsWith("mailto:") ||
        rawTarget.startsWith("file://")
      ) {
        continue;
      }
      const cleanPath = rawTarget.split("#")[0].split("?")[0].trim();
      if (!cleanPath) continue;
      const resolved = path.resolve(dir, cleanPath);
      if (!fs.existsSync(resolved)) {
        errors.push(`[BROKEN_LINK] ${rel}:${i + 1} -> ${rawTarget}`);
      }
    }

    // 2. Claude Code @path import (仅扫描 CLAUDE.md 系列)
    if (path.basename(rel) === "CLAUDE.md") {
      const importMatch = line.match(/^@([^\s]+)$/);
      if (importMatch) {
        const target = importMatch[1].trim();
        const resolved = path.resolve(dir, target);
        if (!fs.existsSync(resolved)) {
          errors.push(`[BROKEN_IMPORT] ${rel}:${i + 1} -> @${target}`);
        }
      }
    }
  }
}

/**
 * 校验敏感凭证泄露
 */
function checkSecretsInFile(rel, content) {
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.regex.test(line)) {
        errors.push(
          `[SECRET] ${rel}:${i + 1} 命中敏感信息特征 (${pattern.label})`,
        );
      }
    }
  }
}

/**
 * 校验过期历史事实残留
 */
function checkStaleFactsInFile(rel, content) {
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.includes("<!-- allow-legacy-ref -->")) continue;
    for (const pattern of STALE_FACT_PATTERNS) {
      if (pattern.regex.test(line)) {
        errors.push(
          `[STALE_FACT] ${rel}:${i + 1} 命中过期表述 (${pattern.label})；如为反面示例请加 <!-- allow-legacy-ref -->`,
        );
      }
    }
  }
}

/**
 * 校验文档行数预算
 */
function checkLineBudgets() {
  for (const { file, maxLines } of LINE_BUDGETS) {
    const abs = path.join(ROOT, file);
    if (!fs.existsSync(abs)) continue;
    const content = fs.readFileSync(abs, "utf8");
    const lineCount = content.split(/\r?\n/).length;
    if (lineCount > maxLines) {
      errors.push(
        `[BUDGET] ${file} 当前 ${lineCount} 行，超出预算上限 ${maxLines} 行`,
      );
    }
  }
}

function main() {
  checkRequiredFiles();
  checkLineBudgets();

  for (const rel of REQUIRED_FILES) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const content = fs.readFileSync(abs, "utf8");
    checkLinksInFile(rel, content);
    checkSecretsInFile(rel, content);
    checkStaleFactsInFile(rel, content);
  }

  if (errors.length > 0) {
    console.error(`\n❌ AI 上下文校验失败，共发现 ${errors.length} 项问题：\n`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    console.error("");
    process.exit(1);
  }

  console.log(
    `✅ AI 上下文校验通过（${REQUIRED_FILES.length} 份文件：完整性 / 链接 / 脱敏 / 时效 / 体积预算全部合规）`,
  );
}

main();
