import { sizePosition, type RiskSettings } from "../research/risk";
import type { Candle, Timeframe } from "../ibkr/market-types";
import { events, type Condition, type Direction } from "./types";

export const minutes: Record<Timeframe, number> = { "1m": 1, "5m": 5, "15m": 15, "1h": 60, "4h": 240, "1d": 1440 };
export type Rule = { id: string; category: string; condition: Condition };
export type History = Partial<Record<Timeframe, Candle[]>> & { peer?: Partial<Record<Timeframe, Candle[]>> };
const sessionDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", dateStyle: "short" });

export function gapBetween(previous: Candle, next: Candle, frame: Timeframe) {
  if (frame === "1d") return 0;
  const start = Date.parse(previous.time);
  const end = Date.parse(next.time);
  const interval = minutes[frame] * 60_000;
  if (end - start <= interval || sessionDate.format(start) !== sessionDate.format(end)) return 0;
  return Math.ceil((end - start) / interval) - 1;
}

function completeWindow(bars: Candle[], timeframe: Timeframe) {
  return bars.every((bar, index) => bar.volume !== null && (!index || !gapBetween(bars[index - 1], bar, timeframe)));
}
type Event = typeof events[number];
type Zone = { side: "bullish" | "bearish"; low: number; high: number; created: string; inverted: string | null };

export function closeTime(candle: Pick<Candle, "time">, timeframe: Timeframe) {
  // IBKR daily RTH bars carry a session date. Release them at 00:00 New York time or later.
  return Date.parse(candle.time) + minutes[timeframe] * 60_000 + (timeframe === "1d" ? 5 * 3600_000 : 0);
}

export function through(bars: Candle[], timeframe: Timeframe, cutoff: number) {
  let left = 0;
  let right = bars.length;
  while (left < right) {
    const middle = Math.floor((left + right) / 2);
    if (closeTime(bars[middle], timeframe) <= cutoff) left = middle + 1;
    else right = middle;
  }
  return bars.slice(Math.max(0, left - 101), left);
}

export function marketStructure(bars: Candle[]) {
  const last = bars.at(-1);
  const prior = bars.slice(0, -1);
  if (!last || !prior.length) return null;
  const high = Math.max(...prior.map((bar) => bar.high));
  const low = Math.min(...prior.map((bar) => bar.low));
  const equilibrium = (high + low) / 2;
  const previous = prior.at(-1)!;
  const bias = last.close > previous.high ? "bullish" : last.close < previous.low ? "bearish" : "neutral";
  const values: Record<Event, boolean> = {
    bullishBOS: last.close > high, bearishBOS: last.close < low,
    sweptHigh: last.high > high && last.close <= high, sweptLow: last.low < low && last.close >= low,
    aboveEquilibrium: last.close > equilibrium, belowEquilibrium: last.close < equilibrium,
    bullishBias: bias === "bullish", bearishBias: bias === "bearish",
    bullishSMT: false, bearishSMT: false, bullishFVG: false, bearishFVG: false, bullishIFVG: false, bearishIFVG: false,
  };
  const zones: Zone[] = [];
  bars.forEach((bar, index) => {
    for (const zone of zones) {
      if (!zone.inverted && (zone.side === "bullish" ? bar.close < zone.low : bar.close > zone.high)) {
        zone.inverted = bar.time;
      }
    }
    const first = bars[index - 2];
    if (!first) return;
    if (bar.low > first.high) zones.push({ side: "bullish", low: first.high, high: bar.low, created: bar.time, inverted: null });
    if (bar.high < first.low) zones.push({ side: "bearish", low: bar.high, high: first.low, created: bar.time, inverted: null });
  });
  values.bullishFVG = zones.some((zone) => zone.side === "bullish" && zone.created === last.time);
  values.bearishFVG = zones.some((zone) => zone.side === "bearish" && zone.created === last.time);
  values.bullishIFVG = zones.some((zone) => zone.side === "bearish" && zone.inverted === last.time);
  values.bearishIFVG = zones.some((zone) => zone.side === "bullish" && zone.inverted === last.time);
  return { high, low, equilibrium, bias, asOf: last.time, events: values, zones };
}

