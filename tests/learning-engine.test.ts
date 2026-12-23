import type { Candle } from "../src/lib/ibkr/market-types";
import { backtest, evaluate, marketStructure, plan, through, type Rule } from "../src/lib/learning/engine";

const start = Date.UTC(2026, 0, 5, 14, 30);
function candle(index: number, open: number, close = open, high = Math.max(open, close), low = Math.min(open, close)): Candle {
  return { time: new Date(start + index * 60_000).toISOString(), open, high, low, close, volume: 100 };
}

const rules: Rule[] = [
  { id: "entry", category: "entry", condition: { kind: "event", timeframe: "1m", event: "bullishBOS", lookback: 3, direction: "BUY" } },
  { id: "exit", category: "exit", condition: { kind: "event", timeframe: "1m", event: "bearishBOS", lookback: 3 } },
  { id: "invalid", category: "invalidation", condition: { kind: "event", timeframe: "1m", event: "bearishIFVG", lookback: 3 } },
  { id: "risk", category: "risk", condition: { kind: "stop", percent: 5 } },
];
const costs = { commission: 0.5, spreadBps: 10, slippageBps: 5 };

test("considers only completed candles and treats missing history as unknown", () => {
  const bars = [candle(0, 100), candle(1, 100), candle(2, 100), candle(3, 100, 103)];
  expect(through(bars, "1m", start + 3 * 60_000)).toHaveLength(3);
  expect(evaluate(rules, { "1m": bars }, start + 3 * 60_000)[0].matched).toBeNull();
  expect(evaluate(rules, { "1m": bars }, start + 4 * 60_000)[0].matched).toBe(true);
});

test("releases a session-dated daily candle after the session", () => {
  const bar = { ...candle(0, 100), time: "2026-01-05" };
  expect(through([bar], "1d", Date.UTC(2026, 0, 5, 19))).toEqual([]);
  expect(through([bar], "1d", Date.UTC(2026, 0, 6, 15))).toEqual([bar]);
});

test("detects an FVG inversion on the later close", () => {
  const bars = [candle(0, 100), candle(1, 102), candle(2, 105), candle(3, 105, 99)];
  expect(marketStructure(bars.slice(0, 3))?.events.bullishFVG).toBe(true);
  expect(marketStructure(bars)?.events.bearishIFVG).toBe(true);
});

test("requires explicit exits, invalidation and a single risk rule", () => {
  expect(plan(rules.slice(0, 3))).toBeNull();
  expect(plan(rules.filter(({ id }) => id !== "invalid"))).toBeNull();
  expect(plan([...rules, rules[3]])).toBeNull();
});

test("fills at the next open, prices a gap through the stop, and isolates the holdout", () => {
  const bars = Array.from({ length: 70 }, (_, index) => candle(index, index > 5 ? 90 : 100));
  bars[4] = candle(4, 100, 102);
  bars[5] = candle(5, 110);
  const strategy = plan(rules)!;
  const cutoff = start + 80 * 60_000;
  const report = backtest(rules, strategy, { "1m": bars }, costs, cutoff)!;
  expect(report.development.trades).toBe(1);
  expect(report.development.netPnl).toBeCloseTo(90 * 0.999 - 110 * 1.001 - 1);
  expect(report.outOfSample.trades).toBe(0);
  expect(report.outOfSample.firstBar).toBe(bars[49].time);
  const changedHoldout = bars.map((bar, index) => index < 49 ? bar : candle(index, 1000 + index));
  expect(backtest(rules, strategy, { "1m": changedHoldout }, costs, cutoff)?.development).toEqual(report.development);
});

test("SMT uses aligned completed peer candles and gaps remain unknown", () => {
  const bars = [candle(0, 100), candle(1, 100), candle(2, 100), candle(3, 100, 99)];
  const peer = bars.map((_, index) => candle(index, 100));
  const smt: Rule = { id: "smt", category: "entry",
    condition: { kind: "event", timeframe: "1m", event: "bullishSMT", lookback: 3, direction: "BUY" } };
  const cutoff = start + 4 * 60_000;
  expect(evaluate([smt], { "1m": bars, peer: { "1m": peer } }, cutoff)[0].matched).toBe(true);
  expect(evaluate([smt], { "1m": bars, peer: { "1m": peer.slice(1) } }, cutoff)[0].matched).toBeNull();
  expect(evaluate(rules, { "1m": [candle(-1, 100), bars[0], bars[1], bars[3]] }, cutoff)[0].matched).toBeNull();
});

