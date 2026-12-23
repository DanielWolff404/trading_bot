import { archive } from "./economic-data";
import {
  objective,
  scenarios,
  key,
  type Signal,
  type Scenario,
} from "../src/lib/research/economics";
import {
  historicalStep,
  portfolio,
  settleBars,
  type Frame,
  type ClosedBars,
  type Decision,
  type SymbolName,
  type HistoricalSignals,
} from "../src/lib/shadow/engine";
import { settlement } from "../src/lib/shadow/costs";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const root = ".local/economics/";
const screened = JSON.parse(readFileSync(root + "screen.json", "utf8"));
assert.equal(screened.length, scenarios.length * 4);
const raw = JSON.parse(
  readFileSync(root + "signals.json", "utf8"),
) as (Signal & { symbol: SymbolName; time: string })[];
const signals = new Map(raw.map((x) => [x.symbol + x.time, x]));
assert.equal(signals.size, 11511);
const history = archive();
mkdirSync(root + "replays", { recursive: true });
const iso = (x: number) => new Date(x).toISOString();
type Trade = {
  symbol: string;
  entry: string;
  exit: string;
  price: number;
  target: number;
  stop: number;
  fill: number;
  quantity: number;
  net: number;
  cost: number;
  planned: number;
  realized: number;
  reason: string;
  gap: boolean;
  over: boolean;
};
function create(a: Scenario) {
  return {
    a,
    b: portfolio(a.model, a.capital, a.scale),
    previous: a.capital,
    trades: [] as Trade[],
    days: [] as object[],
    open: new Map<
      SymbolName,
      { entry: Decision; target: number; stop: number; planned: number }
    >(),
  };
}
const arms = scenarios
  .filter(
    (a) => process.argv.length === 2 || process.argv.slice(2).includes(key(a)),
  )
  .map(create);
