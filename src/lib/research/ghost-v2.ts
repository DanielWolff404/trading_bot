import type { Candle } from "../ibkr/market-types";
import { bullish, experiment as e, pivots, settle, sweep } from "./ghost-v1";
import { aggregate } from "./v2-data";

export type Variant = {
  minutes: 1 | 5 | 15;
  expiry: 15 | 30;
  ratio: 1.5 | 2 | 3;
  target: "liquidity" | "fixed";
};
export const grid: Variant[] = ([1, 5, 15] as const).flatMap((minutes) =>
  ([15, 30] as const).flatMap((expiry) =>
    ([1.5, 2, 3] as const).flatMap((ratio) =>
      (["liquidity", "fixed"] as const).map((target) => ({
        minutes,
        expiry,
        ratio,
        target,
      })),
    ),
  ),
);
const friction = (e.halfSpreadBps + e.slippageBps + e.fxBps) / 10000;
const buy = (p: number) => Math.ceil(p * (1 + friction) * 100) / 100;
const sell = (p: number) => Math.floor(p * (1 - friction) * 100) / 100;
const money = (n: number) => Math.round(n * 100) / 100;
const pnl = (p: number, x: number, q: number) =>
  money(((sell(x) - buy(p)) * q - 2 * e.commission) * e.fx);
export function planLong(
  v: Variant,
  equity: number,
  start: number,
  entry: number,
  low: number,
  overhead?: number,
) {
  const stop = Math.floor((low - e.buffer) * 100 + 1e-8) / 100;
  if (
    ![equity, start, entry, stop].every((n) => Number.isFinite(n) && n > 0) ||
    stop >= entry
  )
    return "invalidStop";
  if (
    v.target === "liquidity" &&
    (!overhead || !Number.isFinite(overhead) || overhead <= entry)
  )
    return "missingTarget";
  const cash = Math.floor((equity / e.fx - 2 * e.commission) / buy(entry));
  if (cash < 1) return "sizing";
  const limit = Math.min(equity * e.risk, equity - start * (1 - e.daily));
  const q = Math.min(
    cash,
    Math.floor((limit / e.fx - 2 * e.commission) / (buy(entry) - sell(stop))),
  );
  if (!Number.isSafeInteger(q) || q < 1) return "risk";
  const loss = -pnl(entry, stop, q);
  if (!(loss > 0 && loss <= limit)) return "risk";
  // The minimum gross price that still clears the requested multiple after both legs.
  const required =
    buy(entry) + ((loss * v.ratio) / e.fx + 2 * e.commission) / q;
  let target =
    v.target === "liquidity"
      ? overhead!
      : Math.ceil((required / (1 - friction)) * 100) / 100;
  if (v.target === "fixed" && pnl(entry, target, q) < loss * v.ratio)
    target = money(target + 0.01);
  const gain = pnl(entry, target, q);
  if (!Number.isFinite(gain) || gain < loss * v.ratio) return "rewardRisk";
  return { entry, stop, target, q, loss, gain };
}
type Plan = Exclude<ReturnType<typeof planLong>, string>;
export type Fill = {
  entryAt: string;
  exitAt: string;
  reason: string;
  net: number;
  r: number;
  cost: number;
  plannedRisk: number;
  quantity: number;
  entry: number;
  exit: number;
  stop: number;
  target: number;
};
export function stats(fills: Fill[]) {
  const n = fills.length,
    wins = fills.filter((f) => f.net > 0),
    losses = fills.filter((f) => f.net < 0);
  const sum = (xs: Fill[]) => xs.reduce((s, f) => s + f.net, 0);
  const net = money(sum(fills)),
    p = n ? wins.length / n : 0,
    z = 1.96;
  const center = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
  const radius =
    (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) /
    (1 + (z * z) / n);
  let peak: number = e.capital,
    eq = peak,
    dd = 0,
    ddPct = 0;
  for (const f of fills) {
    eq += f.net;
    peak = Math.max(peak, eq);
    dd = Math.max(dd, peak - eq);
    ddPct = Math.max(ddPct, ((peak - eq) / peak) * 100);
  }
  const blocks = new Set(
    fills.map((f) =>
      Math.floor((Date.parse(f.entryAt) + 3 * 86400000) / 604800000),
    ),
  ).size;
  return {
    trades: n,
    netDKK: net,
    costDKK: money(fills.reduce((a, f) => a + f.cost, 0)),
    winRate: n ? p : null,
    winWilson95: n
      ? [Math.max(0, center - radius), Math.min(1, center + radius)]
      : null,
    profitFactor: losses.length ? sum(wins) / -sum(losses) : null,
    maxClosedDrawdownDKK: money(dd),
    maxClosedDrawdownPct: ddPct,
    averageR: n ? fills.reduce((a, f) => a + f.r, 0) / n : null,
    expectancyDKK: n ? net / n : null,
    activeWeeks: blocks,
    status: n < 30 || blocks < 8 ? "inconclusive" : "exploratory only",
  };
}