test("reports separate forward windows, journaled fills, and risk-sized equity", () => {
  const bars = Array.from({ length: 70 }, (_, index) => candle(index, index > 5 ? 90 : 100));
  bars[4] = candle(4, 100, 102);
  bars[5] = candle(5, 110);
  const report = backtest(rules, plan(rules)!, { "1m": bars }, costs, start + 80 * 60_000, {
    initialEquity: 10_000, settings: { killed: false, riskPerTrade: 0.005, dailyLoss: 0.02, drawdown: 0.05, maxOpen: 1 },
  })!;
  expect(report.development.tradeResults[0]).toMatchObject({
    entryTime: bars[5].time, exitTime: bars[6].time, quantity: 8, exitReason: "Stop loss",
  });
  expect(report.development.equityCurve[0].equity).toBe(10_000);
  expect(report.walkForward.map(({ validation }) => validation.bars)).toEqual([7, 7, 7]);
});

test("uses only earlier observations to select a walk-forward stop", () => {
  const bars = Array.from({ length: 330 }, (_, index) => {
    const price = index % 8 === 4 ? 104 : index % 8 === 6 ? 92 : 100;
    return candle(index, price);
  });
  const cutoff = start + 350 * 60_000;
  const report = backtest(rules, plan(rules)!, { "1m": bars }, costs, cutoff, undefined, true)!;
  const boundary = Math.floor(bars.length * 0.7);
  const changedLater = bars.map((bar, index) => index < boundary ? bar : candle(index, 1000 + index));
  const other = backtest(rules, plan(rules)!, { "1m": changedLater }, costs, cutoff, undefined, true)!;
  expect(report.walkForward[0].fitted).toBe(true);
  expect(report.walkForward[0].stopPercent).toBe(other.walkForward[0].stopPercent);
  expect(report.development).toEqual(other.development);
});

test("fills a pinned take-profit target and gives the stop precedence on an ambiguous bar", () => {
  const bars = Array.from({ length: 70 }, (_, index) => candle(index, 100));
  bars[4] = candle(4, 100, 102);
  bars[5] = candle(5, 100, 107, 108, 99);
  const strategy = plan(rules, 1)!;
  const cutoff = start + 80 * 60_000;
  const run = () => backtest(rules, strategy, { "1m": bars }, costs, cutoff)!;
  expect(run().development.tradeResults[0]).toMatchObject({ exitTime: bars[5].time, exitReason: "Take profit" });
  bars[5] = candle(5, 100, 107, 108, 94);
  expect(run().development.tradeResults[0]).toMatchObject({ exitTime: bars[5].time, exitReason: "Stop loss" });
});

test("signal replay needs the exact confirmed close, matching side, verified citations and risk clearance", async () => {
  const { replaySignals, closeTime } = await import("../src/lib/learning/engine");
  const { defaultRisk } = await import("../src/lib/research/risk");
  const bars = Array.from({length: 80}, (_, i) => candle(i, 100));
  bars[60] = candle(60, 100, 103);
  const at = closeTime(bars[60], "1m");
  const replay = (time = at, citation = "verified", action: "BUY" | "SELL" | "HOLD" = "BUY", killed = false) =>
    replaySignals(rules, plan(rules)!, {"1m":bars}, costs, start+80*60000,
      {initialEquity:10000, settings:{...defaultRisk,killed}},
      [{at:time,action,reason:"test fixture",citations:[citation]}],new Set(["verified"]));
  expect(replay()?.results.tradeResults[0].entryTime).toBe(bars[61].time);
  expect(replay(at-1)?.decisions[0].rejected).toBe(true);
  expect(replay(at-60000)?.results.trades).toBe(0);
  expect(replay(at,"draft")?.results.trades).toBe(0);
  expect(replay(at,"verified","SELL")?.results.trades).toBe(0);
  expect(replay(at,"verified","HOLD")?.results.trades).toBe(0);
  expect(replay(at,"verified","BUY",true)).toBeNull();
});
