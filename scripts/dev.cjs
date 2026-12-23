const { spawn } = require("node:child_process");
const { mkdtempSync, rmSync, existsSync } = require("node:fs");
const { createServer } = require("node:net");
const { tmpdir } = require("node:os");
const { join, resolve } = require("node:path");

if (process.send) {
  // The IPC channel closes even if the launcher is killed without a signal handler.
  process.once("disconnect", () => {
    process.kill(process.pid, "SIGTERM");
    setTimeout(() => process.kill(process.pid, "SIGKILL"), 8_000).unref();
  });
} else if (require.main === module) {
  launch();
}

function launch() {
  const production = process.argv[2] === "--production";
  const nextArgs = process.argv.slice(production ? 3 : 2);
  const port = process.env.PORT ?? (production ? "3000" : "3001");
  const portFlag = nextArgs.findIndex((arg) => arg === "--port" || arg === "-p");
  const listenPort = nextArgs[portFlag + 1] && portFlag >= 0
    ? nextArgs[portFlag + 1]
    : nextArgs.find((arg) => /^--port=/.test(arg))?.slice(7) ?? port;
  const root = resolve(__dirname, "..");
  let statusDirectory;
  const env = {
    ...process.env,
    NODE_ENV: production ? "production" : "development",
    TRADING_MODE: "paper",
    ENABLE_ORDERS: "false",
  };
  const children = new Set();
  const restartTimers = new Set();
  const useProcessGroups = process.platform !== "win32";
  let stopping = false;
  let deadline;

  function signalChild(child, signal) {
    if (!child.pid) return;
    try {
      if (useProcessGroups) process.kill(-child.pid, signal);
      else child.kill(signal);
    } catch (error) {
      if (error.code !== "ESRCH") throw error;
    }
  }

  function cleanup() {
    clearTimeout(deadline);
    if (statusDirectory) rmSync(statusDirectory, { recursive: true, force: true });
  }

  function shutdown(exitCode) {
    if (stopping) return;
    stopping = true;
    process.exitCode = exitCode;
    for (const timer of restartTimers) clearTimeout(timer);
    for (const child of children) signalChild(child, "SIGTERM");
    deadline = setTimeout(() => {
      for (const child of children) signalChild(child, "SIGKILL");
    }, 8_000);
    if (!children.size) cleanup();
  }

  function start(name, args, restart = false) {
    const child = spawn(process.execPath, ["--require", __filename, ...args], {
      cwd: root,
      env,
      stdio: ["inherit", "inherit", "inherit", "ipc"],
      detached: useProcessGroups,
    });
    children.add(child);
    child.once("error", (error) => {
      console.error(`${name} could not start (${error.code ?? "unknown error"}).`);
    });
    child.once("close", (code, signal) => {
      children.delete(child);
      if (!stopping) {
        if (name === "Historical archive" && code === 0) return;
        console.error(`${name} exited (${signal ?? code}).`);
        if (name === "Market assessment" || name === "Context assessment") return;
        if (!restart) {
          shutdown(code || 1);
        } else {
          if (name === "IBKR worker") {
            rmSync(join(statusDirectory, "m.sock"), { force: true });
            rmSync(join(statusDirectory, "ibkr-status.json"), { force: true });
          }
          const timer = setTimeout(() => {
            restartTimers.delete(timer);
            start(name, args, restart);
          }, 5_000);
          restartTimers.add(timer);
        }
      }
      if (stopping && !children.size) cleanup();
    });
  }

  process.once("SIGINT", () => shutdown(130));
  process.once("SIGTERM", () => shutdown(143));

  const portCheck = createServer();
  portCheck.once("error", (error) => {
    console.error(error.code === "EADDRINUSE"
      ? `Port ${listenPort} is already in use. GHØST Trading and its workers were not started.`
      : `Could not check port 3001 (${error.code}).`);
    process.exitCode = 1;
  });
  portCheck.listen(Number(listenPort), "127.0.0.1", () => {
    portCheck.close(() => {
      if (stopping) return;
      statusDirectory = mkdtempSync(join(process.platform === "darwin" ? "/tmp" : tmpdir(), "ghost-trading-"));
      env.GHOST_IBKR_STATUS_DIR = statusDirectory;
      start("Next.js", [
        require.resolve("next/dist/bin/next"), production ? "start" : "dev",
        "--hostname", "127.0.0.1", "--port", port,
        ...nextArgs,
      ]);
      // Closed baseline serves the dashboard without resuming persisted jobs.
      if (require("../src/research-baseline.json").closed) return;
      if (existsSync(resolve(root, ".local/market-audit/authorization.json")) &&
          !existsSync(resolve(root, ".local/market-audit/M100.json"))) {
        start("Market assessment", ["--require", require.resolve("ts-node/register/transpile-only"), "scripts/market-assess.ts", "--resume"]);
      }
      if (existsSync(resolve(root, ".local/context-run/authorization.json")) &&
          !existsSync(resolve(root, ".local/context-run/result.json"))) {
        start("Context assessment", ["--require", require.resolve("ts-node/register/transpile-only"), "scripts/context-worker.ts", "--resume"]);
      }
      start("Adaptive worker", ["--require", require.resolve("ts-node/register/transpile-only"), "src/workers/adaptive-worker.ts"], true);
      start("YouTube worker", ["--require", require.resolve("ts-node/register/transpile-only"), "src/workers/youtube-worker.ts"], true);
      start("Shadow simulator", ["--require", require.resolve("ts-node/register/transpile-only"), "src/workers/shadow.ts"], true);
      if (existsSync(resolve(root, ".local/history-center/enabled"))) {
        start("Historical archive", ["--require", require.resolve("ts-node/register/transpile-only"), "src/workers/archive.ts"], true);
      }
      start("IBKR worker", ["--require", require.resolve("ts-node/register"), "src/workers/ibkr-worker.ts"], true);
    });
  });
}
