// Standalone cost stress process. Load the strategy only after setting the local scenario.
import { loadEnvConfig } from "@next/env";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
import { symbols, validateMinutes } from "../src/lib/research/v2-data";
import type { HistoricalSession, Candle } from "../src/lib/ibkr/market-types";
loadEnvConfig(process.cwd(), true);
async function main() {
  const root = ".local/ghost-v2/",
    digest = "2af91e1df8a04b7ee602d2399456a9c1357aaa86ffe183fd069365259f40a78e";
  const read = (name: string) =>
    JSON.parse(readFileSync(root + name + ".json", "utf8"));
  const multiplier = Number(process.argv[2]);
  assert([1.5, 2].includes(multiplier));
  const path = root + "stress-" + multiplier + ".json";
  assert(!existsSync(path));
  const { db } = await import("../src/lib/learning/db");
  const risk = await db.researchRisk.findUniqueOrThrow({ where: { id: 1 } });
  assert(
    process.env.TRADING_MODE === "paper" &&
      process.env.ENABLE_ORDERS === "false" &&
      (risk.settings as { killed: boolean }).killed === true,
  );
  const raw = read(digest);
  assert.equal(raw.digest, digest);
  const { experiment } = await import("../src/lib/research/ghost-v1");
  experiment.commission *= multiplier;
  experiment.halfSpreadBps *= multiplier;
  experiment.slippageBps *= multiplier;
  const { grid, simulate } = await import("../src/lib/research/ghost-v2");
  const archive = new Map<string, Candle[][]>();
  for (const symbol of symbols) {
    const sessions: HistoricalSession[] = read(symbol + "-schedule")
      .data.sessions.filter((d: HistoricalSession) => d.refDate <= "20261218")
      .slice(-180);
    assert.equal(sessions.length, 180);
    archive.set(
      symbol,
      sessions.map((day) => {
        const data = read(symbol + "-" + day.refDate).data;
        validateMinutes(day, data, Date.now());
        return data;
      }),
    );
  }
  const results = grid.map((variant, i) => {
    assert.deepEqual(variant, raw.results[i].variant);
    return {
      variant,
      instruments: Object.fromEntries(
        [...archive].map(([s, days]) => [s, simulate(variant, days)]),
      ),
    };
  });
  writeFileSync(
    path,
    JSON.stringify({ digest, experiment, multiplier, results }),
    { flag: "wx", mode: 0o600 },
  );
  console.log(path);
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