assert(arms.length > 0);
for (const [id, { date, series, n }] of history.entries()) {
  const states = arms.map((arm) => ({
    arm,
    peak: arm.previous,
    low: arm.previous,
    dd: 0,
    locked: false,
    entries: 0,
    reasons: {} as Record<string, number>,
  }));
  function reject(s: (typeof states)[number], reason: string) {
    s.reasons[reason] = (s.reasons[reason] ?? 0) + 1;
  }
  let count = 0;
  for (let i = 0; i < n; i++) {
    const stamp = series[0].bars[i].time,
      time = Date.parse(stamp);
    const frame: Frame = {},
      bars: ClosedBars = {},
      fixed: HistoricalSignals = {},
      liq: HistoricalSignals = {};
    const candidates: SymbolName[] = [];
    for (const { symbol, bars: data } of series) {
      const bar = data[i];
      frame[symbol] = {
        bars: data.slice(Math.max(0, i - 21), i),
        price: bar.open,
      };
      bars[symbol] = bar;
      const c = signals.get(symbol + stamp);
      if (!c) continue;
      assert.equal(c.price, bar.open);
      candidates.push(symbol);
      count++;
      const base = { level: c.level, stop: c.stop, minimum: 0 };
      fixed[symbol] = { ...base, target: objective(c, "2R") };
      if (c.liquidity) liq[symbol] = { ...base, target: c.liquidity.price };
    }
    for (const s of states) {
      const { a, b, open, trades } = s.arm;
      if (i > 0 && !open.size && !candidates.length) continue;
      const pending = a.kind === "2R" ? fixed : liq;
      const settle = (p: number, q: number, buy = false) =>
        settlement(a.model, p, q, buy, a.scale);
      function audit(rows: Decision[]) {
        for (const row of rows) {
          if (row.action === "HOLD") continue;
          if (row.action === "BUY") {
            assert(!s.locked && !open.has(row.symbol));
            const { target, stop } = pending[row.symbol]!;
            assert(target && target > row.price!);
            const planned =
              (settle(target, row.quantity!) -
                settle(row.price!, row.quantity!, true)) /
              row.risk!;
            assert(planned > 0);
            open.set(row.symbol, { entry: row, target, stop, planned });
            s.entries++;
          } else {
            const { entry, stop, target, planned } = open.get(row.symbol)!;
            const q = row.quantity!,
              net = row.net!,
              over = net < -entry.risk! - 1e-7;
            assert(!over || row.gap);
            trades.push({
              symbol: row.symbol,
              entry: iso(entry.time),
              exit: iso(row.time),
              price: entry.price!,
              target,
              stop,
              fill: row.price!,
              quantity: q,
              net,
              cost: (row.price! - entry.price!) * q * 7 - net,
              planned,
              realized: net / entry.risk!,
              reason: row.reason,
              gap: !!row.gap,
              over,
            });
            open.delete(row.symbol);
          }
        }
        assert.equal(open.size, b.positions.length);
        assert(
          open.size <= 3 &&
            b.cash >= -1e-7 &&
            Math.abs(b.start - s.arm.previous) < 1e-6,
        );
        if (b.equity <= b.start * 0.99 || s.locked) assert(b.locked);
        s.locked = b.locked;
        if (rows.some((x) => x.action === "BUY"))
          assert(
            b.cash +
              b.positions.reduce((v, p) => v + settle(p.stop, p.quantity), 0) >=
              b.start * 0.99 - 1e-6,
          );
        s.peak = Math.max(s.peak, b.equity);
        s.low = Math.min(s.low, b.equity);
        s.dd = Math.max(s.dd, 1 - b.equity / s.peak);
      }
      const rows = historicalStep(b, time, frame, pending);
      for (const symbol of candidates) {
        const row = rows.find((x) => x.symbol === symbol)!;
        if (row.action !== "BUY")
          reject(
            s,
            !pending[symbol]
              ? "Missing draw"
              : open.has(symbol)
                ? "Already long"
                : row.reason,
          );
      }
      audit(rows);
      audit(settleBars(b, bars, time + 60000));
    }
  }
  for (const s of states) {
    const { b, days } = s.arm;
    assert.equal(
      s.entries + Object.values(s.reasons).reduce((a, c) => a + c, 0),
      count,
    );
    days.push({
      date,
      start: s.arm.previous,
      end: b.equity,
      peak: s.peak,
      low: s.low,
      dd: s.dd,
      locked: b.locked,
      below: b.equity < b.start * 0.99 - 1e-7,
      entries: s.entries,
      reasons: s.reasons,
    });
    s.arm.previous = b.equity;
  }
  if ((id + 1) % 30 === 0) console.log(id + 1, date);
}
for (const { a, b, trades, days, open } of arms) {
  const unrealized = b.positions.reduce(
    (s, p) =>
      s + settlement(a.model, p.mark, p.quantity, false, a.scale) - p.cost,
    0,
  );
  assert(
    Math.abs(
      a.capital -
        b.wallet.fxFeesDKK +
        trades.reduce((s, t) => s + t.net, 0) +
        unrealized -
        b.equity,
    ) < 1e-5,
  );
  if (a.capital === 10000 && a.scale === 1 && a.kind === "2R") {
    const old = JSON.parse(
      readFileSync(".local/shadow-repair/" + a.model + ".json", "utf8"),
    );
    assert.equal(trades.length, old.trades.length);
    trades.forEach((t, i) => {
      for (const k of [
        "symbol",
        "entry",
        "exit",
        "price",
        "fill",
        "quantity",
        "net",
        "reason",
      ] as const)
        assert.equal(t[k], old.trades[i][k]);
    });
  }
  writeFileSync(
    root + "replays/" + key(a) + ".json",
    JSON.stringify({
      a,
      days,
      trades,
      fx: b.wallet.fxFeesDKK,
      open: open.size,
      positions: b.positions,
      unrealized,
    }),
  );
}
console.log(
  "Reconciled",
  arms.length,
  "portfolios",
  arms.reduce((a, x) => a + x.trades.length, 0),
  "trades",
  arms.reduce((a, x) => a + x.open.size, 0),
  "open",
);
