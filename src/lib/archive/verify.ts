import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import type {
  DevBatch,
  DevSession,
  DevBar,
  PrismaClient,
} from "@prisma/client";
import { cap, floor, digest } from "./core";
import { symbols, framesFor } from "./universe";

const root = ".local/history-center/";
const span = Date.parse(cap) - Date.parse(floor) + 86400000;
export function expected(
  session: Pick<DevSession, "opens" | "closes" | "session">,
  frame: string,
) {
  if (frame === "1d") return [Date.parse(session.session)];
  // IBKR native intraday boundaries align to UTC buckets, retaining a partial opening bar.
  const ms =
    ({ "4h": 240, "1h": 60, "15m": 15 } as Record<string, number>)[frame] *
    60000;
  if (!ms) throw Error("Unsupported archive frame");
  const start = +session.opens,
    stamps = [start];
  for (let t = (Math.floor(start / ms) + 1) * ms; t < +session.closes; t += ms)
    stamps.push(t);
  return stamps;
}
function verifyBatches<T extends { batch: string }>(
  batches: DevBatch[],
  values: T[],
  project: (x: T) => unknown,
) {
  const byId = new Map<string, unknown[]>();
  for (const x of values) {
    if (!byId.has(x.batch)) byId.set(x.batch, []);
    byId.get(x.batch)!.push(project(x));
  }
  let corrupt = 0;
  for (const b of batches) {
    const list = byId.get(b.id);
    if (!list || list.length !== b.rows || digest(list) !== b.digest) corrupt++;
    byId.delete(b.id);
  }
  return corrupt + byId.size;
}
export function quality(
  bars: DevBar[],
  sessions: DevSession[],
  frame: string,
  daily: Map<string, number>,
  first: string,
) {
  const starts = new Set(bars.map((x) => +x.stamp));
  const known = new Set(sessions.map((s) => s.session));
  const wanted = new Set<number>();
  let missing = 0,
    compared = 0,
    differ = 0,
    maxDelta = 0;
  const gaps: string[] = [];
  const last = new Map(bars.map((x) => [x.session, x.close]));
  for (const s of sessions) {
    if (s.session < first) continue;
    const times = expected(s, frame);
    for (const t of times) {
      wanted.add(t);
      if (!starts.has(t)) {
        missing++;
        gaps.push(new Date(t).toISOString());
      }
    }
    const other = daily.get(s.session),
      value = last.get(s.session);
    if (
      frame !== "1d" &&
      other !== undefined &&
      value !== undefined &&
      starts.has(times.at(-1)!)
    ) {
      compared++;
      const delta = Math.abs(other - value);
      maxDelta = Math.max(maxDelta, delta);
      if (delta > 0.00001) differ++;
    }
  }
  return {
    expected: wanted.size,
    missing,
    gaps,
    duplicates: bars.length - starts.size,
    offGrid: bars.filter((b) => known.has(b.session) && !wanted.has(+b.stamp))
      .length,
    unverified: bars.filter((b) => !known.has(b.session)).length,
    missingVolume: bars.filter((b) => b.volume === null).length,
    compared,
    differ,
    maxDelta,
  };
}
export async function inspect(db: PrismaClient) {
  const batches = await db.devBatch.findMany({ where: { state: "stored" } });
  const fx = await db.devFx.findMany({ orderBy: { session: "asc" } });
  const rates = new Set(fx.map((r) => r.session));
  const streams = [],
    issues = [],
    calendars = [],
    splits = [];
  let corrupt = 0;
  for (const symbol of symbols) {
    const own = batches.filter((x) => x.symbol === symbol);
    const sessions = await db.devSession.findMany({
      where: { symbol },
      orderBy: { session: "asc" },
    });
    corrupt += verifyBatches(
      own.filter((b) => b.frame === "cal"),
      sessions,
      (x) => ({
        session: x.session,
        opens: x.opens,
        closes: x.closes,
        zone: x.zone,
      }),
    );
    calendars.push({
      symbol,
      count: sessions.length,
      from: sessions[0]?.session ?? null,
      to: sessions.at(-1)?.session ?? null,
      short: sessions.filter((s) => +s.closes - +s.opens < 390 * 60000).length,
      fxMissing: sessions.filter((s) => !rates.has(s.session)).length,
    });
    const daily = new Map<string, number>();
    for (const frame of framesFor(symbol)) {
      if (frame === "cal") continue;
      const bars = await db.devBar.findMany({
        where: { symbol, frame },
        orderBy: { stamp: "asc" },
      });
      const checks = verifyBatches(
        own.filter((b) => b.frame === frame),
        bars,
        (x) => ({
          session: x.session,
          stamp: x.stamp,
          open: x.open,
          high: x.high,
          low: x.low,
          close: x.close,
          volume: x.volume,
        }),
      );
      corrupt += checks;
      if (frame === "1d") {
        for (const b of bars) daily.set(b.session, b.close);
        for (const [ticker, date, ratio] of [
          ["AAPL", "2020-08-31", 4],
          ["TSLA", "2020-08-31", 5],
          ["TSLA", "2022-08-25", 3],
          ["NVDA", "2021-07-20", 4],
          ["NVDA", "2024-06-10", 10],
        ] as const) {
          if (symbol !== ticker) continue;
          const i = bars.findIndex((b) => b.session === date);
          splits.push({
            symbol,
            date,
            ratio,
            openToPrevious: i > 0 ? bars[i].open / bars[i - 1].close : null,
          });
        }
      }
      const from = bars[0]?.session ?? null,
        to = bars.at(-1)?.session ?? null;
      const { gaps, ...check } = quality(
        bars,
        sessions,
        frame,
        daily,
        from ?? "9999-12-31",
      );
      if (gaps.length) issues.push({ symbol, frame, gaps });
      streams.push({
        symbol,
        frame,
        from,
        to,
        rows: bars.length,
        corrupt: checks,
        progress: from
          ? (Date.parse(cap) - Date.parse(from) + 86400000) / span
          : 0,
        ...check,
      });
    }
  }
  const stored = await db.devBatch.count({ where: { state: "stored" } });
  if (stored !== batches.length) return null;
  const report = {
    at: Date.now(),
    stored,
    corrupt,
    streams,
    calendars,
    splits,
    fx: {
      count: fx.length,
      from: fx[0]?.session ?? null,
      to: fx.at(-1)?.session ?? null,
      errors: fx.filter(
        (x) =>
          Math.abs(x.dkkPerEuro / x.usdPerEuro - x.dkkPerUsd) > 1e-12 ||
          !Number.isFinite(x.dkkPerUsd) ||
          x.dkkPerUsd <= 0,
      ).length,
    },
  };
  for (const [name, value] of [
    ["gaps", issues],
    ["quality", report],
  ]) {
    writeFileSync(root + name + ".tmp", JSON.stringify(value), { mode: 0o600 });
    renameSync(root + name + ".tmp", root + name + ".json");
  }
  return report;
}
export type Quality = NonNullable<Awaited<ReturnType<typeof inspect>>>;
export function latest(): Quality | null {
  return existsSync(root + "quality.json")
    ? JSON.parse(readFileSync(root + "quality.json", "utf8"))
    : null;
}
