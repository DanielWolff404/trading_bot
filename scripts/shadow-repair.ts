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
  step,
  type Frame,
  settleBars,
  type ClosedBars,
  type Decision,
} from "../src/lib/shadow/engine";
import type { Candle, HistoricalSession } from "../src/lib/ibkr/market-types";

const dir = ".local/shadow-repair/";
mkdirSync(dir, { recursive: true });

function load(key: string) {
  const data = readFileSync(".local/ghost-v2/" + key + ".json", "utf8");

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
const baseline = JSON.parse(
  readFileSync(".local/shadow-development/audit.json", "utf8"),
);
const flatten = process.argv.includes("--flat");
function scenario(model: "original" | "usd" | "fixed" | "tiered") {
  const b = portfolio(model),
    daily = [],
    trades: Array<{
      net: number;
      cost: number;
      excess: boolean;
      gap: boolean;
      overnight: boolean;
      [key: string]: unknown;
    }> = [];
  const open = new Map<string, Decision>();
  let peak = 10000,
    dd = 0,
    ddDKK = 0,
    previous = 10000,
    allDD = 0,
    allPeak = 10000,
    minutes = 0;
  function sample(comparable: boolean) {
    allPeak = Math.max(allPeak, b.equity);
    allDD = Math.max(allDD, 1 - b.equity / allPeak);
    if (comparable) {
      peak = Math.max(peak, b.equity);
      dd = Math.max(dd, 1 - b.equity / peak);
      ddDKK = Math.max(ddDKK, peak - b.equity);
    }
    assert(b.positions.length <= 3 && b.cash >= -1e-7);
    const value =
      b.cash +
      b.positions.reduce(
        (s, p) => s + settlement(model, p.mark, p.quantity, false),
        0,
      );
    assert(Math.abs(value - b.equity) < 1e-6);
  }

  const runHash = createHash("sha256");
  for (const stock of stocks)
    runHash.update(
      readFileSync(".local/ghost-v2/" + stock.symbol + "-schedule.json"),
    );
  for (const session of sessions) {
    const date = session.refDate;
    const series = stocks.map((stock) => {
      const raw = readFileSync(
        ".local/ghost-v2/" + stock.symbol + "-" + date + ".json",
        "utf8",
      );
      runHash.update(raw);
      const packet = JSON.parse(raw);
      assert.deepEqual(packet.request, {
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
      const bars: Candle[] = packet.data;
      validateMinutes(session, bars, Date.UTC(2026, 11, 19));
      return { symbol: stock.symbol, bars };
    });
    const n = series[0].bars.length;
    const start = previous;
    let locked = false,
      low = start,
      lockTime = 0,
      gapLoss = 0;
    function audit(rows: Decision[]) {
      for (const row of rows) {
        if (row.action === "HOLD") continue;
        if (row.action === "BUY") {
          assert(!locked && !open.has(row.symbol));
          open.set(row.symbol, row);
        } else {
          const entry = open.get(row.symbol)!;
          const gross = (row.price! - entry.price!) * row.quantity! * 7,
            net = row.net!;
          const excess = net < -entry.risk! - 1e-7;
          if (row.gap && net < 0) gapLoss += Math.max(0, -net - entry.risk!);
          trades.push({
            symbol: row.symbol,
            entry: new Date(entry.time).toISOString(),
            exit: new Date(row.time).toISOString(),
            quantity: row.quantity,
            price: entry.price,
            fill: row.price,
            gross,
            net,
            cost: gross - net,
            reason: row.reason,
            risk: entry.risk,
            excess,
            gap: !!row.gap,
            ambiguous: !!row.ambiguous,
            overnight:
              Math.floor(entry.time / 86400000) !==
              Math.floor((row.time - 1) / 86400000),
          });
          open.delete(row.symbol);
        }
      }
      assert.equal(open.size, b.positions.length);
    }
    for (let i = 0; i < n; i++) {
      const time = Date.parse(series[0].bars[i].time);
      const frame: Frame = {},
        bars: ClosedBars = {};
      for (const { symbol, bars: data } of series) {
        assert.equal(Date.parse(data[i].time), time);
        frame[symbol] = {
          bars: data.slice(Math.max(0, i - 21), i),
          price: data[i].open,
        };
        bars[symbol] = data[i];
      }
      const decisions = step(
        b,
        time,
        frame,
        "Historical replay",
        undefined,
        true,
      );
      audit(decisions);
      sample(true);
      minutes++;
      assert(Math.abs(b.start - start) < 1e-6);
      if (decisions.some((d) => d.action === "BUY")) {
        const atStops =
          b.cash +
          b.positions.reduce(
            (v, p) => v + settlement(model, p.stop, p.quantity, false),
            0,
          );
        assert(atStops >= start * 0.99 - 1e-6);
      }
      for (const close of [false, true]) {
        if (close) {
          audit(settleBars(b, bars, time + 60000, flatten && i === n - 1));
          sample(i === n - 1);
        }
        low = Math.min(low, b.equity);
        if (locked || b.equity <= start * 0.99) assert(b.locked);
        if (!locked && b.locked) lockTime = time + (close ? 60000 : 0);
        locked = b.locked;
      }
    }
    if (flatten) assert.equal(open.size, 0);
    previous = b.equity;
    daily.push({
      date,
      start,
      end: previous,
      low,
      locked,
      lockTime,
      gapLoss,
      overnight: open.size,
      below: previous < start * 0.99 - 1e-7,
    });
  }
  const archive = runHash.digest("hex");
  assert.equal(archive, baseline.archive);
  const sum = (values: number[]) => values.reduce((x, y) => x + y, 0);
  const wins = trades.filter((x) => x.net > 1e-7),
    losses = trades.filter((x) => x.net < -1e-7);
  const net = b.equity - 10000;
  const costs = sum(trades.map((t) => t.cost)) + b.wallet.fxFeesDKK;
  const unrealized = sum(
    b.positions.map(
      (p) => settlement(model, p.mark, p.quantity, false) - p.cost,
    ),
  );
  assert(
    Math.abs(
      net - sum(trades.map((t) => t.net)) + b.wallet.fxFeesDKK - unrealized,
    ) < 1e-6,
  );
  const summary = {
    model,
    flatten,
    minutes,
    trades: trades.length,
    net,
    costs,
    dd,
    ddDKK,
    allDD,
    winRate: wins.length / trades.length,
    profitFactor: -sum(wins.map((t) => t.net)) / sum(losses.map((t) => t.net)),
    violations: trades.filter((t) => t.excess).length,
    nonGap: trades.filter((t) => t.excess && !t.gap).length,
    overnight: trades.filter((t) => t.overnight).length,
    locks: daily.filter((d) => d.locked).length,
    below: daily.filter((d) => d.below).length,
    wallet: b.wallet,
    open: b.positions.length,
  };
  writeFileSync(
    dir + model + (flatten ? "-flat" : "") + ".json",
    JSON.stringify(
      { archive, summary, daily, trades, positions: b.positions },
      null,
      2,
    ),
  );
  console.log(summary);
}
for (const model of ["original", "usd", "fixed", "tiered"] as const)
  if (
    (!flatten || model === "original") &&
    (!process.env.SHADOW_SCENARIO || process.env.SHADOW_SCENARIO === model)
  )
    scenario(model);
