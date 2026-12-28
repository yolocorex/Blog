import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseArgs,
  parseLsofPids,
  parsePsSnapshot,
  parseNetstatListeningPids,
  normalizeWinProcessList,
  isDevProcessCommand,
  isRepoProcess,
  isStoppedState,
  planCleanupActions,
} from "./clean-dev-processes.mjs";

const MOCK_ROOT = "/Users/dev/Blog";
const WIN_ROOT = "C:\\Users\\dev\\Blog";

describe("clean-dev-processes: CLI & parsing", () => {
  it("parses CLI arguments cleanly", () => {
    assert.deepEqual(parseArgs(["--target", "serve", "--dry-run"]), {
      target: "serve",
      ports: null,
      dryRun: true,
      forceOwn: false,
    });
    assert.deepEqual(parseArgs(["--ports=8090,3000,99999", "--force-own"]), {
      target: "all",
      ports: [8090, 3000],
      dryRun: false,
      forceOwn: true,
    });
  });

  it("parses lsof -t output with deduplication and excludes system PIDs", () => {
    const stdout = "0\n1\n4\n67639\n67639\nnot-a-pid\n15995\n";
    assert.deepEqual(parseLsofPids(stdout), [67639, 15995]);
  });

  it("parses POSIX ps snapshot including spaces and stopped states", () => {
    const stdout = [
      " 3570  3541 T    npm run dev",
      " 3577  3570 T    node /Users/dev/Blog/serve/node_modules/@nestjs/cli/bin/nest.js start --watch",
      "67639  3577 T    /usr/local/bin/node /Users/dev/Blog/serve/dist/main",
      " 3192  3167 S+   node /Users/dev/vue3_template_dev/node_modules/.bin/vite --mode dev",
    ].join("\n");

    const map = parsePsSnapshot(stdout);
    assert.equal(map.size, 4);
    assert.equal(map.get(67639).ppid, 3577);
    assert.equal(isStoppedState(map.get(67639).stat), true);
    assert.equal(isStoppedState(map.get(3192).stat), false);
    assert.equal(isRepoProcess(67639, map, MOCK_ROOT), true);
    assert.equal(isRepoProcess(3192, map, MOCK_ROOT), false);
  });

  it("parses Windows netstat TCP LISTENING lines for IPv4 & IPv6", () => {
    const stdout = [
      "Active Connections",
      "  Proto  Local Address          Foreign Address        State           PID",
      "  TCP    0.0.0.0:8090           0.0.0.0:0              LISTENING       1234",
      "  TCP    [::]:8090              [::]:0                 LISTENING       1234",
      "  TCP    127.0.0.1:8090         127.0.0.1:54321        ESTABLISHED     9999",
      "  TCP    [::1]:80900            [::]:0                 LISTENING       8888",
      "  TCP    0.0.0.0:3000           0.0.0.0:0              LISTENING       5678",
      "  TCP    0.0.0.0:8090           0.0.0.0:0              LISTENING       4",
    ].join("\r\n");

    assert.deepEqual(parseNetstatListeningPids(stdout, 8090), [1234]);
    assert.deepEqual(parseNetstatListeningPids(stdout, 3000), [5678]);
  });

  it("normalizes Windows PowerShell JSON for both single object and array", () => {
    const single = JSON.stringify({
      ProcessId: 4321,
      ParentProcessId: 1000,
      Name: "node.exe",
      CommandLine: `"C:\\Program Files\\nodejs\\node.exe" ${WIN_ROOT}\\serve\\dist\\main.js`,
    });
    const singleMap = normalizeWinProcessList(single);
    assert.equal(singleMap.size, 1);
    assert.equal(isRepoProcess(4321, singleMap, WIN_ROOT), true);

    const arr = JSON.stringify([
      {
        ProcessId: 100,
        ParentProcessId: 10,
        Name: "node.exe",
        CommandLine: "node a.js",
      },
      {
        ProcessId: 200,
        ParentProcessId: 100,
        Name: "esbuild.exe",
        CommandLine: "esbuild.exe",
      },
    ]);
    assert.equal(normalizeWinProcessList(arr).size, 2);
  });

  it("blocks non-dev commands from being classified as killable", () => {
    assert.equal(isDevProcessCommand("postgres -D /opt/homebrew/var/postgresql@16"), false);
    assert.equal(isDevProcessCommand("redis-server *:6379"), false);
    assert.equal(isDevProcessCommand("/bin/zsh -l"), false);
    assert.equal(
      isDevProcessCommand("/usr/local/bin/node ./dist/main.js"),
      true,
    );
  });
});

