import {
  barrier,
  forecasts,
  snapshot,
  outcome,
  efficiency,
} from "../src/lib/research/intelligence/prediction";
const t = Date.parse("2026-04-06T13:30Z");
function series(prices: number[]) {
  return prices.map((price, i) => ({
    time: new Date(t + i * 60000).toISOString(),
    open: price,
    close: price,
    high: price + 1,
    low: price - 1,
    volume: 10,
  }));
}
const cut = (n: number) => t + 60000 * n;
const bars = series(Array.from({ length: 35 }, (_, i) => 100 + i));
const prefix = bars.slice(0, 30);
const s = snapshot(prefix, prefix, [], cut(30));
test("prediction excludes incomplete and future candles", () => {
  expect(() => snapshot(bars, prefix, [], cut(30))).toThrow();
  expect(() => outcome("dir5", s, bars.slice(29, 34))).toThrow();
  expect(outcome("dir5", s, bars.slice(30)).y).toBe(1);
  expect(
    outcome(
      "dir5",
      s,
      bars.slice(30).map((b) => ({ ...b, close: 129 })),
    ).y,
  ).toBeNull();
});
test("open precedes ambiguous high and low", () => {
  expect(barrier(series([10]), 11, 9)).toBe("ambiguous");
  expect(barrier(series([11, 9]), 11, 9)).toBe("target");
  expect(barrier(series([9, 11]), 11, 9)).toBe("stop");
  expect(barrier(series([10]), 12, 8)).toBe("neither");
});
test("directional and event calls handle zero and downside", () => {
  expect(forecasts({ ...s, score: 0 }, "dir5").intelligence).toBeNull();
  expect(forecasts({ ...s, score: 0 }, "regime").intelligence).toBe(1);
  expect(
    forecasts({ ...s, score: -1, side: -1 }, "breakout").intelligence,
  ).toBe(1);
  expect(efficiency(10, series([9, 8]))).toBe(-1);
  expect(efficiency(10, series([9, 10]))).toBe(0);
});
