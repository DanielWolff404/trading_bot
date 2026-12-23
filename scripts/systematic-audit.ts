import { loadEnvConfig } from "@next/env";
import {
  readFileSync,
  writeFileSync,
  statSync,
  existsSync,
  mkdirSync,
} from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { symbols, universe } from "../src/lib/research/v2-data";
import { archive } from "./economic-data";
loadEnvConfig(process.cwd(), true);
async function audit() {
  const { db } = await import("../src/lib/learning/db");
  const { workerStatusPath } = await import("../src/lib/ibkr/connection");
  const { fromMarketWorker } = await import("../src/lib/ibkr/market-ipc");
  const root = ".local/systematic/audit/";
  mkdirSync(root, { recursive: true });
  const days = archive();
  for (const end of ["2026-12-18T23:00:00Z", "2019-12-20T23:00:00Z"]) {
    for (const timeframe of ["15m", "1h", "4h", "1d"] as const) {
      for (const symbol of symbols) {
        if (end.startsWith("2019") && symbol !== "SPY") continue;
        const file =
          root + symbol + "-" + timeframe + "-" + end.slice(0, 4) + ".json";
        if (existsSync(file)) continue;
        const id = process.env.IBKR_PAPER_ACCOUNT_ID,
          s = JSON.parse(readFileSync(workerStatusPath, "utf8"));
        const risk = await db.researchRisk.findUniqueOrThrow({
          where: { id: 1 },
        });
        assert(
          id &&
            s.healthy &&
            Date.now() - statSync(workerStatusPath).mtimeMs < 20000 &&
            s.currentAccount === id &&
            s.managedAccounts.includes(id) &&
            s.diagnostics.paperAccountMatched &&
            s.diagnostics.localPaperEndpoint &&
            s.diagnostics.ordersEnabled === false &&
            process.env.TRADING_MODE === "paper" &&
            process.env.ENABLE_ORDERS === "false" &&
            (risk.settings as { killed: boolean }).killed,
        );
        try {
          const bars = await fromMarketWorker({
            kind: "strategyHistory",
            stock: {
              symbol,
              conId: universe[symbol],
              currency: "USD",
              exchange: symbol === "SPY" ? "ARCA" : "NASDAQ",
            },
            timeframe,
            end,
          });
          assert(
            bars.length &&
              bars.every(
                (b, i) =>
                  b.time.slice(0, 10) <= end.slice(0, 10) &&
                  (!i || b.time > bars[i - 1].time),
              ),
          );
          const byDay = new Map<string, number>();
          for (const b of bars)
            byDay.set(b.time.slice(0, 10).replace(/-/g, ""), b.close);
          let overlap = 0,
            mismatches = 0;
          for (const day of days) {
            const close = byDay.get(day.date);
            if (close === undefined) continue;
            overlap++;
            if (
              Math.abs(
                close -
                  day.series.find((x) => x.symbol === symbol)!.bars.at(-1)!
                    .close,
              ) > 0.00001
            )
              mismatches++;
          }
          const row = {
            symbol,
            timeframe,
            end,
            first: bars[0].time,
            last: bars.at(-1)!.time,
            count: bars.length,
            sessions: byDay.size,
            overlap,
            mismatches,
          };
          writeFileSync(file, JSON.stringify(row), { flag: "wx" });
          console.log(
            symbol,
            timeframe,
            end.slice(0, 4),
            bars.length,
            overlap,
            mismatches,
          );
        } catch {
          console.log(symbol, timeframe, end.slice(0, 4), "unverified");
        }
        await delay(1300);
      }
    }
  }
}
void audit();
