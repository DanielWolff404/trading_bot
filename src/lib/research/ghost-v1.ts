import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Candle } from "../ibkr/market-types";
import { closeTime } from "../learning/engine";
import { synchronizedDays, type Snapshot } from "./ghost-data";

export const experiment = {
  name: "GHØST Strategy v1",
  capital: 10000,
  risk: 0.005,
  daily: 0.01,
  minRR: 2,
  fx: 7,
  commission: 1,
  halfSpreadBps: 0.5,
  slippageBps: 1,
  fxBps: 1,
  buffer: 0.02,
  expiry: 6,
};
const e = experiment;
const friction = (e.halfSpreadBps + e.slippageBps + e.fxBps) / 10000;
const buy = (p: number) => Math.ceil(p * (1 + friction) * 100) / 100;
const sell = (p: number) => Math.floor(p * (1 - friction) * 100) / 100;
const pnl = (entry: number, exit: number, q: number) =>
  Math.round(((sell(exit) - buy(entry)) * q - 2 * e.commission) * e.fx * 100) /
  100;

// The last two bars are right-hand confirmation, never pivot candidates.
export function pivots(bars: Candle[], key: "high" | "low", untouched = false) {
  const result: number[] = [];
  for (let i = 2; i < bars.length - 2; i++) {
    const p = bars[i][key];
    const weaker = (b: Candle) => (key === "high" ? b.high < p : b.low > p);
    if (
      bars.slice(i - 2, i).every(weaker) &&
      bars.slice(i + 1, untouched ? undefined : i + 3).every(weaker)
    )
      result.push(p);
  }
  return result;
}
export function bullish(bars: Candle[]) {
  const h = pivots(bars, "high").slice(-2),
    l = pivots(bars, "low").slice(-2);
  return h.length === 2 && l.length === 2 && h[1] > h[0] && l[1] > l[0];
}
export function sweep(history: Candle[], bar: Candle) {
  const level = pivots(history, "low", true).at(-1);
  const trigger = pivots(history, "high", true).at(-1);
  if (
    !level ||
    !trigger ||
    bar.low >= level ||
    bar.close <= level ||
    bar.high >= trigger
  )
    return;
  return { low: bar.low, trigger, age: 0 };
}
export function sizeLong(
  equity: number,
  dayStart: number,
  entry: number,
  stop: number,
  target: number,
) {
  if (
    ![equity, dayStart, entry, stop, target].every(
      (v) => Number.isFinite(v) && v > 0,
    ) ||
    stop >= entry ||
    target <= entry
  )
    return;
  const budget = Math.min(equity * e.risk, equity - dayStart * (1 - e.daily));
  const cash = equity / e.fx - 2 * e.commission;
  const q = Math.min(
    Math.floor(cash / buy(entry)),
    Math.floor((budget / e.fx - 2 * e.commission) / (buy(entry) - sell(stop))),
  );
  if (!Number.isSafeInteger(q) || q < 1) return;
  const loss = -pnl(entry, stop, q),
    gain = pnl(entry, target, q);
  if (loss > budget || gain < e.minRR * loss) return;
  return { entry, stop, target, q, loss, gain };
}
type Plan = NonNullable<ReturnType<typeof sizeLong>>;
export function settle(p: Plan, b: Candle, last: boolean) {
  if (b.open <= p.stop) return { price: b.open, reason: "gap stop" };
  if (b.open >= p.target) return { price: p.target, reason: "target" };
  if (last) return { price: b.open, reason: "session" };
  if (b.low <= p.stop) return { price: p.stop, reason: "stop" };
  if (b.high >= p.target) return { price: p.target, reason: "target" };
}
export function confirm(
  setup: NonNullable<ReturnType<typeof sweep>>,
  bar: Candle,
) {
  if (bar.low <= setup.low || setup.age >= e.expiry) return "cancel";
  if (bar.close > setup.trigger) return "confirm";
  return setup.age + 1 === e.expiry ? "cancel" : "wait";
}

