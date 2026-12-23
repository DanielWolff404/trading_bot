import { loadEnvConfig } from "@next/env";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
loadEnvConfig(process.cwd(), true);
async function run() {
  const { db } = await import("../src/lib/learning/db");
  const { workerStatusPath } = await import("../src/lib/ibkr/connection");
  const { fromMarketWorker } = await import("../src/lib/ibkr/market-ipc");
  const rows = [];
  for (const text of [
    "IWM",
    "EFA",
    "EEM",
    "SHY",
    "TLT",
    "LQD",
    "GLD",
    "VNQ",
    "DBC",
  ]) {
    const id = process.env.IBKR_PAPER_ACCOUNT_ID,
      s = JSON.parse(readFileSync(workerStatusPath, "utf8"));
    const risk = await db.researchRisk.findUniqueOrThrow({ where: { id: 1 } });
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
      const contracts = (
        await fromMarketWorker({ kind: "search", text })
      ).filter((x) => x.symbol === text && x.currency === "USD");
      rows.push({ text, contracts });
      console.log(text, contracts.length);
    } catch {
      rows.push({ text, error: "Unavailable" });
    }
    await delay(1500);
  }
  writeFileSync(".local/history-center/candidates.json", JSON.stringify(rows));
}
void run();