// Pure historical kernel. The study command gates access to the frozen archive.
export function simulate(v: Variant, days: Candle[][]) {
  const fills: Fill[] = [];
  const counts = {
    bias: 0,
    sweep: 0,
    structure: 0,
    expiry: 0,
    timing: 0,
    biasLost: 0,
    missingTarget: 0,
    rewardRisk: 0,
    sizing: 0,
    risk: 0,
    invalidStop: 0,
    missed: 0,
    confirmed: 0,
    breaches: 0,
    dailyHalts: 0,
  };
  let equity: number = e.capital;
  const higher: Candle[] = [],
    five: Candle[] = [];
  for (const minutes of days) {
    const dayStart = equity;
    const fives = aggregate(minutes, 5),
      fifteens = aggregate(minutes, 15);
    let setup:
        | (NonNullable<ReturnType<typeof sweep>> & { at: number })
        | undefined,
      pending: Plan | undefined,
      pos: (Plan & { time: string }) | undefined,
      halted = false;
    for (const [index, b] of minutes.entries()) {
      const m = index + 1;
      if (pending) {
        if (b.open <= pending.entry)
          pos = { ...pending, entry: b.open, time: b.time };
        else counts.missed++;
        pending = undefined;
      }
      if (pos) {
        const exit = settle(pos, b, m === minutes.length);
        if (exit) {
          const net = pnl(pos.entry, exit.price, pos.q);
          fills.push({
            entryAt: pos.time,
            exitAt: b.time,
            net,
            r: net / pos.loss,
            cost: money((exit.price - pos.entry) * pos.q * e.fx - net),
            plannedRisk: pos.loss,
            reason: exit.reason,
            quantity: pos.q,
            entry: pos.entry,
            exit: exit.price,
            stop: pos.stop,
            target: pos.target,
          });
          equity = money(equity + net);
          if (-net > pos.loss || equity < dayStart * (1 - e.daily))
            counts.breaches++;
          if (equity <= dayStart * (1 - e.daily)) {
            halted = true;
            counts.dailyHalts++;
          }
          pos = undefined;
        }
      }
      if (m % 15 === 0) higher.push(fifteens[m / 15 - 1]);
      const bar = m % 5 === 0 ? fives[m / 5 - 1] : undefined;
      const prev = five.slice(-78);
      if (bar) five.push(bar);
      if (pos || halted) continue;
      if (m >= 60) {
        if (setup) counts.timing++;
        setup = undefined;
        continue;
      }
      if (!bullish(higher.slice(-52))) {
        if (bar) counts.bias++;
        if (setup) counts.biasLost++;
        setup = undefined;
        continue;
      }
      if (!setup) {
        if (!bar) continue;
        const found = sweep(prev, bar);
        if (found) setup = { ...found, at: m };
        else counts.sweep++;
        continue;
      }
      if (b.low <= setup.low) {
        counts.structure++;
        setup = undefined;
        continue;
      }
      if (
        m % v.minutes === 0 &&
        m - v.minutes >= setup.at &&
        b.close > setup.trigger
      ) {
        counts.confirmed++;
        const high = Math.max(
          ...minutes
            .slice(Math.min(m - v.minutes, Math.floor((m - 1) / 5) * 5), m)
            .map((c) => c.high),
        );
        const target = pivots(prev, "high", true)
          .filter((h) => h > high)
          .sort((a, b) => a - b)[0];
        const plan = planLong(v, equity, dayStart, b.close, setup.low, target);
        if (typeof plan === "string") counts[plan]++;
        else pending = plan;
        setup = undefined;
      } else if (m - setup.at >= v.expiry) {
        counts.expiry++;
        setup = undefined;
      }
    }
    if (pos || pending) throw Error("Session not flat");
  }
  return { metrics: stats(fills), counts, fills };
}