export function evaluate(rules: Rule[], history: History, cutoff: number) {
  return rules.map((rule) => {
    const { condition } = rule;
    if (condition.kind === "stop") return { id: rule.id, category: rule.category, matched: true };
    const bars = through(history[condition.timeframe] ?? [], condition.timeframe, cutoff).slice(-condition.lookback - 1);
    const latest = bars.at(-1);
    // Daily series may skip holidays. Live intraday inputs are checked separately against the real-time quote.
    const maxAge = condition.timeframe === "1d" ? 5 * 86400_000 : minutes[condition.timeframe] * 120_000;
    const structure = latest && cutoff - closeTime(latest, condition.timeframe) <= maxAge &&
      bars.length > condition.lookback && completeWindow(bars, condition.timeframe) ? marketStructure(bars) : null;
    if (structure && (condition.event === "bullishSMT" || condition.event === "bearishSMT")) {
      const peer = through(history.peer?.[condition.timeframe] ?? [], condition.timeframe, cutoff).slice(-bars.length);
      const comparable = peer.length === bars.length && completeWindow(peer, condition.timeframe) &&
        peer.every((bar, index) => bar.time === bars[index].time);
      if (!comparable) return { id: rule.id, category: rule.category, matched: null };
      const last = bars.at(-1)!;
      const peerLast = peer.at(-1)!;
      const bullish = condition.event === "bullishSMT";
      const breaks = (series: Candle[], bar: Candle) => series.slice(0, -1).every((prior) =>
        bullish ? bar.low < prior.low : bar.high > prior.high);
      return { id: rule.id, category: rule.category, matched: breaks(bars, last) !== breaks(peer, peerLast) };
    }
    return { id: rule.id, category: rule.category, matched: structure?.events[condition.event] ?? null };
  });
}

export function plan(rules: Rule[], targetR?: number) {
  const entries = rules.filter(({ category }) => category === "entry");
  const sides = new Set(entries.map(({ condition }) => condition.kind === "event" ? condition.direction : undefined));
  const stops = rules.flatMap(({ condition }) => condition.kind === "stop" ? [condition.percent] : []);
  if (!entries.length || sides.size !== 1 || sides.has(undefined) || stops.length !== 1 ||
      !rules.some(({ category }) => category === "exit") || !rules.some(({ category }) => category === "invalidation")) return null;
  const timeframes = [...new Set(rules.flatMap(({ condition }) => condition.kind === "event" ? [condition.timeframe] : []))]
    .sort((a, b) => minutes[a] - minutes[b]);
  return { direction: entries[0].condition.kind === "event" ? entries[0].condition.direction as Direction : "BUY" as const,
    stop: stops[0] / 100, timeframes, ...(targetR === undefined ? {} : { targetR }) };
}

type EntryEvidence = { signalBar: Pick<Candle, keyof Candle>; matchedRuleIds: string[] };
type PendingOrder = { kind: "entry"; evidence: EntryEvidence } | { kind: "exit"; reason: string };

type SimulationRisk = { initialEquity: number; settings: RiskSettings };

export type Costs = { commission: number; spreadBps: number; slippageBps: number };

