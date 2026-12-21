---
name: handoff-context
description: 跨工具/跨会话上下文恢复与收工交接协议。适用于新开会话、切换 IDE/AI 模型或完成阶段性开发任务准备收尾时。
---

# 跨工具上下文恢复与收工交接（handoff-context）

## 一、开工恢复（Start of Session）

按顺序最小化读取单一数据源（SSOT），避免盲目扫仓浪费 Token：

1. 阅读根级 [AGENTS.md](../../../AGENTS.md)（仓库定位、跨端核心契约与全局红线）。
2. 阅读 [docs/ai/HANDOFF.md](../../../docs/ai/HANDOFF.md)（当前日期、分支/未提交现状、验证基线与 Next Actions）。
3. 阅读 [docs/ai/PROJECT_CONTEXT.md](../../../docs/ai/PROJECT_CONTEXT.md)（模块成熟度矩阵与按任务阅读索引）。
4. 按当前任务从 `PROJECT_CONTEXT.md` 第 6 节索引补读对应分端 `AGENTS.md`、ADR 或 Skill：
   - 涉及安全/认证/ID/外键/错误码/主题/分包/连接层/迁移时，必读 [docs/ai/ARCHITECTURE_DECISIONS.md](../../../docs/ai/ARCHITECTURE_DECISIONS.md)；
   - 涉及枚举/错误码/命名歧义时，查阅 [docs/ai/GLOSSARY.md](../../../docs/ai/GLOSSARY.md)。

**开工复述建议**：用 4~6 行简洁向用户确认「当前工作区状态、相关不可违反红线、休眠模块边界（`ENABLE_COMMENT_MODULE=false`）、本轮拟修改范围」，再开始动手。

## 二、收工交接（End of Session）

每完成一个阶段性任务或准备切换 AI 软件时执行：

1. **原地刷新** [docs/ai/HANDOFF.md](../../../docs/ai/HANDOFF.md)（只保留最新快照，勿追加成流水账）：
   - 更新「更新时间」、分支/未提交状态与最新测试/构建基线数字；
   - 将已完成事项归并入「已完成里程碑」；
   - 刷新带优先级的「Next Actions」。
2. **决策沉淀**：若本轮新增、变更或推翻了重要工程决策，同步更新 [docs/ai/ARCHITECTURE_DECISIONS.md](../../../docs/ai/ARCHITECTURE_DECISIONS.md)（使用统一模板：`状态 / 背景 / 决策 / 后果与禁回滚红线 / 关键文件`）。
3. **术语同步**：若新增枚举、审计模块、错误语义或路由前缀，同步更新 [docs/ai/GLOSSARY.md](../../../docs/ai/GLOSSARY.md) 与 [docs/ai/PROJECT_CONTEXT.md](../../../docs/ai/PROJECT_CONTEXT.md)。
4. **运行防腐蚀门禁**（仓库根目录执行）：
   ```bash
   node scripts/check-ai-context.mjs
   ```
   必须退出码 `0`（无缺文件、无死链、无密钥泄露、无过期旧事实残留、体积合规）。
5. **严禁越界**：未经用户明确要求，不要执行 `git commit` / `git push`；严禁将 `serve/.env` 明文写入任何上下文或交接文件。