type Day = ReturnType<typeof synchronizedDays>[number];
type Trade = {
  at: string;
  exit: string;
  reason: string;
  quantity: number;
  netDKK: number;
  entry: number;
  stop: number;
  target: number;
  exitPrice: number;
};
function replay(days: Day[], warmup: Day[]) {
  let equity: number = e.capital,
    peak = equity,
    drawdown = 0;
  const trades: Trade[] = [];
  const five = warmup.flatMap((d) => d.five),
    higher = warmup.flatMap((d) => d.fifteen);
  let signals = 0,
    rejected = 0,
    missed = 0,
    breaches = 0;
  for (const day of days) {
    const dayStart = equity;
    let setup: ReturnType<typeof sweep>,
      pending: Plan | undefined,
      position: (Plan & { at: string }) | undefined;
    for (const [i, b] of day.five.entries()) {
      const cutoff = closeTime(b, "5m");
      if (pending) {
        if (b.open <= pending.entry)
          position = { ...pending, entry: b.open, at: b.time };
        else missed++;
        pending = undefined;
      }
      if (position) {
        const exit = settle(position, b, i === day.five.length - 1);
        if (exit) {
          const netDKK = pnl(position.entry, exit.price, position.q);
          trades.push({
            at: position.at,
            exit: b.time,
            reason: exit.reason,
            quantity: position.q,
            netDKK,
            entry: position.entry,
            stop: position.stop,
            target: position.target,
            exitPrice: exit.price,
          });
          equity = Math.round((equity + netDKK) * 100) / 100;
          if (-netDKK > position.loss || equity < dayStart * (1 - e.daily))
            breaches++;
          peak = Math.max(peak, equity);
          drawdown = Math.max(drawdown, peak - equity);
          position = undefined;
        }
      }
      const completed = day.fifteen[Math.floor(i / 3)];
      if (closeTime(completed, "15m") === cutoff) higher.push(completed);
      const history = five.slice(-78);
      five.push(b);
      // i=10 closes at 10:25 ET. A later next-open fill is excluded.
      if (
        position ||
        i > 10 ||
        equity <= dayStart * (1 - e.daily) ||
        !bullish(higher.slice(-52))
      ) {
        setup = undefined;
        continue;
      }
      if (!setup) {
        setup = sweep(history, b);
        continue;
      }
      const decision = confirm(setup, b);
      if (decision === "wait") {
        setup.age++;
        continue;
      }
      if (decision === "confirm") {
        signals++;
        const target = pivots(history, "high", true)
          .filter((h) => h > b.high)
          .sort((a, b) => a - b)[0];
        const stop = Math.floor((setup.low - e.buffer) * 100 + 1e-8) / 100;
        pending = sizeLong(equity, dayStart, b.close, stop, target);
        if (!pending) rejected++;
      }
      setup = undefined;
    }
  }
  return {
    first: days[0].refDate,
    last: days.at(-1)!.refDate,
    sessions: days.length,
    signals,
    rejected,
    missed,
    breaches,
    trades,
    netDKK: Math.round((equity - e.capital) * 100) / 100,
    closedDrawdownDKK: Math.round(drawdown * 100) / 100,
  };
}
export function reviewDigest(snapshot: Snapshot) {
  const h = createHash("sha256");
  for (const file of [
    "docs/ghost-v1.md",
    "scripts/ghost-study.ts",
    "scripts/ghost-history.ts",
    "src/lib/research/ghost-v1.ts",
    "src/lib/research/ghost-data.ts",
    "src/lib/research/history.ts",
    "src/lib/research/readiness.ts",
    "src/lib/learning/engine.ts",
  ])
    h.update(readFileSync(file));
  return h.update(JSON.stringify(snapshot)).digest("hex");
}
export function researchOnly(snapshot: Snapshot, reviewedDigest: string) {
  const requiredDigest = reviewDigest(snapshot);
  if (
    !/^[a-f0-9]{64}$/.test(requiredDigest) ||
    reviewedDigest !== requiredDigest
  )
    throw Error("Manual approval required");
  const days = synchronizedDays(snapshot, Date.now());
  return {
    development: replay(days.slice(0, 63), []),
    outOfSample: replay(days.slice(63), days.slice(0, 63)),
  };
}
