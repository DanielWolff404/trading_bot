import { loadEnvConfig } from "@next/env";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import assert from "node:assert/strict";
import { boundary, digest } from "../src/lib/archive/core";
loadEnvConfig(process.cwd(), true);
const root = ".local/history-center/";
function series(code: "DKK" | "USD") {
  const raw = readFileSync(root + code + ".csv", "utf8");
  const [header, ...lines] = raw.trim().split(/\r?\n/);
  assert(
    header.startsWith(
      "KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE,OBS_STATUS,",
    ),
  );
  const data = new Map<string, number>();
  for (const line of lines) {
    const [key, , , , , , day, value, status] = line.split(",", 9);
    assert(key === "EXR.D." + code + ".EUR.SP00.A" && !data.has(day));
    boundary(day);
    if (status !== "A" || !value) continue;
    assert(Number.isFinite(+value) && +value > 0);
    data.set(day, +value);
  }
  return { data, hash: digest(raw) };
}
async function run() {
  const { db } = await import("../src/lib/learning/db");
  const a = series("DKK"),
    b = series("USD");
  const rows = [...a.data].flatMap(([session, dkkPerEuro]) => {
    const usdPerEuro = b.data.get(session);
    return usdPerEuro
      ? [
          {
            session,
            dkkPerEuro,
            usdPerEuro,
            dkkPerUsd: dkkPerEuro / usdPerEuro,
            source: "ECB EXR.D.EUR.SP00.A",
          },
        ]
      : [];
  });
  assert(rows.length > 0);
  await db.$transaction(async (tx) => {
    await tx.devFx.createMany({ data: rows, skipDuplicates: true });
    const checks = new Map(
      (await tx.devFx.findMany()).map((x) => [x.session, x]),
    );
    for (const row of rows) {
      const x = checks.get(row.session);
      assert(
        x &&
          x.source === row.source &&
          x.dkkPerEuro === row.dkkPerEuro &&
          x.usdPerEuro === row.usdPerEuro &&
          Math.abs(x.dkkPerUsd - row.dkkPerUsd) < 1e-12,
      );
    }
  });
  const report = {
    rows: rows.length,
    dkk: a.data.size,
    usd: b.data.size,
    dkkHash: a.hash,
    usdHash: b.hash,
    from: rows[0].session,
    to: rows.at(-1)!.session,
  };
  writeFileSync(root + "fx.tmp", JSON.stringify(report));
  renameSync(root + "fx.tmp", root + "fx.json");
  console.log(report);
}
void run();
