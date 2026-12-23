import { loadEnvConfig } from "@next/env";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  statSync,
  renameSync,
} from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import {
  symbols,
  universe,
  validateMinutes,
} from "../src/lib/research/v2-data";
import type {
  MarketRequest,
  HistoricalSchedule,
  Candle,
} from "../src/lib/ibkr/market-types";
loadEnvConfig(process.cwd(), true);
const root = ".local/ghost-v2/";
async function main() {
  const { db } = await import("../src/lib/learning/db");
  const { fromMarketWorker } = await import("../src/lib/ibkr/market-ipc");
  const { workerStatusPath } = await import("../src/lib/ibkr/connection");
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
  let last = 0;
  async function get<
    T extends Extract<
      MarketRequest,
      { kind: "strategyHistory" | "strategySchedule" }
    >,
  >(key: string, request: T) {
    const name = root + key + ".json";
    if (existsSync(name)) {
      const saved = JSON.parse(readFileSync(name, "utf8"));
      if (JSON.stringify(saved.request) !== JSON.stringify(request))
        throw Error("Cache identity mismatch");
      return saved.data;
    }
    for (let attempt = 0; ; attempt++) {
      await delay(Math.max(0, last + 10500 - Date.now()));
      await guard();
      last = Date.now();
      try {
        const data = await fromMarketWorker(request);
        if (request.kind === "strategySchedule") save(key, { request, data });
        return data;
      } catch (err) {
        const message = String(err);
        if (attempt >= 3 || !/pacing|timeout|timed out/i.test(message))
          throw err;
        await delay(/pacing/i.test(message) ? 610000 : 30000);
      }
    }
  }
  function save(key: string, value: unknown) {
    const name = root + key + ".json";
    if (existsSync(name)) return;
    writeFileSync(name + ".tmp", JSON.stringify(value), { mode: 0o600 });
    renameSync(name + ".tmp", name);
  }
  const stocks = symbols.map((symbol) => ({
    symbol,
    conId: universe[symbol],
    currency: "USD",
    exchange: symbol === "SPY" ? "ARCA" : "NASDAQ",
  }));
  let common: HistoricalSchedule["sessions"] = [];
  for (const stock of stocks) {
    const schedule: HistoricalSchedule = await get(stock.symbol + "-schedule", {
      kind: "strategySchedule",
      stock,
      timeframe: "1d",
    });
    if (!["US/Eastern", "America/New_York"].includes(schedule.timeZone))
      throw Error("Timezone");
    const days = schedule.sessions
      .filter((s) => s.refDate <= "20261218")
      .slice(-180);
    if (
      days.length !== 180 ||
      days.at(-1)?.refDate !== "20261218" ||
      days.some((d, i) => i && days[i - 1].refDate >= d.refDate) ||
      (common.length && JSON.stringify(common) !== JSON.stringify(days))
    )
      throw Error("Schedule alignment");
    common = days;
    console.log(stock.symbol, days.length, days[0].refDate);
  }
  for (const day of common.slice().reverse()) {
    for (const stock of stocks) {
      const key = stock.symbol + "-" + day.refDate;
      const request = {
        kind: "strategyHistory" as const,
        stock,
        timeframe: "1m" as const,
        end:
          day.refDate.replace(/(....)(..)(..)/, "$1-$2-$3") + "T23:00:00.000Z",
      };
      const data: Candle[] = await get(key, request);
      validateMinutes(day, data, Date.now());
      save(key, { request, data });
      console.log(key, data.length);
    }
    console.log("Synchronized", day.refDate);
  }
}
main().catch((e) => {
  console.error(e.message.slice(-140));
  process.exitCode = 1;
});
