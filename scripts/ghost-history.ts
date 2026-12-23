import { loadEnvConfig } from "@next/env";
import { existsSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import type { Candle } from "../src/lib/ibkr/market-types";
loadEnvConfig(process.cwd(), true);
async function main() {
  const { db } = await import("../src/lib/learning/db");
  const { fromMarketWorker } = await import("../src/lib/ibkr/market-ipc");
  const { workerStatusPath } = await import("../src/lib/ibkr/connection");
  const stock = {
    symbol: "SPY",
    conId: 756733,
    exchange: "ARCA",
    currency: "USD",
  };
  async function guard() {
    const s = JSON.parse(readFileSync(workerStatusPath, "utf8"));
    const id = process.env.IBKR_PAPER_ACCOUNT_ID;
    const risk = await db.researchRisk.findUniqueOrThrow({ where: { id: 1 } });
    if (
      !id ||
      !s.healthy ||
      Date.now() - statSync(workerStatusPath).mtimeMs > 20000 ||
      s.currentAccount !== id ||
      !s.managedAccounts.includes(id) ||
      !s.diagnostics.paperAccountMatched ||
      !s.diagnostics.localPaperEndpoint ||
      s.diagnostics.ordersEnabled !== false ||
      (risk.settings as { killed: boolean }).killed !== true ||
      process.env.TRADING_MODE !== "paper" ||
      process.env.ENABLE_ORDERS !== "false"
    )
      throw Error("Safety check failed");
  }
  await guard();
  const schedule = await fromMarketWorker({
    kind: "strategySchedule",
    stock,
    timeframe: "1d",
  });
  const days = schedule.sessions
    .filter(
      (s) =>
        s.refDate < new Date().toISOString().slice(0, 10).replace(/-/g, ""),
    )
    .slice(-90);
  if (days.length !== 90) throw Error("Short schedule");
  const bars = new Map<string, Candle>();
  const root = ".local/ghost-v1/";
  for (let i = days.length - 1; i >= 0; ) {
    const date = days[i].refDate.replace(/(....)(..)(..)/, "$1-$2-$3");
    const end = date + "T23:00:00.000Z";
    const path = root + date + ".json";
    let batch: Candle[];
    if (existsSync(path)) {
      const saved = JSON.parse(readFileSync(path, "utf8"));
      if (
        saved.end !== end ||
        saved.stock.conId !== stock.conId ||
        saved.frame !== "5m" ||
        saved.stock.symbol !== stock.symbol ||
        saved.stock.currency !== stock.currency
      )
        throw Error("Cache mismatch");
      batch = saved.batch;
    } else {
      await delay(2500);
      await guard();
      batch = await fromMarketWorker({
        kind: "strategyHistory",
        stock,
        timeframe: "5m",
        end,
      });
      if (!batch.length || batch.at(-1)?.time.slice(0, 10) !== date)
        throw Error("Unexpected historical end " + date);
      writeFileSync(path, JSON.stringify({ stock, end, frame: "5m", batch }), {
        flag: "wx",
        mode: 0o600,
      });
    }
    for (const b of batch) {
      if (
        bars.has(b.time) &&
        JSON.stringify(bars.get(b.time)) !== JSON.stringify(b)
      )
        throw Error("Conflicting bars");
      bars.set(b.time, b);
    }
    const old = i;
    while (
      i >= 0 &&
      days[i].refDate >= batch[0].time.slice(0, 10).replace(/-/g, "")
    )
      i--;
    if (i === old) throw Error("No progress");
    console.log(date, batch.length, i + 1, "remaining");
  }
  const data = [...bars.values()]
    .filter((b) => b.time.slice(0, 10).replace(/-/g, "") >= days[0].refDate)
    .sort((a, b) => a.time.localeCompare(b.time));
  const snapshot = {
    stock,
    frame: "5m",
    source: "IBKR TRADES RTH",
    schedule: { ...schedule, sessions: days },
    data,
  };
  const path = root + "SPY-" + days.at(-1)!.refDate + ".json";
  if (!existsSync(path))
    writeFileSync(path, JSON.stringify(snapshot), { flag: "wx", mode: 0o600 });
  else if (readFileSync(path, "utf8") !== JSON.stringify(snapshot))
    throw Error("Snapshot differs");
  console.log(path, data.length);
}
main().catch((e) => {
  console.error(e.message.slice(-140));
  process.exitCode = 1;
});
