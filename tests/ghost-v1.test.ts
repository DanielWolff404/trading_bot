import {
  bullish,
  pivots,
  sweep,
  confirm,
  settle,
  sizeLong,
  researchOnly,
  reviewDigest,
} from "../src/lib/research/ghost-v1";
import {
  synchronizedDays,
  type Snapshot,
} from "../src/lib/research/ghost-data";
import type { Candle } from "../src/lib/ibkr/market-types";

function bar(high = 101, low = 100, close = 100.5): Candle {
  return { time: "", open: 100.5, high, low, close, volume: 100 };
}
function fixture(): Snapshot {
  const s: Snapshot = {
    stock: { symbol: "SPY", conId: 756733, currency: "USD", exchange: "ARCA" },
    frame: "5m",
    source: "IBKR TRADES RTH",
    schedule: { timeZone: "US/Eastern", sessions: [] },
    data: [],
  };
  for (
    let t = Date.parse("2025-05-01T13:30Z");
    s.schedule.sessions.length < 90;
    t += 86400000
  ) {
    if ([0, 6].includes(new Date(t).getUTCDay())) continue;
    const date = new Date(t).toISOString().slice(0, 10).replace(/-/g, "");
    s.schedule.sessions.push({
      refDate: date,
      startDateTime: date + "-09:30:00",
      endDateTime: date + "-16:00:00",
    });
    const a = Array.from({ length: 78 }, () => bar());
    if (s.schedule.sessions.length === 62) {
      a[15].high = 104;
      a[18].low = 94;
      a[30].high = 110;
      a[36].low = 95;
      a[72].low = 99.9;
      a[75].high = 101.2;
    }
    if (s.schedule.sessions.length === 63) {
      a[0].low = 99.8;
      a[1] = bar(101.4, 100, 101.3);
      a[2] = bar(111, 100, 109);
      a[2].open = 101.3;
    }
    a.forEach((b, i) => (b.time = new Date(t + i * 300000).toISOString()));
    s.data.push(...a);
  }
  return s;
}
test("strict confirmation and untouched liquidity", () => {
  const a = [bar(), bar(), bar(102, 99), bar(), bar()];
  expect(pivots(a.slice(0, 4), "low")).toEqual([]);
  expect(pivots(a, "low")).toEqual([99]);
  expect(pivots([...a, bar(101, 99)], "low", true)).toEqual([]);
  expect(sweep(a, bar(101, 98, 100))).toEqual({
    trigger: 102,
    low: 98,
    age: 0,
  });
  expect(sweep(a, bar(102, 98, 100))).toBeUndefined();
  expect(sweep(a, bar(101, 98, 99))).toBeUndefined();
  expect(bullish(a)).toBe(false);
  expect(bullish([...a, bar(103, 99.5), bar(), bar()])).toBe(true);
});
test("confirmation window and cancellation", () => {
  const s = { trigger: 101, low: 99, age: 5 };
  expect(confirm(s, bar(102, 100, 102))).toBe("confirm");
  expect(confirm(s, bar(102, 100, 101))).toBe("cancel");
  expect(confirm({ ...s, age: 6 }, bar(102, 100, 102))).toBe("cancel");
  expect(confirm({ ...s, age: 0 }, bar(102, 99, 102))).toBe("cancel");
  expect(confirm({ ...s, age: 0 }, bar(102, 100, 101))).toBe("wait");
});
test("DKK costs, daily floor, net ratio, cash and gap priority", () => {
  const p = sizeLong(10000, 10000, 100, 99, 105)!;
  expect(p.q).toBe(4);
  expect(p.loss).toBeLessThanOrEqual(50);
  expect(p.gain).toBeGreaterThanOrEqual(2 * p.loss);
  expect(sizeLong(10000, 10000, 100, 99, 102)).toBeUndefined();
  expect(sizeLong(9910, 10000, 100, 99, 110)).toBeUndefined();
  expect(sizeLong(9900, 10000, 100, 99, 110)).toBeUndefined();
  expect(sizeLong(10000, 10000, 1500, 1499, 1600)).toBeUndefined();
  expect(sizeLong(10000, 10000, 100, 101, 90)).toBeUndefined();
  expect(settle(p, bar(106, 98), false)?.reason).toBe("stop");
  expect(settle(p, { ...bar(106, 94), open: 95 }, false)?.price).toBe(95);
  expect(settle(p, { ...bar(110, 98), open: 106 }, false)?.price).toBe(105);
  expect(settle(p, bar(106, 98), true)?.reason).toBe("session");
});
test("approval bound to inputs, chronological next open and independent holdout", () => {
  const s = fixture();
  const token = reviewDigest(s);
  expect(() => researchOnly(s, "")).toThrow("approval");
  const run = researchOnly(s, token);
  expect(run.development.sessions).toBe(63);
  expect(run.outOfSample.sessions).toBe(27);
  expect(run.development.trades).toHaveLength(1);
  expect(run.development.trades[0]).toMatchObject({
    at: s.data[62 * 78 + 2].time,
    reason: "target",
    target: 110,
    stop: 99.78,
  });
  s.data[89 * 78].high = 999;
  expect(() => researchOnly(s, token)).toThrow("approval");
  expect(researchOnly(s, reviewDigest(s)).development).toEqual(run.development);
  s.data[62 * 78 + 2].open = 101.31;
  expect(researchOnly(s, reviewDigest(s)).development.missed).toBe(1);
});
test("reject mixed, incomplete, off-grid or invalid candles", () => {
  const s = fixture();
  const check = () => synchronizedDays(s, Date.now());
  expect(() => synchronizedDays({ ...s, frame: "1m" }, Date.now())).toThrow();
  expect(() => synchronizedDays(s, Date.parse(s.data.at(-1)!.time))).toThrow();
  s.data[0].volume = null;
  expect(check).toThrow();
  s.data[0].volume = 2;
  s.data.splice(50, 1);
  expect(check).toThrow();
});

test("a gap loss is booked in full and flags the risk breach", () => {
  const s = fixture();
  const entry = 62 * 78 + 2;
  s.data[entry] = {
    ...bar(102, 100, 101),
    open: 101.3,
    time: s.data[entry].time,
  };
  s.data[entry + 1] = {
    ...bar(101, 80),
    open: 80,
    time: s.data[entry + 1].time,
  };
  const { development, outOfSample } = researchOnly(s, reviewDigest(s));
  expect(development.netDKK).toBeLessThan(-100);
  expect(development.breaches).toBe(1);
  expect(development.trades[0]).toMatchObject({
    reason: "gap stop",
    exitPrice: 80,
  });
  expect(outOfSample.netDKK).toBe(0);
});

test("nearest overhead liquidity cannot be skipped to rescue reward/risk", () => {
  const s = fixture();
  s.data[61 * 78 + 72].high = 102;
  const run = researchOnly(s, reviewDigest(s));
  expect(run.development.signals).toBe(1);
  expect(run.development.rejected).toBe(1);
  expect(run.development.trades).toHaveLength(0);
});
