import { historicalStep, portfolio, step } from "../src/lib/shadow/engine";
import { settlement } from "../src/lib/shadow/costs";
const time = Date.parse("2026-04-06T15:00:00Z");
const bars = Array.from({ length: 21 }, (_, i) => ({
  time: new Date(time - (21 - i) * 60000).toISOString(),
  open: 100,
  high: 101,
  low: 99,
  close: 100,
  volume: 20,
}));
const frame = { SPY: { price: 106, bars }, QQQ: { price: 100, bars } };
function attempt(minimum: number) {
  const b = portfolio();
  const rows = historicalStep(b, time, frame, {
    SPY: { level: 101, stop: 101.2, minimum },
  });
  return { b, row: rows[0] };
}
test("a positive net R floor can accept a qualifying trade without relaxing the forward gate", () => {
  const { b, row } = attempt(1);
  expect(row.action).toBe("BUY");
  expect(row.quantity).toBe(1);
  expect(row.risk).toBeLessThanOrEqual(50);
  expect(b.cash).toBeGreaterThan(0);
  expect(step(portfolio(), time, frame, "forward")[0].action).toBe("HOLD");
});
test("net reward and risk use both fees, reject without spending, include equality", () => {
  const { row } = attempt(0);
  const r =
    (settlement("original", 115.6, 1, false) -
      settlement("original", 106, 1, true)) /
    row.risk!;
  expect(attempt(r).row.action).toBe("BUY");
  for (const floor of [r + 0.001, 1.5, 2]) {
    const { row, b } = attempt(floor);
    expect(row.reason).toBe("Below minimum net R");
    expect(b.cash).toBe(10000);
    expect(b.trades).toEqual([]);
  }
});
test("a delayed trigger must still clear its frozen level", () => {
  const rows = historicalStep(portfolio(), time, frame, {
    SPY: { level: 106, stop: 101.2, minimum: 0 },
  });
  expect(rows[0].reason).toBe("Break no longer holds");
});
