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

// The archive has no persisted session calendar. Require a complete standard
// NY session for daily inputs. Short days need explicit schedule evidence.
export function reconcileDaily(day: Candle, bars: Candle[], schedule?: HistoricalSchedule) {
  const ref = day.time.replace(/-/g, "");
  const session = schedule ? schedule.sessions.find(s=>s.refDate===ref) :
    {startDateTime:ref+"-09:30:00",endDateTime:ref+"-16:00:00"};
  if (!session) return "session unavailable";
  const formatter = new Intl.DateTimeFormat("en-US", {timeZone:schedule?.timeZone ?? "America/New_York",timeZoneName:"longOffset"});
  const start = sessionTime(session.startDateTime,formatter);
  const end = sessionTime(session.endDateTime,formatter);
  if (!bars.length || bars.length !== (end-start)/60000 ||
      bars.some((b,i)=>Date.parse(b.time)!==start+i*60000)) return "incomplete or misaligned RTH minutes";
  if (day.close!==bars.at(-1)?.close) return "daily and final minute closes differ";
  if (day.open!==bars[0].open || day.high!==Math.max(...bars.map(b=>b.high)) ||
      day.low!==Math.min(...bars.map(b=>b.low))) return "daily and minute OHLC differ";
  return null;
}

export async function researchHistory(stock:Stock,frames:Timeframe[],range:{start?:string;end?:string}) {
  const history=await readHistory(stock,frames,range);
  for(const frame of frames){
    const series=history[frame]??[];
    if(!series.length || series.some((b,i)=>![b.open,b.high,b.low,b.close].every(n=>Number.isFinite(n)&&n>0) ||
        b.high<Math.max(b.open,b.close,b.low) || b.low>Math.min(b.open,b.close) ||
        b.volume===null || !Number.isFinite(b.volume) || b.volume<0 ||
        (i>0 && (Date.parse(b.time)<=Date.parse(series[i-1].time)||gapBetween(series[i-1],b,frame)>0))))
      throw new LearningError("Missing or invalid "+frame+" history for "+stock.symbol,422);
  }
  const days=history["1d"]??[];
  for(let i=0;i<days.length;i+=30){
    const batch=days.slice(i,i+30);
    const minutes=(await readHistory(stock,["1m"],{start:new Date(batch[0].time).toISOString(),
      end:new Date(Date.parse(batch.at(-1)!.time)+86400000).toISOString()}))["1m"]??[];
    for(const day of batch){
      const reason=reconcileDaily(day,minutes.filter(b=>b.time.startsWith(day.time)));
      if(reason) throw new LearningError(stock.symbol+" "+day.time+" blocked · "+reason,422);
    }
  }
  return history;
}
