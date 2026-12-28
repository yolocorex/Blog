/* eslint-disable no-console */
/**
 * 跨平台（macOS / Linux / Windows）开发端口挂起与假死进程清理脚本
 *
 * 设计原则：
 * 1. 零外部依赖，兼容 Node.js >= 20.19（macOS / Linux / Windows）
 * 2. 所有外部命令使用 execFileSync 参数数组调用，杜绝 Shell 注入风险
 * 3. 严格防误杀：永不触碰 PID 0/1/4、自身祖先链、非开发进程（DB/Redis/浏览器等）及其他项目的活跃进程
 * 4. 策略（已确认）：
 *    - 目标端口上的已挂起（T）开发进程：无论归属哪个项目，默认自动清理释放
 *    - 目标端口上的其他项目活跃进程：仅警告保留，绝不强杀
 *    - 后端目标端口（默认 8090）上的活跃进程：先发 1.5s GET /health 探测，无响应（假死）则清理；
 *      健康运行则保留并阻断重复启动（传 --force-own 可强制替换本仓库进程）
 *    - 前端目标端口（默认 3000）上的活跃进程：仅清理挂起进程（加 --force-own 可强制替换本仓库进程）
 *    - 默认不扫描清理未占用目标端口的历史孤儿进程
 *
 * 用法：
 *   node scripts/clean-dev-processes.mjs --target serve
 *   node scripts/clean-dev-processes.mjs --target web
 *   node scripts/clean-dev-processes.mjs --target all --dry-run
 *   node scripts/clean-dev-processes.mjs --target serve --force-own
 *   node scripts/clean-dev-processes.mjs --ports 8090,3000
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const DEFAULT_SERVE_PORT = 8090;
const DEFAULT_WEB_PORT = 3000;
const HEALTH_PROBE_TIMEOUT_MS = 1500;
const SYSTEM_PIDS = new Set([0, 1, 4]);

/** 开发进程命令识别特征（命中其一才允许纳入清理候选） */
const DEV_PROCESS_PATTERN =
  /(?:^|[\s/\\"])(?:node|node\.exe|tsx|nest|vite|esbuild|esbuild\.exe|cross-env|npm|npm\.cmd|pnpm|yarn|sh|cmd\.exe)(?:[\s"']|$)/i;

/** 可作为外层包装进程连带清理的命令特征（严禁包含 zsh/bash/终端/IDE） */
const WRAPPER_PROCESS_PATTERN =
  /(?:nest(?:\.js)?["']?\s+start|tsx\s+watch|cross-env|npm\s+run\s+(?:dev|start(?::debug)?)|cmd\.exe\s+\/c\s+npm)/i;

/** 显式保护的非开发程序特征（双重保险，避免误杀基础服务或编辑器） */
const NEVER_KILL_PATTERN =
  /(?:postgres|postmaster|redis-server|nginx|mongod|docker|containerd|chrome|safari|firefox|electron|code helper|antigravity|zsh|bash|fish|login|sshd|launchd|systemd|explorer\.exe|svchost\.exe)/i;

/**
 * 规范化路径用于跨平台安全包含比较（统一正斜杠并忽略大小写）
 *
 * @param {string} value 原始路径或命令行文本
 * @returns {string}
 */
export function normalizeForMatch(value) {
  return String(value || "")
    .replace(/\\/g, "/")
    .toLowerCase();
}

/**
 * 解析 CLI 参数
 *
 * @param {string[]} argv 命令行参数（不含 node 和脚本路径）
 * @returns {{ target: string, ports: number[] | null, dryRun: boolean, forceOwn: boolean }}
 */
export function parseArgs(argv) {
  let target = "all";
  let ports = null;
  let dryRun = false;
  let forceOwn = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--force-own") {
      forceOwn = true;
    } else if (arg === "--target" && argv[i + 1]) {
      target = String(argv[i + 1])
        .trim()
        .toLowerCase();
      i += 1;
    } else if (arg.startsWith("--target=")) {
      target = arg.slice("--target=".length).trim().toLowerCase();
    } else if (arg === "--ports" && argv[i + 1]) {
      ports = parsePortList(argv[i + 1]);
      i += 1;
    } else if (arg.startsWith("--ports=")) {
      ports = parsePortList(arg.slice("--ports=".length));
    }
  }

  return { target, ports, dryRun, forceOwn };
}

/**
 * 解析逗号分隔的端口列表
 *
 * @param {string} raw 原始字符串
 * @returns {number[]}
 */
export function parsePortList(raw) {
  return String(raw || "")
    .split(",")
    .map((item) => Number(item.trim()))
    .filter((port) => Number.isInteger(port) && port >= 1 && port <= 65535);
}

/**
 * 安全读取 serve/.env 中纯数字 PORT 配置（绝不读取或打印其他环境变量）
 *
 * @param {string} [repoRoot=REPO_ROOT] 仓库根目录
 * @returns {number}
 */
export function resolveServePort(repoRoot = REPO_ROOT) {
  const envPort = Number(process.env.PORT);
  if (Number.isInteger(envPort) && envPort >= 1 && envPort <= 65535) {
    return envPort;
  }

  const envPath = path.join(repoRoot, "serve", ".env");
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf8");
    const match = content.match(
      /^\s*PORT\s*=\s*["']?(\d{1,5})["']?\s*(?:#.*)?$/m,
    );
    if (match) {
      const port = Number(match[1]);
      if (Number.isInteger(port) && port >= 1 && port <= 65535) {
        return port;
      }
    }
  }

  return DEFAULT_SERVE_PORT;
}

/**
 * 根据 target 计算需体检的目标端口条目
 *
 * @param {{ target: string, ports: number[] | null }} opts 参数
 * @param {string} [repoRoot=REPO_ROOT] 仓库根目录
 * @returns {Array<{ port: number, role: 'serve' | 'web' | 'custom' }>}
 */
export function resolveTargetPorts({ target, ports }, repoRoot = REPO_ROOT) {
  const servePort = resolveServePort(repoRoot);
  if (ports && ports.length > 0) {
    return ports.map((port) => ({
      port,
      role:
        port === servePort
          ? "serve"
          : port === DEFAULT_WEB_PORT
            ? "web"
            : "custom",
    }));
  }

  if (target === "serve") return [{ port: servePort, role: "serve" }];
  if (target === "web") return [{ port: DEFAULT_WEB_PORT, role: "web" }];
  return [
    { port: servePort, role: "serve" },
    { port: DEFAULT_WEB_PORT, role: "web" },
  ];
}

/**
 * 解析 lsof -t 输出为去重数字 PID 列表
 *
 * @param {string} stdout lsof 标准输出
 * @returns {number[]}
 */
export function parseLsofPids(stdout) {
  const seen = new Set();
  for (const line of String(stdout || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!/^\d+$/.test(trimmed)) continue;
    const pid = Number(trimmed);
    if (pid > 0 && !SYSTEM_PIDS.has(pid)) seen.add(pid);
  }
  return [...seen];
}

/**
 * 解析 POSIX ps -ax -o pid=,ppid=,stat=,command= 输出为进程 Map
 *
 * @param {string} stdout ps 标准输出
 * @returns {Map<number, { pid: number, ppid: number, stat: string, command: string }>}
 */
export function parsePsSnapshot(stdout) {
  const map = new Map();
  for (const line of String(stdout || "").split(/\r?\n/)) {
    const match = line.match(/^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*?)\s*$/);
    if (!match) continue;
    const pid = Number(match[1]);
    const ppid = Number(match[2]);
    const stat = match[3];
    const command = match[4];
    map.set(pid, { pid, ppid, stat, command });
  }
  return map;
}

/**
 * 解析 Windows netstat -ano -p TCP 输出，提取指定端口处于 LISTENING 状态的 PID
 *
 * @param {string} stdout netstat 输出
 * @param {number} targetPort 目标端口
 * @returns {number[]}
 */
export function parseNetstatListeningPids(stdout, targetPort) {
  const seen = new Set();
  const suffix = `:${targetPort}`;
  for (const line of String(stdout || "").split(/\r?\n/)) {
    const match = line.match(/^\s*TCP\s+(\S+)\s+\S+\s+LISTENING\s+(\d+)\s*$/i);
    if (!match) continue;
    const localAddr = match[1];
    if (!localAddr.endsWith(suffix)) continue;
    const pid = Number(match[2]);
    if (pid > 0 && !SYSTEM_PIDS.has(pid)) seen.add(pid);
  }
  return [...seen];
}

/**
 * 将 PowerShell Get-CimInstance ConvertTo-Json 输出归一化为进程 Map
 *
 * @param {string} stdout JSON 字符串
 * @returns {Map<number, { pid: number, ppid: number, stat: string, command: string }>}
 */
export function normalizeWinProcessList(stdout) {
  const map = new Map();
  const trimmed = String(stdout || "").trim();
  if (!trimmed) return map;

  const parsed = JSON.parse(trimmed);
  const items = Array.isArray(parsed) ? parsed : [parsed];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const pid = Number(item.ProcessId);
    const ppid = Number(item.ParentProcessId) || 0;
    const name = String(item.Name || "");
    const cmdLine = String(item.CommandLine || name);
    if (!Number.isInteger(pid) || pid <= 0) continue;
    map.set(pid, { pid, ppid, stat: "R", command: cmdLine || name });
  }
  return map;
}

