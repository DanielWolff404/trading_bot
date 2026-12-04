import { fromMarketWorker } from "../ibkr/market-ipc";
import type { Candle, HistoricalSchedule, Stock, Timeframe } from "../ibkr/market-types";
import { LearningError } from "../learning/types";
import { db } from "../learning/db";
import { closeTime, gapBetween, minutes, type History } from "../learning/engine";

function sessionTime(label: string, formatter: Intl.DateTimeFormat) {
  const match = /^(\d{4})(\d{2})(\d{2})[- ](\d{2}:\d{2}:\d{2})$/.exec(label);
  if (!match) return NaN;
  const local = `${match[1]}-${match[2]}-${match[3]}T${match[4]}`;
  const wallTime = new Date(`${local}Z`);
  if (!Number.isFinite(wallTime.getTime())) return NaN;
  const offset = formatter.formatToParts(wallTime).find(({ type }) => type === "timeZoneName")?.value;
  if (!offset) return NaN;
  return Date.parse(local + (offset === "GMT" ? "Z" : offset.replace(/^GMT/, "")));
}

export function scheduledCoverage(schedule: HistoricalSchedule, candles: Candle[], timeframe: Timeframe, cutoff: number) {
  const formatter = new Intl.DateTimeFormat("en-US", { timeZone: schedule.timeZone, timeZoneName: "longOffset" });
  const starts = new Set(candles.map(({ time }) => Date.parse(time)));
  const interval = minutes[timeframe] * 60_000;
  let sessionsChecked = 0;
  let missing = 0;
  for (const session of schedule.sessions) {
    const start = sessionTime(session.startDateTime, formatter);
    const end = sessionTime(session.endDateTime, formatter);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    if (timeframe === "1d") {
      const match = /^(\d{4})(\d{2})(\d{2})$/.exec(session.refDate);
      if (!match) continue;
      const time = `${match[1]}-${match[2]}-${match[3]}`;
      if (closeTime({ time }, timeframe) > cutoff) continue;
      sessionsChecked++;
      if (!starts.has(Date.parse(time))) missing++;
      continue;
    }
    const expected = Math.ceil((end - start) / interval);
    if (start + expected * interval > cutoff) continue;
    sessionsChecked++;
    const observed = [...starts].filter((time) => time >= start && time < end).length;
    missing += Math.max(0, expected - observed);
  }
  return { sessionsChecked, missing };
}

export async function syncHistory(stock: Stock, timeframe: Timeframe, end?: string, includeCoverage = false) {
  const cutoff = Math.min(Date.now(), end ? Date.parse(end) : Infinity);
  const batch = await fromMarketWorker({ kind: "strategyHistory", stock, timeframe, end });
  const candles = batch.filter((bar) => closeTime(bar, timeframe) <= cutoff);
  const previous = candles.length && await db.historicalCandle.findFirst({
    where: { conId: stock.conId, timeframe, startsAt: { lt: new Date(candles[0].time) } },
    orderBy: { startsAt: "desc" },
  });
  const continuity = previous ? [{ ...previous, time: previous.startsAt.toISOString() }, ...candles] : candles;
  let inserted = 0;
  for (let offset = 0; offset < candles.length; offset += 500) {
    const data = candles.slice(offset, offset + 500).map(({ time, ...bar }) => ({
      ...bar, startsAt: new Date(time), conId: stock.conId, timeframe,
    }));
    inserted += (await db.historicalCandle.createMany({ data, skipDuplicates: true })).count;
  }
  const internalGaps = continuity.reduce((sum, bar, index) =>
    sum + (index ? gapBetween(continuity[index - 1], bar, timeframe) : 0), 0);
  let coverage: ReturnType<typeof scheduledCoverage> | null = null;
  if (includeCoverage) {
    await new Promise((resolve) => setTimeout(resolve, 625));
    try {
      const schedule = await fromMarketWorker({ kind: "strategySchedule", stock, timeframe, end });
      coverage = scheduledCoverage(schedule, candles, timeframe, cutoff);
    } catch { /* Completed bars and local gap diagnostics remain usable when the schedule is unavailable. */ }
  }
  return {
    received: batch.length, completed: candles.length, inserted, duplicates: candles.length - inserted,
    first: candles[0]?.time ?? null, last: candles.at(-1)?.time ?? null,
    suspectedMissing: Math.max(internalGaps, coverage?.missing ?? 0),
    sessionsChecked: coverage?.sessionsChecked ?? null,
    missingVolume: candles.filter(({ volume }) => volume === null).length,
  };
}

export async function historyCoverage(conId: number) {
  const coverage = await db.historicalCandle.groupBy({
    by: ["timeframe"], where: { conId }, _count: { _all: true },
    _min: { startsAt: true }, _max: { startsAt: true }, orderBy: { timeframe: "asc" },
  });
  return coverage.map(({ timeframe, _count, _min, _max }) =>
    ({ timeframe, bars: _count._all, first: _min.startsAt, last: _max.startsAt }));
}

export async function readHistory(stock: Stock, frames: Timeframe[], range?: { start?: string; end?: string }): Promise<History> {
  const maxBars = range ? 20_000 : 102;
  const entries = await Promise.all(frames.map(async (timeframe) => {
    const rows = await db.historicalCandle.findMany({
      where: { conId: stock.conId, timeframe, startsAt: {
        gte: range?.start ? new Date(range.start) : undefined, lt: range?.end ? new Date(range.end) : undefined,
      } },
      orderBy: { startsAt: "desc" }, take: range ? maxBars + 1 : maxBars,
    });
    if (rows.length > maxBars) throw new LearningError(`The ${timeframe} range exceeds 20,000 bars. Select a smaller date range.`, 422);
    return [timeframe, rows.reverse().map(({ startsAt, open, high, low, close, volume }) => ({
      time: timeframe === "1d" ? startsAt.toISOString().slice(0, 10) : startsAt.toISOString(),
      open, high, low, close, volume,
    }))] as const;
  }));
  return Object.fromEntries(entries);
}
