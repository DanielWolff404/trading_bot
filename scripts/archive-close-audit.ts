import { loadEnvConfig } from "@next/env";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { boundary, digest } from "../src/lib/archive/core";
loadEnvConfig(process.cwd(), true);
const root = ".local/history-center/";
const references = [
  ["AAPL", "2026-06-25", 275.15, "1665650/000191870426017919/form424b2.htm"],
  [
    "NVDA",
    "2026-11-12",
    166.19,
    "895421/000183988226056482/ms20063_424b2-38632.htm",
  ],
  [
    "MSFT",
    "2026-07-01",
    384.28,
    "19617/000121390026075713/ea0297145-01_424b2.htm",
  ],
  [
    "TSLA",
    "2026-08-21",
    362.86,
    "1665650/000121390026093552/ea0303313-01_424b2.htm",
  ],
] as const;
async function audit() {
  const { db } = await import("../src/lib/learning/db");
  const rows = readFileSync(root + "reconciliation.csv", "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.split(","))
    .filter((r) => r[2] === "1d");
  assert.equal(rows.length, 1080);
  const matches = [];
  for (const [symbol, session, reference, path] of references) {
    boundary(session);
    const row = await db.devBar.findUniqueOrThrow({
      where: {
        symbol_frame_stamp: { symbol, frame: "1d", stamp: new Date(session) },
      },
    });
    const subset = rows.filter(
      ([d, s]) => s === symbol && d === session.replace(/-/g, ""),
    );
    assert.equal(subset.length, 1);
    const minute = row.close - Number(subset[0][3]);
    matches.push({
      symbol,
      session,
      source: "https://www.sec.gov/Archives/edgar/data/" + path,
      daily: Math.abs(row.close - reference) < 1e-5,
      minute: Math.abs(minute - reference) < 1e-5,
    });
  }
  const results = {
    source: "Reported closes in securities filings, no auction flags",
    matches,
    positive: rows.filter((r) => +r[3] > 0).length,
    negative: rows.filter((r) => +r[3] < 0).length,
    unchanged: rows.filter((r) => +r[3] === 0).length,
    inputs: digest(rows),
  };
  writeFileSync(root + "close-audit.json", JSON.stringify(results));
  console.table(
    matches.map(({ symbol, daily, minute }) => ({ symbol, daily, minute })),
  );
  console.log(results.positive, results.negative, results.unchanged);
}
void audit();