/**
 * 判断进程是否处于 POSIX 挂起（SIGTSTP Stopped）状态
 *
 * @param {string} stat ps stat 字段
 * @returns {boolean}
 */
export function isStoppedState(stat) {
  return String(stat || "")
    .trim()
    .startsWith("T");
}

/**
 * 判断命令是否属于允许处理的开发进程
 *
 * @param {string} command 命令行文本
 * @returns {boolean}
 */
export function isDevProcessCommand(command) {
  const text = String(command || "");
  if (!text) return false;
  if (NEVER_KILL_PATTERN.test(text)) return false;
  return DEV_PROCESS_PATTERN.test(text);
}

/**
 * 判断命令是否属于可连带清理的包装父进程
 *
 * @param {string} command 命令行文本
 * @returns {boolean}
 */
export function isWrapperProcessCommand(command) {
  const text = String(command || "");
  if (!text) return false;
  if (NEVER_KILL_PATTERN.test(text)) return false;
  return WRAPPER_PROCESS_PATTERN.test(text);
}

/**
 * 判断进程是否归属当前仓库（支持向上追溯包装父进程，兼容 node ./dist/main 相对路径启动）
 *
 * @param {number} pid 目标 PID
 * @param {Map<number, { pid: number, ppid: number, stat: string, command: string }>} procMap 进程快照
 * @param {string} repoRoot 仓库根目录
 * @returns {boolean}
 */
