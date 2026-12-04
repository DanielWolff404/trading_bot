import { emptyQuote } from "../src/lib/ibkr/market-types";
import { assessRisk, defaultRisk, sizePosition } from "../src/lib/research/risk";

const now = Date.UTC(2026, 0, 5, 15);
const quote = { ...emptyQuote("real-time"), signal: { time: now, price: 100, volume: 100 } };
const state = { equity: 10_000, startOfDay: 10_000, peak: 10_000, open: 0 };
const settings = { ...defaultRisk, killed: false };

test("sizes using stop distance and caps potential loss at the remaining daily budget", () => {
  expect(sizePosition(settings, "BUY", 100, 98, state).quantity).toBe(25);
  expect(sizePosition(settings, "SELL", 100, 102, { ...state, equity: 9810 }).quantity).toBe(5);
  expect(sizePosition(settings, "BUY", 100, 98, state, 2).quantity).toBe(24);
});

test("rejects invalid stops, exposure breaches, delayed or stale data and emergency stop", () => {
  expect(sizePosition(settings, "SELL", 100, 98, state).allowed).toBe(false);
  expect(sizePosition(settings, "BUY", 100, 98, { ...state, peak: 11_000 }).allowed).toBe(false);
  expect(sizePosition(settings, "BUY", 100, 98, { ...state, open: 1 }).allowed).toBe(false);
  expect(sizePosition(defaultRisk, "BUY", 100, 98, state).allowed).toBe(false);
  expect(assessRisk(settings, { ...quote, feed: "delayed" }, "BUY", 100, 98, state, now).allowed).toBe(false);
  expect(assessRisk(settings, quote, "BUY", 100, 98, state, now + 120_001).allowed).toBe(false);
  expect(assessRisk(settings, quote, "BUY", 100, 98, state, now).allowed).toBe(true);
});
