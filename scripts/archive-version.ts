import { loadEnvConfig } from "@next/env";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  existsSync,
  renameSync,
} from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { boundary, digest, cap, floor } from "../src/lib/archive/core";
import { contracts, framesFor, symbols } from "../src/lib/archive/universe";
import { valuation } from "../src/lib/archive/policy";
import { quality } from "../src/lib/archive/verify";
loadEnvConfig(process.cwd(), true);
const root = ".local/history-center/",
  dir = root + "versions/";
mkdirSync(dir, { recursive: true, mode: 0o700 });
function store(value: unknown) {
  const hash = digest(value),
    path = dir + hash + ".json.gz";
  if (!existsSync(path)) {
    writeFileSync(path + ".tmp", gzipSync(JSON.stringify(value)), {
      mode: 0o600,
    });
    renameSync(path + ".tmp", path);
  }
  assert.equal(
    digest(JSON.parse(gunzipSync(readFileSync(path)).toString())),
    hash,
  );
  return hash;
}
async function run() {
  const { db } = await import("../src/lib/learning/db");
  const pages = await db.devBatch.findMany({
    where: { state: "stored" },
    orderBy: { id: "asc" },
    select: {
      id: true,
      symbol: true,
      contract: true,
      frame: true,
      through: true,
      digest: true,
      rows: true,
    },
  });
  const fx = await db.devFx.findMany({
    orderBy: { session: "asc" },
    select: {
      session: true,
      dkkPerUsd: true,
      dkkPerEuro: true,
      usdPerEuro: true,
      source: true,
    },
  });
  assert(
    fx.every(
      (r) => Math.abs(r.dkkPerEuro / r.usdPerEuro - r.dkkPerUsd) < 1e-12,
    ),
  );
  const reference: Record<string, [number, number]> = JSON.parse(
    readFileSync(root + "reference.json", "utf8"),
  );
  Object.keys(reference).forEach(boundary);
  const days = new Set<string>(),
    coverage = [];
  for (const symbol of symbols) {
    const own = pages.filter((x) => x.symbol === symbol);
    const sessions = await db.devSession.findMany({
      where: {
        symbol,
        batch: { in: own.filter((x) => x.frame === "cal").map((x) => x.id) },
      },
      orderBy: { session: "asc" },
    });
    sessions.forEach((x) => days.add(x.session));
    const daily = new Map<string, number>();
    for (const frame of framesFor(symbol)
      .slice()
      .sort((a, b) => (a === "cal" ? -1 : b === "cal" ? 1 : 0))) {
      const group = own.filter((x) => x.frame === frame);
      const bars =
        frame === "cal"
          ? []
          : await db.devBar.findMany({
              where: { symbol, frame, batch: { in: group.map((x) => x.id) } },
              orderBy: { stamp: "asc" },
            });
      const rows = frame === "cal" ? sessions : bars;
      const buckets = new Map<string, unknown[]>();
      for (const x of rows) {
        boundary(x.session);
        if (!buckets.has(x.batch)) buckets.set(x.batch, []);
        buckets.get(x.batch)!.push(
          "stamp" in x
            ? {
                session: x.session,
                stamp: x.stamp,
                open: x.open,
                high: x.high,
                low: x.low,
                close: x.close,
                volume: x.volume,
              }
            : {
                session: x.session,
                opens: x.opens,
                closes: x.closes,
                zone: x.zone,
              },
        );
        if (frame === "1d" && "stamp" in x) daily.set(x.session, x.close);
      }
      for (const p of group) {
        boundary(p.through);
        assert.equal(p.contract, contracts[symbol]);
        const values = buckets.get(p.id);
        assert.equal(values?.length, p.rows);
        assert.equal(digest(values), p.digest);
        store(values);
      }
      const from = rows[0]?.session ?? null;
      const seen = new Set(rows.map((r) => r.session));
      const calendarCheck =
        frame === "cal"
          ? {
              absent: Object.keys(reference).filter(
                (d) => from && d >= from && d !== "2025-01-09" && !seen.has(d),
              ),
              unexpected: sessions
                .filter(
                  (s) =>
                    !reference[s.session] ||
                    s.session === "2025-01-09" ||
                    reference[s.session][0] !== +s.opens ||
                    reference[s.session][1] !== +s.closes,
                )
                .map((s) => s.session),
            }
          : undefined;
      coverage.push({
        calendarCheck,
        independentDaily:
          frame === "1d"
            ? {
                absent: Object.keys(reference).filter(
                  (d) =>
                    from && d >= from && d !== "2025-01-09" && !seen.has(d),
                ),
                unexpected: [...seen].filter(
                  (d) => !reference[d] || d === "2025-01-09",
                ),
              }
            : undefined,
        symbol,
        frame,
        from,
        to: rows.at(-1)?.session ?? null,
        count: rows.length,
        checks:
          frame === "cal"
            ? null
            : quality(bars, sessions, frame, daily, from ?? "9999-12-31"),
      });
    }
  }
  assert(
    pages.every(
      (p) =>
        symbols.includes(p.symbol) &&
        framesFor(p.symbol).some((f) => f === p.frame),
    ),
  );
  function quote(currency: string) {
    const lines = readFileSync(root + "seed-" + currency + ".csv", "utf8")
      .trim()
      .split(/\r?\n/);
    assert.equal(lines.length, 2);
    const fields = lines[1].split(",");
    assert.equal(fields[0], "EXR.D." + currency + ".EUR.SP00.A");
    assert.equal(fields[6], "2016-12-16");
    assert.equal(fields[8], "A");
    assert(Number.isFinite(+fields[7]) && +fields[7] > 0);
    return +fields[7];
  }
  const seed = {
    session: "2016-12-16",
    dkkPerEuro: quote("DKK"),
    usdPerEuro: quote("USD"),
  };
  const rates = valuation([...days].sort(), [
    { ...seed, dkkPerUsd: seed.dkkPerEuro / seed.usdPerEuro },
    ...fx,
  ]);
  const manifest = {
    schema: 1,
    scope: "development only",
    floor,
    cap,
    validation: "excluded after cap",
    ready: false,
    source: "IBKR SMART TRADES RTH USD, daily date key and intraday UTC start",
    returns: "split-adjusted price only, no dividend or total return",
    actions: "Incomplete. No additional adjustments",
    calendar: "IBKR SCHEDULE Eastern converted to UTC",
    reference: store(reference),
    calendarException: "2025-01-09 national mourning closure",
    closeAudit: JSON.parse(readFileSync(root + "close-audit.json", "utf8")),
    actionEvidence: JSON.parse(
      readFileSync("docs/archive-actions.json", "utf8"),
    ),
    fx: "ECB DKK per USD, strict prior date, 7 calendar days maximum, valuation only",
    raw: store(fx),
    seed,
    contracts,
    valuation: store(rates),
    coverage,
    pages,
  };
  const version = store(manifest);
  const summary = {
    version,
    pages: pages.length,
    days: rates.length,
    missing: rates.filter((r) => !r.date).length,
    bridged: rates.filter((r) => r.date && r.missingSameDay).length,
  };
  writeFileSync(root + "version.tmp", JSON.stringify(summary));
  renameSync(root + "version.tmp", root + "version.json");
  console.log(summary);
}
void run();