export function isRepoProcess(pid, procMap, repoRoot) {
  const normalizedRoot = normalizeForMatch(repoRoot);
  if (!normalizedRoot) return false;

  const visited = new Set();
  let currentPid = pid;
  let hops = 0;

  while (currentPid > 0 && !visited.has(currentPid) && hops < 6) {
    visited.add(currentPid);
    const proc = procMap.get(currentPid);
    if (!proc) break;

    const normalizedCmd = normalizeForMatch(proc.command);
    if (normalizedCmd.includes(normalizedRoot)) {
      return true;
    }

    // 仅在仍为开发/包装进程链时继续上溯，避免误关联到在当前目录打开的无关工具
    if (
      !isDevProcessCommand(proc.command) &&
      !isWrapperProcessCommand(proc.command)
    ) {
      break;
    }

    currentPid = proc.ppid;
    hops += 1;
  }

  return false;
}

/**
 * 计算当前清理脚本自身的祖先 PID 集合（绝对保护，绝不自杀）
 *
 * @param {number} selfPid 当前脚本 PID
 * @param {Map<number, { pid: number, ppid: number }>} procMap 进程快照
 * @returns {Set<number>}
 */
export function collectProtectedPids(selfPid, procMap) {
  const protectedSet = new Set(SYSTEM_PIDS);
  let currentPid = selfPid;
  let guard = 0;
  while (currentPid > 0 && !protectedSet.has(currentPid) && guard < 32) {
    protectedSet.add(currentPid);
    const proc = procMap.get(currentPid);
    if (!proc) break;
    currentPid = proc.ppid;
    guard += 1;
  }
  return protectedSet;
}

/**
 * 向上收集需要连带清理的包装父进程（按父 -> 子顺序排列，防止 nest --watch 自动重启）
 *
 * @param {number} listenerPid 监听端口的子进程 PID
 * @param {Map<number, { pid: number, ppid: number, stat: string, command: string }>} procMap 进程快照
 * @param {Set<number>} protectedPids 受保护 PID 集合
 * @param {boolean} onlyStoppedWrappers 是否仅连带清理同为 T 挂起态的父包装进程
 * @returns {number[]}
 */
function collectWrapperChain(
  listenerPid,
  procMap,
  protectedPids,
  onlyStoppedWrappers,
) {
  const chain = [];
  const visited = new Set([listenerPid]);
  let proc = procMap.get(listenerPid);
  let hops = 0;

  while (proc && proc.ppid > 0 && !visited.has(proc.ppid) && hops < 5) {
    visited.add(proc.ppid);
    if (protectedPids.has(proc.ppid)) break;
    const parent = procMap.get(proc.ppid);
    if (!parent) break;
    if (!isWrapperProcessCommand(parent.command)) break;
    if (onlyStoppedWrappers && !isStoppedState(parent.stat)) break;
    chain.push(parent.pid);
    proc = parent;
    hops += 1;
  }

  // 先杀父包装，再杀子进程，防止 nest --watch / npm 守护复活
  return [...chain.reverse(), listenerPid];
}

