import {
  closeTime,
  gapBetween,
  marketStructure,
  through,
} from "../learning/engine";
import { scheduledCoverage } from "./history";
import type {
  Candle,
  HistoricalSchedule,
  Timeframe,
} from "../ibkr/market-types";

export function inspectSeries(
  raw: Candle[],
  peer: Candle[],
  schedule: HistoricalSchedule,
  frame: Timeframe,
  now: number,
) {
  const bars = raw.filter((b) => closeTime(b, frame) <= now);
  if (bars.length < 60) throw Error("Insufficient completed history");
  const invalid = bars.filter(
    (b, i) =>
      ![b.open, b.high, b.low, b.close].every(
        (n) => Number.isFinite(n) && n > 0,
      ) ||
      b.high < Math.max(b.open, b.close, b.low) ||
      b.low > Math.min(b.open, b.close) ||
      b.volume === null ||
      !Number.isFinite(b.volume) ||
      b.volume < 0 ||
      (i > 0 && Date.parse(b.time) <= Date.parse(bars[i - 1].time)),
  ).length;
  const gaps = bars.reduce(
    (n, b, i) => n + (i ? gapBetween(bars[i - 1], b, frame) : 0),
    0,
  );
  const start = bars[0].time.slice(0, 10).replace(/-/g, "");
  const coverage = scheduledCoverage(
    {
      ...schedule,
      sessions: schedule.sessions.filter((s) => s.refDate >= start),
    },
    bars,
    frame,
    now,
  );
  const boundary = Math.floor(bars.length * 0.7);
  let aligned = 0;
  const counts: Record<string, number> = {};
  const count = (label: string) => {
    counts[label] = (counts[label] ?? 0) + 1;
  };
  for (const bar of bars.slice(boundary)) {
    const cutoff = closeTime(bar, frame);
    const window = through(bars, frame, cutoff).slice(-21);
    if (window.at(-1)?.time !== bar.time)
      throw Error("Invalid decision cutoff");
    const structure = marketStructure(window)!;
    for (const [name, value] of Object.entries(structure.events))
      if (value) count(name);
    const other = through(peer, frame, cutoff).slice(-21);
    if (!window.every((b, i) => b.time === other[i]?.time)) continue;
    aligned++;
    const breaks = (w: Candle[], side: "high" | "low") =>
      w
        .slice(0, -1)
        .every((b) =>
          side === "high" ? b.high < w.at(-1)!.high : b.low > w.at(-1)!.low,
        );
    for (const side of ["high", "low"] as const)
      if (breaks(window, side) !== breaks(other, side))
        count(side === "high" ? "bearishSMT" : "bullishSMT");
  }
  return {
    frame,
    bars: bars.length,
    first: bars[0].time,
    last: bars.at(-1)!.time,
    holdoutFrom: bars[boundary].time,
    holdout: bars.length - boundary,
    aligned,
    invalid,
    gaps,
    ...coverage,
    counts,
  };
}

// Amounts in this journal must already be in DKK. Never treat USD fills as DKK.
export function summarizeJournal(
  fills: { netDkk: number; plannedRewardR: number | null }[],
  rejected: number,
  equityDkk: number[],
) {
  const starting = 10000;
  const wins = fills.filter((f) => f.netDkk > 0),
    losses = fills.filter((f) => f.netDkk < 0);
  const sum = (rows: typeof fills) => rows.reduce((n, f) => n + f.netDkk, 0);
  let peak = starting,
    drawdown = 0;
  for (const mark of equityDkk) {
    peak = Math.max(peak, mark);
    drawdown = Math.max(drawdown, peak - mark);
  }
  const targets = fills.flatMap((f) =>
    f.plannedRewardR === null ? [] : [f.plannedRewardR],
  );
  return {
    starting,
    current: starting + sum(fills),
    pnl: sum(fills),
    trades: fills.length,
    wins: wins.length,
    losses: losses.length,
    rejected,
    winRate: fills.length ? wins.length / fills.length : null,
    profitFactor: losses.length ? sum(wins) / -sum(losses) : null,
    drawdown: equityDkk.length ? drawdown : null,
    rewardR:
      targets.length === fills.length && targets.length
        ? targets.reduce((a, b) => a + b) / targets.length
        : null,
  };
}
