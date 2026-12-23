import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  symbols,
  universe,
  validateMinutes,
} from "../src/lib/research/v2-data";
import {
  portfolio,
  historicalStep,
  type SymbolName,
  type HistoricalSignals,
  type Frame,
  settleBars,
  type ClosedBars,
  type Decision,
} from "../src/lib/shadow/engine";
import type { Candle, HistoricalSession } from "../src/lib/ibkr/market-types";

const dir = ".local/v3-experiments/";
mkdirSync(dir, { recursive: true });

const hash = createHash("sha256");
function load(key: string) {
  const data = readFileSync(".local/ghost-v2/" + key + ".json", "utf8");

  hash.update(data);
  return JSON.parse(data);
}
const stocks = symbols.map((symbol) => ({
  symbol,
  conId: universe[symbol],
  currency: "USD",
  exchange: symbol === "SPY" ? "ARCA" : "NASDAQ",
}));
let sessions: HistoricalSession[] = [];
for (const stock of stocks) {
  const packet = load(stock.symbol + "-schedule");
  assert.deepEqual(packet.request, {
    kind: "strategySchedule",
    stock,
    timeframe: "1d",
  });
  assert(["US/Eastern", "America/New_York"].includes(packet.data.timeZone));
  const days: HistoricalSession[] = packet.data.sessions.filter(
    (s: HistoricalSession) =>
      s.refDate >= "20260406" && s.refDate <= "20261218",
  );
  assert(
    days.length === 180 &&
      days.every(
        (s, i) =>
          /^2026\d{4}$/.test(s.refDate) &&
          (!i || s.refDate > days[i - 1].refDate),
      ),
  );
  if (sessions.length) assert.deepEqual(days, sessions);
  sessions = days;
}
import { settlement } from "../src/lib/shadow/costs";
import { aggregate } from "../src/lib/research/v2-data";
import {
  pivots,
  trend,
  structure,
  continuation,
  zones,
} from "../src/lib/research/intelligence/observe";
const names = [
  "baseline",
  "wait1",
  "wait2",
  "BOS",
  "IFVG",
  "previous15",
  "R1",
  "R1.5",
  "R2",
  "flat",
  "macro",
  "sweepBOS",
] as const;
type Name = (typeof names)[number];
type Candidate = {
  i: number;
  level: number;
  stop: number;
  bos: boolean;
  inverse: boolean;
  combined: boolean;
  previous: string;
};
type Fill = {
  symbol: string;
  entry: string;
  exit: string;
  price: number;
  fill: number;
  quantity: number;
  cost: number;
  net: number;
  planned: number;
  realized: number;
  failed: boolean | null;
  excess: boolean;
  gap: boolean;
  reason: string;
};
function arm(name: Name) {
  return {
    name,
    b: portfolio(),
    open: new Map<
      SymbolName,
      { entry: Decision; c: Candidate; planned: number }
    >(),
    trades: [] as Fill[],
    days: [] as object[],
  };
}
const arms = names.map(arm);
const previous = new Map<string, string>();
const stamp = (time: number) => new Date(time).toISOString();
const ref = (key: string) =>
  JSON.parse(readFileSync(".local/shadow-repair/" + key + ".json", "utf8"));
