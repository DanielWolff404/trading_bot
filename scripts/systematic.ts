import { archive } from "./economic-data";
import { settlement, rate, funding } from "../src/lib/shadow/costs";
import { symbols } from "../src/lib/research/v2-data";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const root = ".local/systematic/";
const frozen =
  "86bf2beffe19f68f46d30c1525cf24c4b6f1d8d5836abf7014097c1bbd9fd87c";
export const rules = [
  "Trend",
  "Crossover",
  "Donchian",
  "Reversion",
  "Relative strength",
  "Momentum",
  "Swing",
] as const;
type Rule = (typeof rules)[number];
type Bar = { close: number; high: number };
type Days = ReturnType<typeof archive>;
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
export function rank(rule: Rule, b: Bar[], spy: number) {
  assert(b.length >= 55);
  const c = b.at(-1)!.close,
    prev = b.at(-2)!;
  const sma = (n: number, lag = 0) =>
    mean(b.slice(-n - lag, b.length - lag).map((x) => x.close));
  const positive = (x: number) => (x > 0 ? x : null);
  switch (rule) {
    case "Trend":
      return sma(50) > sma(50, 5) ? positive(c / sma(50) - 1) : null;
    case "Crossover":
      return sma(5, 1) <= sma(20, 1) ? positive(sma(5) / sma(20) - 1) : null;
    case "Donchian":
      return positive(c / Math.max(...b.slice(-21, -1).map((v) => v.high)) - 1);
    case "Reversion": {
      const m = sma(20),
        sd = Math.sqrt(mean(b.slice(-20).map((x) => (x.close - m) ** 2)));
      return sd > 0 && m - c >= 2 * sd ? (m - c) / sd : null;
    }
    case "Relative strength":
      return positive(c / b.at(-21)!.close - 1 - spy);
    case "Momentum":
      return positive(c / b.at(-6)!.close - 1);
    case "Swing":
      return c > sma(20) && prev.close < sma(5, 1) && c > sma(5)
        ? positive(c / prev.high - 1)
        : null;
  }
}
export function quantity(cash: number, price: number) {
  let n = Math.floor(cash / (price * rate));
  while (n > 0 && settlement("fixed", price, n, true) > cash) n--;
  return n;
}
const fx = (dkk: number) => Math.max(2 * rate, dkk * 0.00002);
export function simulate(
  days: Days,
  choices: (number | null)[],
  hold: number,
  conditions: string[],
  name: string,
) {
  const start = 10000,
    fee = funding("fixed", start).fxFeesDKK;
  let cash = start,
    converted = false,
    peak = start,
    dd = 0,
    last = start,
    skips = 0;
  let position: {
    i: number;
    n: number;
    price: number;
    entry: number;
    at: number;
    gap: number;
  } | null = null;
  const daily: {
      date: string;
      symbol: string | null;
      gap: number;
      value: number;
      pnl: number;
      ret: number;
      condition: string;
    }[] = [],
    trades = [];
  const equity = (price: number) =>
    cash + (position ? settlement("fixed", price, position.n, false) : 0);
  function mark(price: number) {
    const total = equity(price),
      net = total - (converted ? fx(total) : 0);
    assert(cash >= 0 && net > 0);
    peak = Math.max(peak, net);
    dd = Math.max(dd, 1 - net / peak);
    return net;
  }
  for (let d = 0; d < days.length; d++) {
    const day = days[d],
      choice = choices[d];
    let gap = 0;
    if (position) {
      const i = position.i,
        price = day.series[i].bars[0].open;
      gap =
        (price - days[d - 1].series[i].bars.at(-1)!.close) * position.n * rate;
      position.gap += gap;
      mark(price);
    } else if (choice !== null && d + hold <= days.length) {
      const price = day.series[choice].bars[0].open;
      const n = quantity(cash - (converted ? 0 : fee), price);
      if (n) {
        if (!converted) {
          cash -= fee;
          converted = true;
        }
        const entry = settlement("fixed", price, n, true);
        cash -= entry;
        position = { i: choice, n, price, entry, at: d, gap: 0 };
        mark(price);
      } else skips++;
    }
    const symbol = position ? day.series[position.i].symbol : null;
    if (position) {
      const { i, n, entry, price, at } = position;
      const bars = day.series[i].bars;
      for (const bar of bars) mark(bar.close);
      if (d - at + 1 === hold) {
        const close = bars.at(-1)!.close;
        const proceeds = settlement("fixed", close, n, false);
        cash += proceeds;
        const gross = (close - price) * n * rate;
        trades.push({
          symbol,
          from: days[at].date,
          to: day.date,
          hold,
          n,
          price,
          close,
          gross,
          cost: gross - (proceeds - entry),
          gap: position.gap,
          net: proceeds - entry,
        });
        position = null;
      }
    }
    if (converted && d === days.length - 1) {
      assert(!position);
      cash -= fx(cash);
      converted = false;
    }
    const value = mark(
      position ? day.series[position.i].bars.at(-1)!.close : 0,
    );
    daily.push({
      date: day.date,
      symbol,
      gap,
      value,
      pnl: value - last,
      ret: value / last - 1,
      condition: conditions[d],
    });
    last = value;
  }
  assert(!position);
  const fees = trades.length ? fee + fx(cash / (1 - 0.00002)) : 0;
  // Reconcile the actual FX debit even for a wallet above the minimum fee tier.
  const actualFX = start + trades.reduce((s, t) => s + t.net, 0) - cash;
  assert(Math.abs(fees - actualFX) < 1e-6);
  for (const t of trades) {
    t.net -= actualFX / trades.length;
    t.cost += actualFX / trades.length;
  }
  const sum = (x: number[]) => x.reduce((s, v) => s + v, 0);
  const gains = sum(trades.map((t) => Math.max(0, t.net))),
    loss = sum(trades.map((t) => Math.max(0, -t.net)));
  assert(Math.abs(cash - start - (gains - loss)) < 1e-6);
  const r = daily.map((x) => x.ret),
    m = mean(r),
    sd = Math.sqrt(sum(r.map((x) => (x - m) ** 2)) / (r.length - 1));
  const folds = Array.from(
    { length: 6 },
    (_, j) =>
      daily[j * 20 + 19].value / (j ? daily[j * 20 - 1].value : start) - 1,
  );
  const stats = {
    name,
    count: trades.length,
    net: cash - start,
    ret: cash / start - 1,
    drawdown: dd,
    pf: loss ? gains / loss : null,
    sharpe: sd ? (Math.sqrt(252) * m) / sd : null,
    frequency: trades.length / 6,
    cost: sum(trades.map((t) => t.cost)),
    fx: actualFX,
    holding: trades.length ? mean(trades.map((t) => t.hold)) : null,
    gap: sum(daily.map((x) => x.gap)),
    nights: trades.length * (hold - 1),
    positive: folds.filter((r) => r > 0).length,
    skips,
  };
  return { stats, folds, daily, trades };
}
function main() {
  assert.equal(
    createHash("sha256")
      .update(readFileSync("docs/systematic-freeze.md"))
      .digest("hex"),
    frozen,
  );
  const days = archive(),
    test = days.slice(60);
  const series = symbols.map((symbol, i) =>
    days.map((d) => {
      assert(d.series[i].symbol === symbol);
      const bars = d.series[i].bars;
      return {
        close: bars.at(-1)!.close,
        high: Math.max(...bars.map((x) => x.high)),
      };
    }),
  );
  const spy = test.map(
    (_, j) => series[0][j + 59].close / series[0][j + 39].close - 1,
  );
  const conditions = spy.map((r) =>
    r < -0.02 ? "down" : r > 0.02 ? "up" : "sideways",
  );
  const runs = [
    simulate(
      test,
      test.map(() => null),
      1,
      conditions,
      "Cash",
    ),
  ];
  symbols.forEach((s, i) =>
    runs.push(
      simulate(
        test,
        test.map(() => i),
        120,
        conditions,
        s,
      ),
    ),
  );
  for (const rule of rules) {
    const choices = test.map((_, j) => {
      const scores = series.map(
        (b) => rank(rule, b.slice(0, j + 60), spy[j]) ?? -Infinity,
      );
      const best = Math.max(...scores);
      return best === -Infinity ? null : scores.indexOf(best);
    });
    for (const hold of [1, 5])
      runs.push(
        simulate(test, choices, hold, conditions, rule + " " + hold + "D"),
      );
  }
  const coverage = [15, 60, 240, 390].map((width) => ({
    width,
    complete: days.reduce((s, d) => s + Math.floor(d.n / width), 0),
    partial: days.filter((d) => d.n % width).length,
  }));
  writeFileSync(
    root + "ledger.json",
    JSON.stringify({ frozen, coverage, runs }),
  );
}
if (require.main === module) main();