/**
 * 纯函数决策引擎：基于端口进程快照与健康状态规划清理动作
 *
 * @param {object} input 输入参数
 * @param {Array<{ port: number, role: 'serve' | 'web' | 'custom', pids: number[], healthStatus?: 'healthy' | 'unresponsive' | 'skipped' }>} input.portStates 端口状态列表
 * @param {Map<number, { pid: number, ppid: number, stat: string, command: string }>} input.procMap 进程快照
 * @param {string} input.repoRoot 仓库根目录
 * @param {number} input.selfPid 当前脚本 PID
 * @param {boolean} [input.forceOwn=false] 是否强制替换本仓库活跃进程
 * @returns {{ toKill: Array<{ pid: number, port: number, reason: string, command: string }>, warnings: string[], blockStart: boolean }}
 */
export function planCleanupActions({
  portStates,
  procMap,
  repoRoot,
  selfPid,
  forceOwn = false,
}) {
  const protectedPids = collectProtectedPids(selfPid, procMap);
  const queuedPids = new Set();
  const toKill = [];
  const warnings = [];
  let blockStart = false;

  const enqueue = (pid, port, reason) => {
    if (protectedPids.has(pid) || queuedPids.has(pid)) return;
    const proc = procMap.get(pid);
    if (!proc) return;
    queuedPids.add(pid);
    toKill.push({ pid, port, reason, command: proc.command });
  };

  for (const state of portStates) {
    const { port, role, pids, healthStatus = "skipped" } = state;

    for (const pid of pids) {
      if (protectedPids.has(pid)) {
        warnings.push(`端口 :${port} 由受保护进程 PID ${pid} 占用，跳过清理`);
        if (role === "serve") blockStart = true;
        continue;
      }

      const proc = procMap.get(pid);
      if (!proc) {
        warnings.push(
          `端口 :${port} 的进程 PID ${pid} 无法获取详情，出于安全考虑跳过清理`,
        );
        continue;
      }

      if (!isDevProcessCommand(proc.command)) {
        warnings.push(
          `端口 :${port} 由非开发进程 PID ${pid}（${proc.command}）占用，已安全保留`,
        );
        if (role === "serve") blockStart = true;
        continue;
      }

      const stopped = isStoppedState(proc.stat);
      const isOwn = isRepoProcess(pid, procMap, repoRoot);

      // 1. 挂起（T）开发进程：无论属于哪个项目，一律清理释放端口
      if (stopped) {
        const reason = isOwn ? "本仓库挂起进程 (T)" : "其他项目挂起进程 (T)";
        const chain = collectWrapperChain(pid, procMap, protectedPids, true);
        for (const targetPid of chain) {
          enqueue(
            targetPid,
            port,
            targetPid === pid ? reason : `${reason} 父包装`,
          );
        }
        continue;
      }

      // 2. 其他项目的活跃进程：始终保留，绝不误杀
      if (!isOwn) {
        warnings.push(
          `端口 :${port} 正被其他项目的活跃进程 PID ${pid}（${proc.command}）占用，已保留不误杀`,
        );
        if (role === "serve") blockStart = true;
        continue;
      }

      // 3. 本仓库活跃进程：后端若 /health 假死则清理；健康或前端则视 --force-own 决定
      const isUnresponsiveServe =
        role === "serve" && healthStatus === "unresponsive";
      if (isUnresponsiveServe || forceOwn) {
        const reason = isUnresponsiveServe
          ? "本仓库后端健康探针无响应（假死）"
          : "用户指定 --force-own 强制替换";
        const chain = collectWrapperChain(pid, procMap, protectedPids, false);
        for (const targetPid of chain) {
          enqueue(
            targetPid,
            port,
            targetPid === pid ? reason : `${reason} 父包装`,
          );
        }
        continue;
      }

      if (role === "serve" && healthStatus === "healthy") {
        warnings.push(
          `端口 :${port} 已有健康的本仓库后端实例运行中（PID ${pid}）。如需强制重启请执行 npm run clean:port -- --force-own`,
        );
        blockStart = true;
      } else {
        warnings.push(
          `端口 :${port} 已有本仓库活跃进程运行中（PID ${pid}），未强杀（如需替换请加 --force-own）`,
        );
      }
    }
  }

  return { toKill, warnings, blockStart };
}

