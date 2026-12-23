/** @jest-environment node */
import { rank, rules, quantity, simulate } from "../scripts/systematic";
import { settlement } from "../src/lib/shadow/costs";
const flat = Array.from({ length: 60 }, () => ({ high: 100, close: 100 }));
test("flat prices never trigger a rule", () => {
  for (const r of rules) expect(rank(r, flat, 0)).toBeNull();
});
test("channel excludes today's high, crossover requires a transition", () => {
  const b = flat.concat({ close: 101, high: 110 });
  expect(rank("Donchian", b, 0)).toBeCloseTo(0.01);
  expect(rank("Crossover", b, 0)).toBeGreaterThan(0);
  expect(rank("Crossover", b.concat({ close: 102, high: 102 }), 0)).toBeNull();
  expect(rank("Relative strength", b, 0.02)).toBeNull();
  expect(
    rank("Reversion", flat.concat({ close: 80, high: 100 }), 0),
  ).toBeGreaterThan(2);
  expect(
    rank(
      "Swing",
      flat.concat({ close: 99, high: 100 }, { close: 102, high: 102 }),
      0,
    ),
  ).toBeGreaterThan(0);
});
test("whole shares include settlement and cannot exceed available cash", () => {
  for (const price of [99, 500, 700, 1400, 1500]) {
    const n = quantity(9986, price);
    expect(Number.isInteger(n)).toBe(true);
    if (n)
      expect(settlement("fixed", price, n, true)).toBeLessThanOrEqual(9986);
    expect(settlement("fixed", price, n + 1, true)).toBeGreaterThan(9986);
  }
});
const sample = Array.from({ length: 120 }, (_, d) => {
  const price = d === 1 ? 80 : 100;
  return {
    date: String(d),
    n: 1,
    series: [
      {
        symbol: "SPY" as const,
        bars: [
          {
            time: "",
            open: price,
            close: 100,
            high: 100,
            low: price,
            volume: 1,
          },
        ],
      },
    ],
  };
});
const states = sample.map(() => "sideways");
test("five-day exposure marks an opening gap, charges FX once each way and blocks overlaps", () => {
  const r = simulate(
    sample,
    sample.map((_, i) => (i < 5 || i === 119 ? 0 : null)),
    5,
    states,
    "test",
  );
  expect(r.stats.count).toBe(1);
  expect(r.stats.fx).toBeCloseTo(28);
  expect(r.stats.drawdown).toBeGreaterThan(0.19);
  expect(r.stats.gap).toBe(-20 * 7 * r.trades[0].n);
  expect(r.stats.net).toBeCloseTo(-r.stats.cost);
  expect(r.trades[0].to).toBe("4");
});
test("cash remains unchanged, and an intraday position has no overnight exposure", () => {
  const r = simulate(
    sample,
    sample.map(() => null),
    1,
    states,
    "cash",
  );
  expect(r.stats.net).toBe(0);
  expect(r.stats.cost).toBe(0);
  const intraday = simulate(
    sample,
    sample.map((_, i) => (i < 2 ? 0 : null)),
    1,
    states,
    "intraday",
  );
  expect(intraday.stats.gap).toBe(0);
  expect(intraday.stats.count).toBe(2);
  expect(intraday.stats.fx).toBeCloseTo(28);
  expect(intraday.trades[1].price).toBe(80);
});