describe("clean-dev-processes: safety decision engine", () => {
  it("kills suspended own-repo listener and its suspended wrappers top-down", () => {
    const procMap = parsePsSnapshot(
      [
        "95111     1 S    /bin/zsh",
        " 3570 95111 T    npm run dev",
        " 3577  3570 T    node /Users/dev/Blog/serve/node_modules/@nestjs/cli/bin/nest.js start --watch",
        "67639  3577 T    /usr/local/bin/node ./dist/main",
        "99999 95111 S+   node /Users/dev/Blog/scripts/clean-dev-processes.mjs --target serve",
      ].join("\n"),
    );

    const result = planCleanupActions({
      portStates: [
        { port: 8090, role: "serve", pids: [67639], healthStatus: "skipped" },
      ],
      procMap,
      repoRoot: MOCK_ROOT,
      selfPid: 99999,
    });

    assert.deepEqual(
      result.toKill.map((item) => item.pid),
      [3570, 3577, 67639],
    );
    assert.equal(result.blockStart, false);
  });

  it("kills suspended other-project listener on target port while keeping active other-project listener untouched", () => {
    const procMap = parsePsSnapshot(
      [
        "50395 45672 T    npm run dev",
        "50427 50395 T    node /Users/dev/other_app/node_modules/.bin/vite --mode dev",
        " 3167  3041 S+   npm run dev",
        " 3192  3167 S+   node /Users/dev/other_app_active/node_modules/.bin/vite --mode dev",
        "99999 88888 S+   node /Users/dev/Blog/scripts/clean-dev-processes.mjs",
      ].join("\n"),
    );

    const suspendedResult = planCleanupActions({
      portStates: [
        { port: 3000, role: "web", pids: [50427], healthStatus: "skipped" },
      ],
      procMap,
      repoRoot: MOCK_ROOT,
      selfPid: 99999,
    });
    assert.deepEqual(
      suspendedResult.toKill.map((item) => item.pid),
      [50395, 50427],
    );

    const activeOtherResult = planCleanupActions({
      portStates: [
        { port: 3000, role: "web", pids: [3192], healthStatus: "skipped" },
      ],
      procMap,
      repoRoot: MOCK_ROOT,
      selfPid: 99999,
    });
    assert.deepEqual(activeOtherResult.toKill, []);
    assert.equal(activeOtherResult.warnings.length, 1);
    assert.match(activeOtherResult.warnings[0], /其他项目的活跃进程/);
  });

  it("handles active own-repo backend by health status and --force-own flag", () => {
    const procMap = parsePsSnapshot(
      [
        "15504 15503 S+   node /Users/dev/Blog/serve/node_modules/@nestjs/cli/bin/nest.js start --watch",
        "15599 15504 S+   /usr/local/bin/node ./dist/main",
        "99999 88888 S+   node /Users/dev/Blog/scripts/clean-dev-processes.mjs",
      ].join("\n"),
    );

    const healthy = planCleanupActions({
      portStates: [
        { port: 8090, role: "serve", pids: [15599], healthStatus: "healthy" },
      ],
      procMap,
      repoRoot: MOCK_ROOT,
      selfPid: 99999,
      forceOwn: false,
    });
    assert.deepEqual(healthy.toKill, []);
    assert.equal(healthy.blockStart, true);

    const unresponsive = planCleanupActions({
      portStates: [
        {
          port: 8090,
          role: "serve",
          pids: [15599],
          healthStatus: "unresponsive",
        },
      ],
      procMap,
      repoRoot: MOCK_ROOT,
      selfPid: 99999,
      forceOwn: false,
    });
    assert.deepEqual(
      unresponsive.toKill.map((item) => item.pid),
      [15504, 15599],
    );

    const forced = planCleanupActions({
      portStates: [
        { port: 8090, role: "serve", pids: [15599], healthStatus: "healthy" },
      ],
      procMap,
      repoRoot: MOCK_ROOT,
      selfPid: 99999,
      forceOwn: true,
    });
    assert.deepEqual(
      forced.toKill.map((item) => item.pid),
      [15504, 15599],
    );
  });

  it("refuses to kill non-dev processes and self ancestor chain", () => {
    const procMap = parsePsSnapshot(
      [
        " 1000     1 S    /opt/homebrew/opt/postgresql@16/bin/postgres",
        " 2000     1 S    /bin/zsh",
        " 3000  2000 S    node /Users/dev/Blog/scripts/clean-dev-processes.mjs",
      ].join("\n"),
    );

    const result = planCleanupActions({
      portStates: [
        {
          port: 8090,
          role: "serve",
          pids: [1000, 2000],
          healthStatus: "unresponsive",
        },
      ],
      procMap,
      repoRoot: MOCK_ROOT,
      selfPid: 3000,
    });
    assert.deepEqual(result.toKill, []);
    assert.equal(result.blockStart, true);
  });
});
