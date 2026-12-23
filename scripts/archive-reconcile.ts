import { loadEnvConfig } from "@next/env";
import { writeFileSync } from "node:fs";
import { archive } from "./economic-data";
import assert from "node:assert/strict";
import { symbols } from "../src/lib/research/v2-data";
loadEnvConfig(process.cwd(), true);
async function run() {
  const { db } = await import("../src/lib/learning/db");
  const sessions = archive();
  const report: string[] = [],
    totals: {
      symbol: string;
      frame: string;
      matchedDates: number;
      missingTerminal: number;
      differ: number;
      absoluteSum: number;
      max: number | null;
    }[] = [];
  for (const symbol of symbols) {
    const native = await db.devBar.findMany({
      where: { symbol, session: { gte: "2026-04-06", lte: "2026-12-18" } },
      orderBy: { stamp: "asc" },
    });
    for (const frame of ["1d", "4h", "1h", "15m"]) {
      const byDay = new Map(
        native
          .filter((x) => x.frame === frame)
          .map((x) => [x.session.replace(/-/g, ""), x]),
      );
      const differences = [];
      let missingTerminal = 0;
      for (const s of sessions) {
        const ref = s.series.find((x) => x.symbol === symbol)!.bars.at(-1)!;
        const v = byDay.get(s.date);
        if (!v) continue;
        if (frame !== "1d") {
          const interval =
            ({ "4h": 240, "1h": 60, "15m": 15 } as Record<string, number>)[
              frame
            ] * 60000;
          if (
            +v.stamp !==
            Math.floor(Date.parse(ref.time) / interval) * interval
          ) {
            missingTerminal++;
            continue;
          }
        }
        const delta = v.close - ref.close;
        differences.push(Math.abs(delta));
        report.push([s.date, symbol, frame, delta.toFixed(6)].join(","));
      }
      totals.push({
        symbol,
        frame,
        matchedDates: differences.length,
        missingTerminal,
        differ: differences.filter((v) => v > 1e-5).length,
        absoluteSum: differences.reduce((x, y) => x + y, 0),
        max: differences.length ? Math.max(...differences) : null,
      });
    }
  }
  const root = ".local/history-center/";
  writeFileSync(
    root + "reconciliation.csv",
    ["session,symbol,frame,nativeMinusMinuteUSD", ...report].join("\n") + "\n",
  );
  writeFileSync(root + "reconciliation.json", JSON.stringify(totals));
  for (const frame of ["1d", "4h", "1h", "15m"]) {
    const a = totals.filter((t) => t.frame === frame);
    const n = a.reduce((n, x) => n + x.matchedDates, 0);
    if (frame === "1d") assert.equal(n, 1080);
    console.log(
      frame,
      n,
      a.reduce((n, x) => n + x.differ, 0),
      a.reduce((n, x) => n + x.absoluteSum, 0) / n,
      Math.max(...a.map((x) => x.max ?? 0)),
    );
  }
}
void run();
