import { HistoryError } from "../lib/ibkr/history-error";
import { failurePolicy, maxAttempts } from "../lib/archive/failure";
import { execFileSync } from "node:child_process";
import { loadEnvConfig } from "@next/env";
import {
  appendFileSync,
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  renameSync,
  statSync,
  statfsSync,
} from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from "node:net";
import {
  boundary,
  calendar,
  candles,
  frames,
  cap,
  floor,
  previous,
  digest,
  throttle,
} from "../lib/archive/core";
import {
  symbols,
  contracts,
  exchange,
  applicable,
} from "../lib/archive/universe";
import { inspect, latest } from "../lib/archive/verify";
import type { DevBatch } from "@prisma/client";
loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
const root = ".local/history-center/";
function save(key: string, value: unknown) {
  writeFileSync(root + key + ".tmp", JSON.stringify(value), { mode: 0o600 });
  renameSync(root + key + ".tmp", root + key + ".json");
}
function status(state: string, wait = 0, job?: string) {
  save("worker", {
    state,
    updated: Date.now(),
    wake: wait ? Date.now() + wait : null,
    job,
  });
}
function active() {
  return (
    existsSync(root + "enabled") &&
    readFileSync(root + "enabled", "utf8").trim() === cap
  );
}
export function plan(rows: DevBatch[]) {
  const jobs = [];
  for (const frame of frames)
    for (const symbol of symbols) {
      if (!applicable(symbol, frame)) continue;
      const list = rows.filter((r) => r.symbol === symbol && r.frame === frame);
      const first = list
        .filter((r) => r.state === "stored")
        .map((x) => x.firstDay!)
        .sort()[0];
      const through = first ? previous(first) : cap;
      if (through < floor) continue;
      const id = [symbol, frame, through].join("_");
      const last = list.find((x) => x.id === id);
      if (
        last &&
        (["blocked", "deferred"].includes(last.state) ||
          last.attempts >= maxAttempts)
      )
        continue;
      jobs.push({
        id,
        symbol,
        frame,
        through,
        contract: contracts[symbol],
        priority: first ? 10 + frames.indexOf(frame) : frames.indexOf(frame),
        after: last?.retryAt?.getTime() ?? 0,
      });
    }
  return jobs.sort(
    (a, b) => a.priority - b.priority || b.through.localeCompare(a.through),
  );
}
// Keep native daily priority, then interleave schedules and other timeframes.
// Use committed pages as a persistent cursor, including across worker restarts.
export function nextJob(
  jobs: ReturnType<typeof plan>,
  stored: number,
  now: number,
) {
  const ready = jobs.filter((j) => j.after <= now);
  const daily = ready.find((j) => j.frame === "1d");
  if (daily) return daily;
  const rotation = ["cal", "4h", "cal", "1h", "cal", "15m"];
  return (
    ready.find((j) => j.frame === rotation[stored % rotation.length]) ??
    ready[0]
  );
}
async function run() {
  const { db } = await import("../lib/learning/db");
  const { workerStatusPath } = await import("../lib/ibkr/connection");
  const { fromMarketWorker } = await import("../lib/ibkr/market-ipc");
  let times: number[] = existsSync(root + "pacing.json")
    ? JSON.parse(readFileSync(root + "pacing.json", "utf8"))
    : [];
  async function safe() {
    const id = process.env.IBKR_PAPER_ACCOUNT_ID;
    if (
      !active() ||
      !id ||
      process.env.TRADING_MODE !== "paper" ||
      process.env.ENABLE_ORDERS !== "false" ||
      !existsSync(workerStatusPath)
    )
      return false;
    const s = JSON.parse(readFileSync(workerStatusPath, "utf8"));
    const risk = await db.researchRisk.findUniqueOrThrow({ where: { id: 1 } });
    const disk = statfsSync(root);
    return (
      disk.bavail * disk.bsize > 5 * 1024 ** 3 &&
      s.healthy &&
      Date.now() - statSync(workerStatusPath).mtimeMs < 20000 &&
      s.currentAccount === id &&
      s.managedAccounts.includes(id) &&
      s.diagnostics.paperAccountMatched &&
      s.diagnostics.localPaperEndpoint &&
      s.diagnostics.ordersEnabled === false &&
      (risk.settings as { killed: boolean }).killed === true
    );
  }
  while (active()) {
    const rows = await db.devBatch.findMany();
    for (const row of rows) {
      if (
        ["retry", "fetching"].includes(row.state) &&
        row.attempts >= maxAttempts
      ) {
        await db.devBatch.update({
          where: { id: row.id },
          data: {
            state: "deferred",
            retryAt: null,
            issue: row.issue ?? "Attempt limit after interruption",
          },
        });
        row.state = "deferred";
      }
    }
    const jobs = plan(rows);
    const last = latest();
    const finished = rows.filter((b) => b.state === "stored").length;
    if (
      !last ||
      (last.stored !== finished &&
        (!jobs.length ||
          Date.now() - last.at > 60000 ||
          throttle(times, Date.now()) > 30000))
    ) {
      status("Verifying");
      const report = await inspect(db);
      if (report && (report.corrupt || report.fx.errors)) {
        status("Integrity hold");
        return;
      }
    }
    if (last?.corrupt || last?.fx.errors) {
      status("Integrity hold");
      return;
    }
    if (
      process.env.GHOST_IBKR_STATUS_DIR &&
      !existsSync(process.env.GHOST_IBKR_STATUS_DIR)
    ) {
      status("Waiting for app restart");
      return;
    }
    const dailyComplete =
      rows.filter(
        (b) =>
          b.state === "stored" &&
          b.firstDay === floor &&
          ["1d", "cal"].includes(b.frame),
      ).length ===
      symbols.length * 2;
    const milestone =
      dailyComplete &&
      !existsSync(root + "daily-complete.json") &&
      !existsSync(root + "snapshot-error.json");
    if (!jobs.length || milestone) {
      status("Freezing snapshot");
      try {
        for (const name of [
          "calendar",
          "reconcile",
          "close-audit",
          "version",
          "check",
        ]) {
          execFileSync(
            process.execPath,
            [
              "-r",
              "ts-node/register/transpile-only",
              "scripts/archive-" + name + ".ts",
            ],
            { stdio: "ignore", timeout: 180000 },
          );
        }
        if (milestone)
          save(
            "daily-complete",
            JSON.parse(readFileSync(root + "version.json", "utf8")),
          );
      } catch {
        status("Snapshot failed · review required");
        if (!jobs.length) return;
        save("snapshot-error", { failed: true, at: Date.now() });
      }
    }
    if (!jobs.length) {
      status(
        rows.some((r) => ["blocked", "deferred"].includes(r.state))
          ? "Queue exhausted · incomplete coverage"
          : "Finished · review coverage",
      );
      return;
    }
    const job = nextJob(jobs, finished, Date.now());
    const hold = existsSync(root + "cooldown.json")
      ? JSON.parse(readFileSync(root + "cooldown.json", "utf8"))
      : 0;
    const wait = Math.max(throttle(times, Date.now()), hold - Date.now());
    if (!job || wait > 0) {
      const ms = job
        ? wait
        : Math.max(500, Math.min(...jobs.map((j) => j.after)) - Date.now());
      status(job ? "Pacing" : "Retry wait", ms);
      await delay(Math.min(ms, 30000));
      continue;
    }
    if (!(await safe())) {
      status("Waiting for verified paper worker, risk guard or disk", 15000);
      await delay(15000);
      continue;
    }
    const { id, symbol, frame, through, contract } = job;
    const end = boundary(through);
    const stock = {
      symbol,
      conId: contract,
      currency: "USD",
      exchange: exchange(symbol),
    };
    const retryAt = new Date(Date.now() + 30000);
    const request = await db.devBatch.upsert({
      where: { id },
      create: {
        id,
        frame,
        symbol,
        contract,
        through,
        state: "fetching",
        attempts: 1,
        retryAt,
      },
      update: { state: "fetching", attempts: { increment: 1 }, retryAt },
    });
    times = times.filter((t) => t > Date.now() - 600000);
    times.push(Date.now());
    save("pacing", times);
    status("Collecting", 0, id);
    try {
      const sessions =
        frame === "cal"
          ? calendar(
              await fromMarketWorker({
                kind: "strategySchedule",
                timeframe: "1d",
                stock,
                end,
              }),
              through,
            )
          : [];
      const bars =
        frame !== "cal"
          ? candles(
              await fromMarketWorker({
                kind: "strategyHistory",
                timeframe: frame,
                stock,
                end,
              }),
              frame,
              through,
            )
          : [];
      const records = sessions.length ? sessions : bars;
      if (!records.length) throw Error("Empty response");
      const hash = digest(records);
      await db.$transaction(async (tx) => {
        if (sessions.length)
          await tx.devSession.createMany({
            data: sessions.map((x) => ({ ...x, batch: id, symbol })),
          });
        if (bars.length)
          await tx.devBar.createMany({
            data: bars.map((x) => ({ ...x, batch: id, symbol, frame })),
          });
        await tx.devBatch.update({
          where: { id },
          data: {
            state: "stored",
            rows: records.length,
            firstDay: records[0].session,
            lastDay: records.at(-1)!.session,
            digest: hash,
            retryAt: null,
            issue: null,
          },
        });
      });
    } catch (e) {
      const { state, issue, globalHold, delay } = failurePolicy(
        e,
        request.attempts,
      );
      const now = Date.now();
      if (globalHold) save("cooldown", now + globalHold);
      const retryAt = state === "retry" ? new Date(now + delay) : null;
      appendFileSync(
        root + "failures.jsonl",
        JSON.stringify({
          at: new Date(now),
          id,
          symbol,
          contract,
          frame,
          through,
          end,
          attempt: request.attempts,
          state,
          issue,
          retryAt,
          globalHold,
          broker:
            e instanceof HistoryError
              ? { code: e.code, requestId: e.requestId, message: e.detail }
              : null,
        }) + "\n",
        { mode: 0o600 },
      );
      await db.devBatch.update({
        where: { id },
        data: { state, issue, retryAt },
      });
      if (globalHold) status("Broker hold", globalHold);
    }
  }
  status("Paused");
}
if (require.main === module && active()) {
  mkdirSync(root, { recursive: true });
  const lock = createServer((s) => s.destroy());
  lock.once("error", () => process.exit(process.send ? 2 : 0));
  lock.listen(38763, "127.0.0.1", async () => {
    while (active()) {
      try {
        await run();
        break;
      } catch {
        status("Recovery wait", 30000);
        await delay(30000);
      }
    }
    process.exit(0);
  });
}
