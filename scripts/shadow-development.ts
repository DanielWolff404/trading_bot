import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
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
  type Book,
} from "../src/lib/shadow/engine";
import type { Candle, HistoricalSession } from "../src/lib/ibkr/market-types";

const dir = ".local/shadow-development/";
if (existsSync(dir + "audit.json"))
  throw Error(
    "Frozen baseline exists. Run scripts/shadow-repair.ts for corrected results.",
  );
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
const b = portfolio(),
  daily = [],
  trades = [],
  issues: unknown[] = [],
  reasons: Record<string, number> = {};
const credit = (price: number, q: number) =>
  7 * ((Math.floor(price * 0.99975 * 100) / 100) * q - 1);
const debit = (price: number, q: number) =>
  7 * ((Math.ceil(price * 1.00025 * 100) / 100) * q + 1);
const near = (x: number, y: number) =>
  assert(Math.abs(x - y) < 1e-6, x + " vs " + y);
type Position = Book["positions"][number];
const open = new Map<string, Position>();
let priorCash = 10000,
  peak = 10000,
  peakTime = "",
  dd = 0,
  ddDKK = 0,
  draw = {},
  previous = 10000;
const marks: string[] = ["time,equity,cash,positions,exposure,locked"];
for (const session of sessions) {
  const date = session.refDate;
  const series = stocks.map((stock) => {
    const packet = load(stock.symbol + "-" + date);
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
  const d = {
    date,
    start: previous,
    engineStart: b.equity,
    minutes: n,
    entries: 0,
    exits: 0,
    low: previous,
    preLow: b.equity,
    locked: false,
    lockTime: "",
    afterLock: 0,
    belowFloor: false,
    overnight: 0,
    end: 0,
  };
  for (let i = 0; i < n; i++) {
    const time = Date.parse(series[0].bars[i].time),
      stamp = new Date(time).toISOString();
    const frame: Frame = {};
    for (const { symbol, bars } of series) {
      assert.equal(bars[i].time, stamp);
      frame[symbol] = {
        bars: bars.slice(Math.max(0, i - 21), i),
        price: bars[i].open,
      };
    }
    const rows = step(b, time, frame, "Historical replay");
    assert.equal(rows.length, 6);
    const check = (condition: boolean, reason: string) => {
      if (!condition) issues.push({ stamp, reason });
    };
    const equity = () =>
      cash +
      [...open.values()].reduce((a, p) => a + credit(p.mark, p.quantity), 0);
    let cash = priorCash;
    for (const p of open.values()) if (i >= 21) p.mark = frame[p.symbol]!.price;
    d.preLow = Math.min(d.preLow, equity());
    let lock = d.locked || equity() <= d.engineStart * 0.99;
    for (const r of rows) {
      reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
      if (r.action === "HOLD") {
        if (r.reason === "Daily loss threshold reached") d.afterLock++;
        continue;
      }
      const price = r.price!,
        q = r.quantity!;
      if (r.action === "BUY") {
        const p = b.positions.find((x) => x.symbol === r.symbol)!;
        const cost = debit(price, q),
          risk = cost - credit(p.stop, q);
        near(cost, p.cost);
        near(risk, p.risk);
        check(!lock, "entry during lock");
        check(risk <= equity() * 0.005 + 1e-7, "oversize");
        check(
          !open.has(r.symbol) &&
            Number.isSafeInteger(q) &&
            q > 0 &&
            p.stop < price &&
            p.target > price,
          "invalid long",
        );
        check(open.size < 3 && cost <= cash + 1e-7, "cash or count");
        const reserved = [...open.values()].reduce(
          (a, x) =>
            a +
            Math.max(
              0,
              credit(x.mark, x.quantity) - credit(x.stop, x.quantity),
            ),
          0,
        );
        check(
          equity() - reserved - risk >= d.engineStart * 0.99 - 1e-7,
          "aggregate risk",
        );
        const unit = debit(price, 1) - 7,
          loss = unit - credit(p.stop, 1) - 7;
        const max = Math.min(
          Math.floor((cash - 7) / unit),
          Math.floor((equity() * 0.005 - 14) / loss),
          Math.floor((equity() - d.engineStart * 0.99 - reserved - 14) / loss),
        );
        check(q === max, "quantity mismatch");
        cash -= cost;
        open.set(r.symbol, { ...p });
        d.entries++;
      } else {
        const p = open.get(r.symbol)!;
        assert.equal(p.quantity, q);
        const gross = (price - p.entry) * q * 7,
          net = credit(price, q) - p.cost;
        near(net, r.net!);
        const bars = series.find((s) => s.symbol === r.symbol)!.bars;
        const path = bars
          .slice(0, i)
          .filter((v) => Date.parse(v.time) >= p.opened);
        const hit = path.find((v) => v.low <= p.stop || v.high >= p.target);
        const before = hit ? path.slice(0, path.indexOf(hit)) : path;
        const distance = p.entry - p.stop;
        trades.push({
          symbol: r.symbol,
          entry: new Date(p.opened).toISOString(),
          exit: stamp,
          quantity: q,
          price: p.entry,
          stop: p.stop,
          target: p.target,
          fill: price,
          reason: r.reason,
          risk: p.risk,
          gross,
          net,
          cost: gross - net,
          commission: 14,
          turnover: (price + p.entry) * q * 7,
          minutes: (time - p.opened) / 60000,
          stopBps: (distance / p.entry) * 10000,
          both: !!hit && hit.low <= p.stop && hit.high >= p.target,
          prior1R: before.some((v) => v.high >= p.entry + distance),
          overrun: net < -p.risk - 1e-7,
        });
        cash += credit(price, q);
        open.delete(r.symbol);
        d.exits++;
      }
      lock ||= equity() <= d.engineStart * 0.99;
    }
    near(cash, b.cash);
    near(equity(), b.equity);
    priorCash = cash;
    assert.equal(open.size, b.positions.length);
    check(lock === b.locked, "lock mismatch");
    if (lock && !d.locked) d.lockTime = stamp;
    d.locked = lock;
    // Independent liquidation marks include warmup bars and the final close.
    function sample(label: string, close: boolean) {
      let value = cash,
        exposure = 0;
      for (const p of open.values()) {
        const price = close
          ? series.find((x) => x.symbol === p.symbol)!.bars[i].close
          : frame[p.symbol]!.price;
        value += credit(price, p.quantity);
        exposure += price * p.quantity * 7;
      }
      if (value > peak) {
        peak = value;
        peakTime = label;
      }
      if (1 - value / peak > dd) {
        dd = 1 - value / peak;
        draw = { peakTime, peak, troughTime: label, trough: value };
      }
      ddDKK = Math.max(ddDKK, peak - value);
      d.low = Math.min(d.low, value);
      d.belowFloor ||= value <= d.start * 0.99;
      previous = value;
      if (!close)
        marks.push(
          [label, value, cash, open.size, exposure, Number(lock)].join(","),
        );
    }
    sample(stamp, false);
    if (i === n - 1) sample(new Date(time + 60000).toISOString(), true);
  }
  d.overnight = open.size;
  d.end = previous;
  daily.push(d);
}
assert.equal(open.size, 0);
near(
  trades.reduce((sum, t) => sum + t.net, 10000),
  previous,
);
const result = {
  archive: hash.digest("hex"),
  dd,
  ddDKK,
  draw,
  issues,
  reasons,
  daily,
  trades,
  positions: b.positions,
  cash: b.cash,
  equity: previous,
};
writeFileSync(dir + "audit.json", JSON.stringify(result, null, 2));
writeFileSync(dir + "marks.csv", marks.join("\n") + "\n");
console.log({
  trades: trades.length,
  dd,
  draw,
  issues: issues.length,
  positions: b.positions.length,
  equity: previous,
});
