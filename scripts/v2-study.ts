import { loadEnvConfig } from "@next/env";
import { createHash } from "node:crypto";
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { grid, simulate } from "../src/lib/research/ghost-v2";
import {
  symbols,
  universe,
  validateMinutes,
  aggregate,
} from "../src/lib/research/v2-data";
import type { HistoricalSession, Candle } from "../src/lib/ibkr/market-types";
import { inspectSeries } from "../src/lib/research/readiness";
loadEnvConfig(process.cwd(), true);
const root = ".local/ghost-v2/";
const read = (key: string) =>
  JSON.parse(readFileSync(root + key + ".json", "utf8"));
async function main() {
  const { db } = await import("../src/lib/learning/db");
  const risk = await db.researchRisk.findUniqueOrThrow({ where: { id: 1 } });
  if (
    (risk.settings as { killed: boolean }).killed !== true ||
    process.env.TRADING_MODE !== "paper" ||
    process.env.ENABLE_ORDERS !== "false"
  )
    throw Error("Unsafe state");
  const hash = createHash("sha256");
  for (const path of [
    "scripts/v2-study.ts",
    "scripts/v2-history.ts",
    "docs/ghost-v2.md",
    "src/lib/research/ghost-v2.ts",
    "src/lib/research/v2-data.ts",
    "src/lib/research/ghost-v1.ts",
    "src/lib/research/readiness.ts",
    "src/lib/research/history.ts",
    "src/lib/learning/engine.ts",
  ])
    hash.update(readFileSync(path));
  const now = Date.now();
  let calendar: HistoricalSession[] = [];
  const archive = new Map<string, Candle[][]>();
  let aligned: string[] = [];
  for (const symbol of symbols) {
    const stock = {
      symbol,
      conId: universe[symbol],
      currency: "USD",
      exchange: symbol === "SPY" ? "ARCA" : "NASDAQ",
    };
    const schedule = read(symbol + "-schedule");
    assert.deepEqual(schedule.request, {
      kind: "strategySchedule",
      stock,
      timeframe: "1d",
    });
    assert(["US/Eastern", "America/New_York"].includes(schedule.data.timeZone));
    const days: HistoricalSession[] = schedule.data.sessions
      .filter((s: HistoricalSession) => s.refDate <= "20261218")
      .slice(-180);
    assert(
      days.length === 180 &&
        days.at(-1)?.refDate === "20261218" &&
        days.every((d, i) => !i || d.refDate > days[i - 1].refDate),
    );
    if (calendar.length) assert.deepEqual(days, calendar);
    calendar = days;
    hash.update(JSON.stringify(schedule));
    const data: Candle[][] = [];
    const dates: string[] = [];
    for (const day of days) {
      const key = symbol + "-" + day.refDate;
      if (!existsSync(root + key + ".json")) continue;
      const saved = read(key);
      assert.deepEqual(saved.request, {
        kind: "strategyHistory",
        stock,
        timeframe: "1m",
        end:
          day.refDate.replace(/(....)(..)(..)/, "$1-$2-$3") + "T23:00:00.000Z",
      });
      validateMinutes(day, saved.data, now);
      data.push(saved.data);
      dates.push(day.refDate);
      hash.update(JSON.stringify(saved));
    }
    archive.set(symbol, data);
    aligned =
      symbol === symbols[0]
        ? dates
        : aligned.filter((date) => dates.includes(date));
    console.log(symbol, data.length, "sessions", data.flat().length, "minutes");
  }
  console.log("Synchronized sessions", aligned.length);
  const common = calendar.filter((day) => aligned.includes(day.refDate));
  if (common.length) {
    for (const [symbol, list] of archive)
      archive.set(
        symbol,
        list.filter((day) =>
          aligned.includes(day[0].time.slice(0, 10).replace(/-/g, "")),
        ),
      );
    for (const n of [1, 5, 15] as const) {
      let baseline: string[] = [];
      for (const [symbol, days] of archive) {
        const series = days.flatMap((day) => aggregate(day, n));
        const times = series.map((b) => b.time);
        if (baseline.length) assert.deepEqual(times, baseline);
        baseline = times;
        if (series.length < 60) continue;
        const report = inspectSeries(
          series,
          [],
          { timeZone: "America/New_York", sessions: common },
          `${n}m` as const,
          now,
        );
        assert(
          !report.invalid &&
            !report.gaps &&
            !report.missing &&
            report.sessionsChecked === common.length &&
            report.bars === series.length,
          symbol + " failed " + n + "m checks",
        );
      }
      console.log(n + "m aligned bars per symbol", baseline.length);
    }
  }
  if (aligned.length !== 180) {
    console.log("HOLD — archive incomplete");
    process.exitCode = 2;
    return;
  }
  const digest = hash.digest("hex");
  const path = root + digest + ".json";
  if (process.argv[2] !== digest) {
    console.log("HOLD — manual approval required", digest);
    return;
  }
  if (existsSync(path)) throw Error("Results already preserved");
  const results = grid.map((variant) => ({
    variant,
    instruments: Object.fromEntries(
      [...archive].map(([symbol, days]) => [symbol, simulate(variant, days)]),
    ),
  }));
  writeFileSync(
    path,
    JSON.stringify({ digest, scope: "development only", results }, null, 2),
    { flag: "wx", mode: 0o600 },
  );
  console.log("Preserved", path);
}
main().catch((e) => {
  console.error(e.message.slice(-180));
  process.exitCode = 1;
});