function simulate(strategy: NonNullable<ReturnType<typeof plan>>, bars: Candle[], costs: Costs,
  evaluateAt: (cutoff: number) => ReturnType<typeof evaluate>, risk?: SimulationRisk) {
  const timeframe = strategy.timeframes[0];
  const sign = strategy.direction === "BUY" ? 1 : -1;
  const friction = (costs.spreadBps / 2 + costs.slippageBps) / 10_000;
  let entry: number | null = null;
  let pending: PendingOrder | null = null;
  let entryEvidence: EntryEvidence | null = null;
  const capital = risk?.initialEquity ?? 0;
  let quantity = 0;
  let startOfDay = capital;
  let tradingDay = "";
  let enteredAt = "";
  const trades: { entryTime: string; exitTime: string; entry: number; exit: number; stop: number; quantity: number;
    entryReason: string; entryEvidence: EntryEvidence | null; exitReason: string; pnl: number; rMultiple: number }[] = [];
  const equityCurve: { time: string; equity: number; unrealized: number }[] = [];
  const marks = [0];
  const pnl: number[] = [];
  let balance = 0;
  let peak = 0;
  let drawdown = 0;
  let skippedBars = 0;
  let missingExecutionBars = 0;
  function close(price: number, time: string, exitReason: string) {
    if (entry === null) return;
    const exit = price * (1 - sign * friction);
    const gain = quantity * sign * (exit - entry) - 2 * costs.commission;
    trades.push({ entryTime: enteredAt, exitTime: time, entry, exit, quantity, stop: entry * (1 - sign * strategy.stop),
      entryReason: "Approved entry conditions matched at the prior close", entryEvidence, exitReason, pnl: gain,
      rMultiple: gain / (quantity * entry * strategy.stop) });
    pnl.push(gain);
    balance += gain;
    entry = null;
  }
  bars.forEach((bar, index) => {
    const last = index === bars.length - 1;
    const day = timeframe === "1d" ? bar.time : sessionDate.format(Date.parse(bar.time));
    if (tradingDay !== day) {
      tradingDay = day;
      startOfDay = capital + marks[marks.length - 1];
    }
    const gap = index ? gapBetween(bars[index - 1], bar, timeframe) : 0;
    missingExecutionBars += gap;
    if (pending?.kind === "exit") close(bar.open, bar.time, pending.reason);
    if (pending?.kind === "entry" && !last && !gap) {
      const price = bar.open * (1 + sign * friction);
      const stop = price * (1 - sign * strategy.stop);
      const effectiveStop = stop * (1 - sign * friction);
      quantity = risk ? sizePosition(risk.settings, strategy.direction, price, effectiveStop,
        { equity: capital + balance, startOfDay, peak: capital + peak, open: 0 }, 2 * costs.commission).quantity : 1;
      if (quantity) {
        entry = price;
        enteredAt = bar.time;
        entryEvidence = pending.evidence;
      }
    }
    pending = null;
    if (entry !== null) {
      const stop = entry * (1 - sign * strategy.stop);
      const target = strategy.targetR === undefined ? null : entry * (1 + sign * strategy.stop * strategy.targetR);
      if (target !== null && sign * (bar.open - target) >= 0) {
        close(target, bar.time, "Take profit");
      } else if (sign === 1 ? bar.low <= stop : bar.high >= stop) {
        close(sign === 1 ? Math.min(stop, bar.open) : Math.max(stop, bar.open), bar.time, "Stop loss");
      } else if (target !== null && (sign === 1 ? bar.high >= target : bar.low <= target)) {
        close(target, bar.time, "Take profit");
      }
    }
    if (last) close(bar.close, bar.time, "End of test window");
    if (!last) {
      const cutoff = closeTime(bar, timeframe);
      const next = bars[index + 1];
      // Release a signal only if the next bar opens at or after the decision. Daily dates
      // denote session labels, and the following RTH open occurs after the release time.
      const canFill = timeframe === "1d" ? next.time > bar.time : Date.parse(next.time) >= cutoff;
      const result = evaluateAt(cutoff);
      const blocked = result.some(({ category, matched }) => ["exit", "invalidation"].includes(category) && matched);
      const unknown = result.some(({ matched }) => matched === null);
      if (unknown) skippedBars++;
      if (canFill && entry !== null && (blocked || unknown)) {
        const triggered = result.filter(({ category, matched }) => ["exit", "invalidation"].includes(category) && matched);
        pending = { kind: "exit", reason: triggered.length
          ? triggered.map(({ category, id }) => `${category} rule ${id}`).join(", ") : "Rule data unavailable" };
      }
      if (canFill && entry === null && !blocked && !unknown &&
          result.filter(({ category }) => category === "entry").every(({ matched }) => matched)) {
        pending = { kind: "entry", evidence: { signalBar: bar,
          matchedRuleIds: result.filter(({ category, matched }) => category === "entry" && matched).map(({ id }) => id) } };
      }
    }
    const openPnl = entry === null ? 0 : quantity * sign * (bar.close * (1 - sign * friction) - entry) - 2 * costs.commission;
    const equity = balance + openPnl;
    peak = Math.max(peak, equity);
    drawdown = Math.max(drawdown, peak - equity);
    marks.push(equity);
    equityCurve.push({ time: bar.time, equity: capital + equity, unrealized: openPnl });
  });
  const wins = pnl.filter((gain) => gain > 0);
  const grossProfit = wins.reduce((sum, gain) => sum + gain, 0);
  const grossLoss = -pnl.filter((gain) => gain < 0).reduce((sum, gain) => sum + gain, 0);
  const validReturns = !risk || marks.slice(0, -1).every((mark) => capital + mark > 0);
  const changes = marks.slice(1).map((mark, index) => (mark - marks[index]) / (risk ? capital + marks[index] : 1));
  const average = changes.reduce((sum, value) => sum + value, 0) / changes.length;
  const deviation = Math.sqrt(changes.reduce((sum, value) => sum + (value - average) ** 2, 0) / changes.length);
  return {
    firstBar: bars[0].time, lastBar: bars.at(-1)!.time, bars: bars.length, skippedBars, missingExecutionBars, trades: pnl.length,
    netPnl: balance, winRate: pnl.length ? wins.length / pnl.length : null,
    profitFactor: grossLoss ? grossProfit / grossLoss : null, maxDrawdown: drawdown,
    expectancy: pnl.length ? balance / pnl.length : null,
    averageR: trades.length ? trades.reduce((sum, trade) => sum + trade.rMultiple, 0) / trades.length : null,
    tradeResults: trades, equityCurve,
    sharpePerBar: validReturns && deviation > 0 ? average / deviation : null,
  };
}