/**
 * 安全执行外部命令并返回 stdout（失败时返回空字符串）
 */
function runSafe(bin, args) {
  try {
    return execFileSync(bin, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return "";
  }
}

/**
 * 采集跨平台进程快照
 */
function collectProcessSnapshot() {
  if (process.platform === "win32") {
    const out = runSafe("powershell", [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine | ConvertTo-Json -Compress",
    ]);
    try {
      return normalizeWinProcessList(out);
    } catch {
      return new Map();
    }
  }

  const out = runSafe("ps", ["-ax", "-o", "pid=,ppid=,stat=,command="]);
  return parsePsSnapshot(out);
}

/**
 * 查询指定端口上处于 LISTEN 状态的 PID 列表
 */
function findListeningPids(port) {
  if (process.platform === "win32") {
    const out = runSafe("netstat", ["-ano", "-p", "TCP"]);
    return parseNetstatListeningPids(out, port);
  }

  const out = runSafe("lsof", ["-nP", "-t", `-iTCP:${port}`, "-sTCP:LISTEN"]);
  return parseLsofPids(out);
}

/**
 * 探测后端 /health 是否正常响应（跨平台原生 fetch，1.5s 硬超时）
 *
 * @param {number} port 后端端口
 * @returns {Promise<'healthy' | 'unresponsive'>}
 */
async function probeServeHealth(port) {
  try {
    const res = await fetch(`http://localhost:${port}/health`, {
      signal: AbortSignal.timeout(HEALTH_PROBE_TIMEOUT_MS),
    });
    return res.ok ? "healthy" : "unresponsive";
  } catch {
    return "unresponsive";
  }
}

/**
 * 执行跨平台进程终止
 */
function terminatePid(pid) {
  if (process.platform === "win32") {
    runSafe("taskkill", ["/PID", String(pid), "/T", "/F"]);
    return;
  }

  try {
    process.kill(pid, "SIGKILL");
  } catch (err) {
    if (err && err.code !== "ESRCH") {
      console.warn(`[clean-dev] 结束 PID ${pid} 失败: ${err.message}`);
    }
  }
}

/**
 * CLI 主入口
 */
async function main() {
  const args = parseArgs(process.argv.slice(2));
  const targets = resolveTargetPorts(args, REPO_ROOT);
  const procMap = collectProcessSnapshot();

  const portStates = [];
  for (const { port, role } of targets) {
    const pids = findListeningPids(port);
    let healthStatus = "skipped";

    if (role === "serve" && pids.length > 0) {
      // 若全部监听进程都已处于 POSIX 挂起态，无需再浪费 1.5s 等待超时
      const hasActive = pids.some((pid) => {
        const proc = procMap.get(pid);
        return proc && !isStoppedState(proc.stat);
      });
      if (hasActive) {
        healthStatus = await probeServeHealth(port);
      }
    }

    portStates.push({ port, role, pids, healthStatus });
  }

  const { toKill, warnings, blockStart } = planCleanupActions({
    portStates,
    procMap,
    repoRoot: REPO_ROOT,
    selfPid: process.pid,
    forceOwn: args.forceOwn,
  });

  for (const warning of warnings) {
    console.warn(`[clean-dev] ⚠️  ${warning}`);
  }

  if (toKill.length === 0) {
    if (args.dryRun) {
      console.log("[clean-dev] 预演模式：未发现需要清理的挂起或假死开发进程。");
    }
    if (blockStart) {
      process.exit(1);
    }
    return;
  }

  for (const item of toKill) {
    const prefix = args.dryRun
      ? "[clean-dev] [DRY-RUN] 拟清理"
      : "[clean-dev] 🧹 正在清理";
    console.log(
      `${prefix} PID ${item.pid}（:${item.port}，${item.reason}）：${item.command}`,
    );
    if (!args.dryRun) {
      terminatePid(item.pid);
    }
  }

  if (!args.dryRun) {
    // 给操作系统留出短暂的 socket 释放窗口，避免紧接着启动触发瞬态 EADDRINUSE
    await new Promise((resolve) => setTimeout(resolve, 150));
    console.log(
      `[clean-dev] ✅ 已清理 ${toKill.length} 个挂起/假死进程，端口已释放。`,
    );
  }

  if (blockStart) {
    process.exit(1);
  }
}

const isEntrypoint =
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  main().catch((err) => {
    console.error(`[clean-dev] 执行异常: ${err?.message || err}`);
    process.exit(1);
  });
}