const baseline = ref("original");
const failures = new Map<string, boolean | null>();
const labels: { trade: Fill; key: string }[] = [];
let total = 0;
for (const session of sessions) {
  const date = session.refDate;
  const series = stocks.map((stock) => {
    const data = load(stock.symbol + "-" + date);
    assert.deepEqual(data.request, {
      kind: "strategyHistory",
      stock,
      timeframe: "1m",
      end:
        date.slice(0, 4) +
        "-" +
        date.slice(4, 6) +
        "-" +
        date.slice(6) +
        "T23:00:00.000Z",
    });
    const bars: Candle[] = data.data;
    validateMinutes(session, bars, Date.UTC(2026, 11, 19));
    return {
      symbol: stock.symbol,
      bars,
      signals: new Map<number, Candidate>(),
    };
  });
  const n = series[0].bars.length;
  const states = arms.map((a) => ({
    ...a,
    start: a.b.equity,
    peak: a.b.equity,
    low: a.b.equity,
    dd: 0,
    locked: false,
    counts: {} as Record<string, number>,
    entered: 0,
  }));
  const reject = (row: (typeof states)[number], reason: string) => {
    row.counts[reason] = (row.counts[reason] ?? 0) + 1;
  };
  let opportunities = 0;
  for (let i = 0; i < n; i++) {
    const time = Date.parse(series[0].bars[i].time);
    const frame: Frame = {},
      bars: ClosedBars = {};
    for (const { symbol, bars: data, signals } of series) {
      assert.equal(Date.parse(data[i].time), time);
      frame[symbol] = {
        bars: data.slice(Math.max(0, i - 21), i),
        price: data[i].open,
      };
      bars[symbol] = data[i];
      if (i < 21) continue;
      const signal = data[i - 1];
      if (signal.low <= data[i - 3].high) continue;
      const level = Math.max(...data.slice(i - 21, i - 1).map((b) => b.high));
      if (signal.close <= level) continue;
      const prefix = data.slice(0, i),
        points = pivots(prefix),
        gaps = zones(prefix);
      const bos = !!continuation(prefix, points, gaps, "up", "bos")?.confirmed;
      const inverse = !!continuation(prefix, points, gaps, "up", "inverse")
        ?.confirmed;
      const breakNow = structure(prefix, points, i - 1).some(
        (e) => e.type === "BOS" && e.side === "up",
      );
      let combined = false;
      if (breakNow)
        for (let j = i - 2; j >= i - 21; j--) {
          if (
            structure(prefix, points, j).some(
              (e) => e.type === "sweep" && e.side === "up",
            )
          ) {
            combined = true;
            break;
          }
        }
      signals.set(i, {
        i,
        level,
        stop: signal.low,
        bos,
        inverse,
        combined,
        previous: previous.get(symbol) ?? "unknown",
      });
      opportunities++;
    }
    for (const state of states) {
      const { name, b, open, trades } = state;
      const delay = name === "wait1" ? 1 : name === "wait2" ? 2 : 0;
      const pending: HistoricalSignals = {};
      const triggers = new Map<SymbolName, Candidate>();
      for (const { symbol, bars: data, signals } of series) {
        const c = signals.get(i - delay);
        if (!c) continue;
        let reason = "";
        if (delay && data.slice(c.i, i).some((x) => x.close <= c.level))
          reason = "Confirmation failed";
        if (name === "BOS" && !c.bos) reason = "No BOS continuation";
        if (name === "IFVG" && !c.inverse) reason = "No IFVG continuation";
        if (name === "previous15" && c.previous !== "up")
          reason = "Prior trend " + c.previous;
        if (name === "macro" && (i < 20 || i >= 40))
          reason = "Outside lesson window";
        if (name === "sweepBOS" && !c.combined)
          reason = "No sweep then swing BOS";
        if (reason) {
          reject(state, reason);
          continue;
        }
        triggers.set(symbol, c);
        pending[symbol] = {
          level: c.level,
          stop: c.stop,
          minimum: name.startsWith("R") ? Number(name.slice(1)) : 0,
        };
      }
      // No cash, position or risk state can change on an idle flat minute.
      if (i > 0 && !open.size && !triggers.size) continue;
      function audit(rows: Decision[]) {
        for (const row of rows) {
          if (row.action === "HOLD") continue;
          if (row.action === "BUY") {
            assert(!state.locked && !open.has(row.symbol));
            const c = triggers.get(row.symbol)!;
            const target = row.price! + 2 * (row.price! - c.stop);
            const planned =
              (settlement("original", target, row.quantity!, false) -
                settlement("original", row.price!, row.quantity!, true)) /
              row.risk!;
            assert(planned + 1e-10 >= pending[row.symbol]!.minimum);
            open.set(row.symbol, { entry: row, c, planned });
            state.entered++;
          } else {
            const { entry, c, planned } = open.get(row.symbol)!;
            const net = row.net!,
              excess = net < -entry.risk! - 1e-7;
            assert(!excess || row.gap);
            const key = row.symbol + ":" + String(entry.time - delay * 60000);
            trades.push({
              symbol: row.symbol,
              entry: stamp(entry.time),
              exit: stamp(row.time),
              price: entry.price!,
              fill: row.price!,
              quantity: row.quantity!,
              net,
              cost: (row.price! - entry.price!) * row.quantity! * 7 - net,
              planned,
              realized: net / entry.risk!,
              failed: null,
              excess,
              gap: !!row.gap,
              reason: row.reason,
            });
            labels.push({ trade: trades.at(-1)!, key });
            assert(c.level < entry.price!);
            open.delete(row.symbol);
          }
        }
        assert.equal(open.size, b.positions.length);
        assert(
          b.cash >= -1e-7 &&
            open.size <= 3 &&
            Math.abs(b.start - state.start) < 1e-6,
        );
        if (state.locked || b.equity <= b.start * 0.99) assert(b.locked);
        state.locked = b.locked;
        if (rows.some((r) => r.action === "BUY"))
          assert(
            b.cash +
              b.positions.reduce(
                (s, p) => s + settlement("original", p.stop, p.quantity, false),
                0,
              ) >=
              b.start * 0.99 - 1e-6,
          );
      }
      const rows = historicalStep(b, time, frame, pending);
      for (const symbol of triggers.keys()) {
        const row = rows.find((x) => x.symbol === symbol)!;
        if (row.action !== "BUY")
          reject(state, open.has(symbol) ? "Already long" : row.reason);
      }
      audit(rows);
      function sample() {
        state.peak = Math.max(state.peak, b.equity);
        state.low = Math.min(state.low, b.equity);
        state.dd = Math.max(state.dd, 1 - b.equity / state.peak);
      }
      sample();
      audit(settleBars(b, bars, time + 60000, name === "flat" && i === n - 1));
      if (i === n - 1) sample();
    }
  }
  for (const { symbol, bars, signals } of series) {
    previous.set(symbol, trend(pivots(aggregate(bars, 15), 15)));
    for (const c of signals.values()) {
      const after = bars.slice(c.i, c.i + 5);
      failures.set(
        symbol + ":" + Date.parse(bars[c.i].time),
        after.length === 5 ? after.some((x) => x.close <= c.level) : null,
      );
      for (const state of states)
        if (
          c.i + (state.name === "wait1" ? 1 : state.name === "wait2" ? 2 : 0) >=
          n
        )
          reject(state, "Session expired");
    }
  }
  for (const state of states) {
    const { name, b, start, peak, low, dd, locked, counts, entered } = state;
    assert.equal(
      Object.values(counts).reduce((a, c) => a + c, 0) + entered,
      opportunities,
    );
    if (name === "flat") assert(!b.positions.length);
    state.days.push({
      date,
      start,
      end: b.equity,
      peak,
      low,
      dd,
      locked,
      counts,
      opportunities,
      entered,
      overnight: b.positions.length,
    });
  }
  total += opportunities;
}
assert.equal(hash.digest("hex"), baseline.archive);
for (const { trade, key } of labels) {
  assert(failures.has(key));
  trade.failed = failures.get(key)!;
}
for (const { name, b, trades, days, open } of arms) {
  assert(!open.size);
  assert(Math.abs(trades.reduce((s, t) => s + t.net, 10000) - b.equity) < 1e-6);
  if (name === "baseline" || name === "flat") {
    const control = name === "flat" ? ref("original-flat") : baseline;
    assert.equal(control.trades.length, trades.length);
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
        assert.equal(t[k], control.trades[i][k]);
    });
  }
  console.log(name, total, trades.length, b.equity);
  writeFileSync(
    dir + name + ".json",
    JSON.stringify({ name, archive: baseline.archive, days, trades }),
  );
}
