import { loadEnvConfig } from "@next/env";
import { readFileSync, writeFileSync } from "node:fs";
import { symbols } from "../src/lib/archive/universe";
import { cap, floor, boundary } from "../src/lib/archive/core";
import assert from "node:assert/strict";
loadEnvConfig(process.cwd(), true);
const root = ".local/history-center/";
async function audit() {
  const { db } = await import("../src/lib/learning/db");
  const reference: Record<string, [number, number]> = JSON.parse(
    readFileSync(root + "reference.json", "utf8"),
  );
  const days = Object.keys(reference);
  days.forEach(boundary);
  assert(days[0] === floor && days.at(-1) === cap);
  const fx = new Set((await db.devFx.findMany()).map((x) => x.session));
  const results = [];
  for (const symbol of symbols) {
    const sessions = await db.devSession.findMany({
      where: { symbol },
      orderBy: { session: "asc" },
    });
    const dates = new Set(sessions.map((s) => s.session));
    const daily = await db.devBar.findMany({
      where: { symbol, frame: "1d" },
      orderBy: { stamp: "asc" },
    });
    const actual = new Set(daily.map((x) => x.session));
    const start = sessions[0]?.session ?? "9999-12-31";
    const absent = days.filter((d) => d >= start && !dates.has(d));
    const mismatchedHours = sessions
      .filter(
        (s) =>
          reference[s.session] &&
          (reference[s.session][0] !== +s.opens ||
            reference[s.session][1] !== +s.closes),
      )
      .map((s) => s.session);
    const other = [...dates].filter((d) => !reference[d]);
    const missingDaily = [...dates].filter(
      (d) => d >= (daily[0]?.session ?? "9999-12-31") && !actual.has(d),
    );
    const missingFX = [...dates].filter((d) => !fx.has(d));
    const outside = [...actual].filter((x) => x >= start && !dates.has(x));
    const unexpected = absent.filter((d) => d !== "2025-01-09");
    results.push({
      symbol,
      coverage: dates.size,
      start: sessions[0]?.session ?? null,
      completeSpan: start === floor,
      absent,
      mismatchedHours,
      other,
      missingDaily,
      missingFX,
      outside,
      unexpected,
    });
    console.log(
      symbol,
      dates.size,
      absent.slice(0, 3),
      mismatchedHours.length,
      other.length,
      missingDaily.length,
      missingFX.length,
      outside.length,
    );
  }
  writeFileSync(
    root + "calendar-comparison.json",
    JSON.stringify(results, null, 2),
  );
}
void audit();
