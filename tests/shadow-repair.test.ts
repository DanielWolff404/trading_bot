import {
  portfolio,
  settleBars,
  step,
  type SymbolName,
} from "../src/lib/shadow/engine";
import { baseFee, convert, settlement } from "../src/lib/shadow/costs";

function held(
  symbol: SymbolName,
  entry: number,
  stop: number,
  quantity: number,
  opened: number,
) {
  const b = portfolio();
  const cost = settlement("original", entry, quantity, true);
  const risk = cost - settlement("original", stop, quantity, false);
  b.cash = b.wallet.dkk = 10000 - cost;
  b.positions.push({
    symbol,
    entry,
    stop,
    target: entry + 2 * (entry - stop),
    opened,
    quantity,
    mark: entry,
    risk,
    cost,
  });
  b.day = new Date(opened).toISOString().slice(0, 10);
  return b;
}
// Final and first-minute observations from the original four excessive losses.
test.each([
  [
    "NVDA",
    "2026-07-24T19:59Z",
    206.8,
    206.25,
    3,
    206.67,
    207.4,
    206.59,
    206.96,
    "2026-07-27T13:30Z",
    208.19,
    208.19,
  ],
  [
    "MSFT",
    "2026-08-10T19:59Z",
    506.83,
    505.44,
    1,
    505.68,
    506.16,
    505.4,
    505.97,
    "2026-08-11T13:30Z",
    504.33,
    505.44,
  ],
  [
    "TSLA",
    "2026-08-31T19:59Z",
    368.02,
    366.62,
    1,
    367.97,
    368.26,
    367.6,
    367.92,
    "2026-09-01T13:30Z",
    360.87,
    360.87,
  ],
  [
    "NVDA",
    "2026-12-03T20:59Z",
    149.88,
    149.33,
    2,
    150.51,
    150.75,
    150.5,
    150.55,
    "2026-12-04T14:30Z",
    140.03,
    140.03,
  ],
] as const)(
  "%s %s original loss path",
  (
    symbol,
    time,
    entry,
    stop,
    q,
    open,
    high,
    low,
    close,
    morning,
    next,
    expected,
  ) => {
    const t = Date.parse(time);
    const b = held(symbol, entry, stop, q, t - 60000);
    settleBars(
      b,
      { [symbol]: { time, open, high, low, close, volume: 1 } },
      t + 60000,
    );
    const prior = b.equity;
    step(
      b,
      Date.parse(morning),
      { [symbol]: { bars: [], price: next } },
      "test",
    );
    expect(b.start).toBeCloseTo(prior);
    expect(b.trades).toHaveLength(1);
    const exit = b.trades[0];
    expect(exit.price).toBe(expected);
    expect(exit.time).toBe(symbol === "MSFT" ? t + 60000 : Date.parse(morning));
    expect(exit.reason).toBe(
      expected > entry ? "Profit target" : "Protective stop",
    );
    expect(exit.net! < -exit.risk! - 1e-6).toBe(expected < stop);
    expect(b.positions).toHaveLength(0);
  },
);
const t = Date.parse("2026-04-06T15:00Z");
const bar = {
  time: new Date(t).toISOString(),
  open: 100,
  low: 98,
  high: 103,
  close: 101,
  volume: 10,
};
test("no future extremes, conservative dual touch, idempotent close", () => {
  const b = held("SPY", 100, 99, 1, t);
  expect(settleBars(b, { SPY: bar }, t + 59999)).toEqual([]);
  expect(settleBars(b, { SPY: bar }, t + 60000, true)[0]).toMatchObject({
    price: 99,
    ambiguous: true,
  });
  expect(settleBars(b, { SPY: bar }, t + 60000)).toEqual([]);
});
test("known opening target precedes a later low", () => {
  const b = held("SPY", 100, 99, 1, t - 60000);
  expect(
    settleBars(b, { SPY: { ...bar, open: 103 } }, t + 60000)[0].price,
  ).toBe(103);
});
test("optional closing sale occurs only at completed final close", () => {
  const b = held("SPY", 100, 97, 1, t);
  expect(settleBars(b, { SPY: bar }, t + 60000, true)[0]).toMatchObject({
    price: 101,
    reason: "Scheduled session close",
  });
});
test("first candle protects an overnight position with no analysis history", () => {
  const b = held("SPY", 100, 99, 1, t - 86400000);
  expect(
    step(b, t + 60000, { SPY: { price: 101, bars: [bar] } }, "test")[0].price,
  ).toBe(99);
});
test("realized and liquidation-adjusted unrealized losses latch together", () => {
  const b = held("SPY", 100, 80, 1, t);
  b.wallet.dkk = b.cash -= 60;
  settleBars(b, { SPY: { ...bar, low: 96, close: 96 } }, t + 60000);
  expect(b.equity).toBeLessThan(9900);
  expect(b.locked).toBe(true);
  expect(
    step(b, t + 60000, { SPY: { bars: [], price: 100 } }, "test")[0].reason,
  ).toBe("Daily loss limit");
});
test("USD held between trades, explicit conversions and ticket minima", () => {
  expect(baseFee("fixed", 100, 1)).toBe(1);
  expect(baseFee("tiered", 100, 1)).toBe(0.35);
  expect(baseFee("tiered", 100, 1000)).toBe(3.5);
  const b = portfolio("usd");
  expect(b.cash).toBeCloseTo(9986);
  const bars = Array.from({ length: 21 }, (_, i) => ({
    ...bar,
    time: new Date(t - (21 - i) * 60000).toISOString(),
    open: 100,
    low: 99,
    high: 101,
    close: 100,
  }));
  Object.assign(bars[20], { open: 102, low: 102, high: 104, close: 103 });
  step(b, t, { SPY: { bars, price: 103 }, QQQ: { bars, price: 100 } }, "test");
  expect(b.positions.length).toBe(1);
  step(b, t + 60000, { SPY: { bars: [], price: 106 } }, "test");
  expect(b.wallet.fxFeesDKK).toBe(14);
  expect(b.wallet.dkk).toBe(0);
  expect(b.wallet.usd * 7).toBeCloseTo(9986 + b.trades[1].net!);
  const w = { ...b.wallet };
  convert(w, "usd", w.usd, 7, 2);
  expect(w.dkk).toBeCloseTo(b.cash - 14);
  expect(() => convert(w, "usd", 1, 7, 2)).toThrow();
});
test("a partial entry candle uses its subsequent close, never earlier extremes", () => {
  const b = held("SPY", 100, 99, 1, t + 15000);
  expect(settleBars(b, { SPY: bar }, t + 60000)).toEqual([]);
  expect(b.positions[0].mark).toBe(101);
});
test("forward funding waits for a verified input and persists across subsequent steps", () => {
  const b = portfolio();
  step(b, t, {}, "closed", "closed", false, true);
  expect(b.cash).toBe(10000);
  for (const i of [1, 2])
    step(
      b,
      t + 60000 * i,
      { SPY: { bars: [], price: 100 } },
      "test",
      undefined,
      false,
      true,
    );
  expect(b.wallet.fxFeesDKK).toBe(14);
  expect(b.equity).toBeCloseTo(9986);
  expect(b.start).toBe(10000);
});
