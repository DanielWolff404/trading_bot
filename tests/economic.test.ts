import {
  candidate,
  draw,
  screen,
  scenarios,
  type Signal,
  type Scenario,
} from "../src/lib/research/economics";
import {
  historicalStep,
  portfolio,
  settleBars,
} from "../src/lib/shadow/engine";
import { settlement } from "../src/lib/shadow/costs";
const time = Date.parse("2026-04-06T15:00:00Z");
const bars = Array.from({ length: 21 }, (_, i) => ({
  time: new Date(time - (21 - i) * 60000).toISOString(),
  open: 100,
  high: 101,
  low: 99,
  close: 100,
  volume: 10,
}));
const signal: Signal = {
  price: 102,
  stop: 101.75,
  level: 101,
  liquidity: { price: 109, source: "previous high" },
};
const base: Scenario = {
  model: "original",
  kind: "2R",
  capital: 10000,
  scale: 1,
};
test("screens missing draws without substituting a 2R target", () => {
  expect(
    screen({ ...signal, liquidity: null }, { ...base, kind: "liquidity" })
      .reason,
  ).toBe("missing draw");
  expect(screen({ ...signal, price: 101 }, base).reason).toBe("lost break");
  expect(screen({ ...signal, stop: 102 }, base).reason).toBe("invalid stop");
  expect(candidate(bars, 102, 105)).toBeNull();
});
test("nearest untouched confirmed high only; ties consume a prior draw", () => {
  const prefix = bars.map((x) => ({ ...x }));
  prefix[2].high = 105;
  expect(draw(prefix.slice(0, 4), 102, 107)?.price).toBe(107);
  expect(draw(prefix.slice(0, 5), 102, 107)?.price).toBe(105);
  prefix[6].high = 105;
  expect(draw(prefix.slice(0, 7), 102, 105)).toBeNull();
  expect(draw(prefix, 108, 107)).toBeNull();
});
test("whole-share maximum, funding, risk and break-even reconcile with replay", () => {
  expect(scenarios.length).toBe(96);
  for (const a of scenarios) {
    const b = portfolio(a.model, a.capital, a.scale);
    const s = screen(signal, a);
    const target = a.kind === "2R" ? 102.5 : 109;
    const rows = historicalStep(
      b,
      time,
      { SPY: { bars, price: 102 }, QQQ: { bars, price: 100 } },
      { SPY: { stop: signal.stop, level: 101, minimum: 0, target } },
    );
    expect(rows[0].action === "BUY").toBe(s.reason === "positive");
    if (s.reason !== "positive") continue;
    expect(b.positions[0].quantity).toBe(s.q);
    expect(b.positions[0].risk).toBeCloseTo(s.risk!);
    expect(s.breakEven).toBeCloseTo(1 / (1 + s.netR!));
    expect(s.utilization!).toBeLessThanOrEqual(1 + 1e-8);
    expect(s.capitalUsed!).toBeLessThanOrEqual(1 + 1e-8);
    const sale = settleBars(
      b,
      {
        SPY: {
          ...bars[0],
          time: new Date(time).toISOString(),
          open: 102,
          low: 102,
          high: 110,
          close: 103,
        },
      },
      time + 60000,
    )[0];
    expect(sale.price).toBe(target);
    expect(sale.net).toBeCloseTo(s.reward!);
    expect(b.equity).toBeCloseTo(a.capital - b.wallet.fxFeesDKK + s.reward!);
  }
});
test("sensitivity keeps commissions while raising execution costs", () => {
  for (const a of scenarios) {
    const buy = settlement(a.model, 102, 1, true, a.scale),
      sell = settlement(a.model, 102, 1, false, a.scale);
    expect(buy - sell).toBeGreaterThan(0);
    expect(buy).toBeGreaterThanOrEqual(settlement(a.model, 102, 1, true, 0.5));
    expect(sell).toBeLessThanOrEqual(settlement(a.model, 102, 1, false, 0.5));
  }
});