export function backtest(rules: Rule[], strategy: NonNullable<ReturnType<typeof plan>>, history: History, costs: Costs,
  cutoff: number, risk?: SimulationRisk, tuneStop = false) {
  const timeframe = strategy.timeframes[0];
  const bars = (history[timeframe] ?? []).filter((bar) => closeTime(bar, timeframe) <= cutoff);
  if (bars.length < 60) return null;
  const evaluations = new Map<number, ReturnType<typeof evaluate>>();
  function evaluateAt(time: number) {
    const cached = evaluations.get(time);
    if (cached) return cached;
    const result = evaluate(rules, history, time);
    evaluations.set(time, result);
    return result;
  }
  const boundary = Math.floor(bars.length * 0.7);
  const step = Math.floor((bars.length - boundary) / 3);
  const variants = tuneStop ? [strategy.stop, strategy.stop * 0.75, Math.min(0.25, strategy.stop * 1.25)]
    .filter((stop) => strategy.direction !== "SELL" || stop * (strategy.targetR ?? 0) < 1) : [];
  const walkForward = Array.from({ length: 3 }, (_, index) => {
    const start = boundary + index * step;
    const end = index === 2 ? bars.length : start + step;
    const training = bars.slice(0, start);
    let selectedStop = strategy.stop;
    let bestExpectancy = -Infinity;
    for (const stop of new Set(variants)) {
      const result = simulate({ ...strategy, stop }, training, costs, evaluateAt, risk);
      if (result.trades >= 10 && result.expectancy !== null && result.expectancy > bestExpectancy) {
        bestExpectancy = result.expectancy;
        selectedStop = stop;
      }
    }
    return {
      priorDataThrough: bars[start - 1].time,
      stopPercent: selectedStop * 100,
      fitted: bestExpectancy !== -Infinity,
      validation: simulate({ ...strategy, stop: selectedStop }, bars.slice(start, end), costs, evaluateAt, risk),
    };
  });
  return {
    walkForward,
    development: simulate(strategy, bars.slice(0, boundary), costs, evaluateAt, risk),
    outOfSample: simulate(strategy, bars.slice(boundary), costs, evaluateAt, risk),
  };
}

// Replay only timestamped decisions from a single instrument and pinned plan.
// A model can veto a deterministic entry, never create or delay one.
export function replaySignals(rules: Rule[], strategy: NonNullable<ReturnType<typeof plan>>, history: History,
  costs: Costs, cutoff: number, risk: SimulationRisk,
  signals: { at: number; action: Direction | "HOLD"; reason: string; citations: string[] }[],
  verifiedIds: Set<string>) {
  const frame = strategy.timeframes[0];
  const bars = (history[frame] ?? []).filter(bar => closeTime(bar, frame) <= cutoff);
  if (bars.length < 60 || !plan(rules, strategy.targetR) || risk.settings.killed) return null;
  const test = bars.slice(Math.floor(bars.length * 0.7));
  const signalsAt = new Map(signals.map(signal => [signal.at, signal]));
  if (signalsAt.size !== signals.length) throw Error("Conflicting decisions at the same close");
  const results = simulate(strategy, test, costs, at => {
    const signal = signalsAt.get(at);
    const matches = evaluate(rules, history, at);
    const confirmed = signal?.action === strategy.direction && signal.reason.trim() &&
      signal.citations.length && signal.citations.every(id => verifiedIds.has(id));
    return confirmed ? matches : matches.map(m => m.category === "entry" && m.matched ? { ...m, matched: false } : m);
  }, risk);
  const filled = new Set(results.tradeResults.flatMap(t => t.entryEvidence ? [closeTime(t.entryEvidence.signalBar, frame)] : []));
  return { results, decisions: signals.map(s => ({ ...s, rejected: s.action !== "HOLD" && !filled.has(s.at) })) };
}
