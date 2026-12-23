import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import {
  portfolio,
  step,
  liveSample,
  type Frame,
} from "../src/lib/shadow/engine";
import { commit, restore } from "../src/lib/shadow/store";
import { emptyQuote } from "../src/lib/ibkr/market-types";
import { symbols } from "../src/lib/research/v2-data";
const t = Date.parse("2026-04-06T15:00:00Z");
const bars = Array.from({ length: 21 }, (_, i) => ({
  time: new Date(t - (21 - i) * 60000).toISOString(),
  open: 100,
  high: 101,
  low: 99,
  close: 100,
  volume: 50,
}));
bars[20] = { ...bars[20], open: 102, high: 104, low: 102, close: 103 };
const sample = { bars, price: 103 };
const input = { SPY: sample, QQQ: { ...sample, price: 100 } };
const next = (price: number) => ({
  SPY: {
    price,
    bars: [
      ...bars.slice(1),
      { ...bars[20], open: 103, low: 102.5, time: new Date(t).toISOString() },
    ],
  },
});
test("long entry costs and deduplication", () => {
  const b = portfolio();
  const rows = step(b, t, input, "test");
  expect(rows).toHaveLength(6);
  expect(rows[0].action).toBe("BUY");
  expect(rows[0].summary).toContain("bullishFVG");
  expect(rows[0].risk).toBeLessThanOrEqual(50);
  expect(b.cash).toBeGreaterThanOrEqual(0);
  expect(b.equity).toBeLessThan(10000);
  expect(step(b, t, input, "test")).toEqual([]);
  expect(b.positions).toHaveLength(1);
});
test.each([
  [101, "Protective stop"],
  [106, "Profit target"],
] as const)("exit at %s", (price, reason) => {
  const b = portfolio();
  step(b, t, input, "test");
  const [exit] = step(b, t + 60000, next(price), "test");
  expect(exit).toMatchObject({ action: "SELL", reason });
  expect(b.positions).toHaveLength(0);
  expect(b.equity).toBeCloseTo(10000 + exit.net!);
  expect(b.cash).toBeCloseTo(b.equity);
});
test("gap through stop locks daily entries", () => {
  const b = portfolio();
  step(b, t, input, "test");
  step(b, t + 60000, next(80), "test");
  expect(b.locked).toBe(true);
  expect(b.latest[0].net).toBeLessThan(-100);
});
test("no shorts, no future bar access, no spending beyond available cash", () => {
  const b = portfolio();
  const bearish = {
    ...sample,
    bars: [
      ...bars.slice(0, 20),
      { ...bars[20], open: 97, low: 96, high: 98, close: 97 },
    ],
  };
  expect(step(b, t, { ...input, SPY: bearish }, "test")[0].reason).toMatch(
    /shorts/,
  );
  const future = next(103).SPY.bars[20];
  expect(
    step(
      portfolio(),
      t,
      { ...input, SPY: { ...sample, bars: [...bars, future] } },
      "test",
    )[0].action,
  ).toBe("BUY");
  expect(
    step(
      portfolio(),
      t,
      { ...input, SPY: { ...sample, price: 3000 } },
      "test",
    )[0].action,
  ).toBe("HOLD");
});
test("portfolio cap and combined risk", () => {
  const frame: Frame = Object.fromEntries(
    symbols.map((s) => [s, { ...sample, price: 102.25 }]),
  );
  const b = portfolio();
  step(b, t, frame, "test");
  expect(b.positions.length).toBeLessThanOrEqual(3);
  expect(b.positions.reduce((s, p) => s + p.risk, 0)).toBeLessThanOrEqual(100);
  expect(b.cash).toBeGreaterThanOrEqual(0);
  expect(b.latest.some((d) => d.action === "HOLD")).toBe(true);
});
test.each(["delayed", "frozen", "unavailable", "delayed-frozen"] as const)(
  "reject %s even with fresh signal",
  (feed) => {
    const q = {
      ...emptyQuote(feed),
      signal: { time: t, price: 103, volume: 1 },
    };
    const [row] = step(
      portfolio(),
      t,
      { ...input, SPY: liveSample(bars, q, t) },
      "test",
    );
    expect(row.action).toBe("HOLD");
    expect(row.reason).toContain(feed);
  },
);
test("fresh only, warnings, gaps and missing peer block entry", () => {
  const q = {
    ...emptyQuote("real-time"),
    signal: { time: t, price: 103, volume: 1 },
  };
  expect(liveSample(bars, q, t).reason).toBeUndefined();
  expect(liveSample(bars, q, t + 121000).reason).toMatch(/Stale/);
  expect(liveSample(bars, q, t - 1).reason).toMatch(/Stale/);
  expect(liveSample(bars, { ...q, warning: 10167 }, t).reason).toMatch(/10167/);
  expect(step(portfolio(), t, { SPY: sample }, "test")[0].reason).toMatch(
    /peer/,
  );
  expect(
    step(
      portfolio(),
      t,
      { ...input, SPY: { ...sample, bars: bars.slice(1) } },
      "test",
    )[0].reason,
  ).toMatch(/incomplete/);
});
test("restart preserves positions, history and holds", () => {
  const path = mkdtempSync(tmpdir() + "/shadow-") + "/";
  try {
    const state = restore(path);
    state.log = step(state.book, t, input, "test");
    commit(state, path);
    expect(restore(path)).toEqual(state);
  } finally {
    rmSync(path, { recursive: true });
  }
});
test("ambiguous intrabar fills resolve stop first", () => {
  const b = portfolio();
  step(b, t, input, "test");
  const f = next(106);
  Object.assign(f.SPY.bars[20], { low: 101, high: 106 });
  expect(step(b, t + 60000, f, "test")[0].reason).toBe("Protective stop");
});
test("stale marks cannot trigger exits or fund another entry", () => {
  const b = portfolio();
  step(b, t, input, "test");
  const f = next(75);
  const rows = step(
    b,
    t + 60000,
    { SPY: { ...f.SPY, reason: "delayed feed" }, QQQ: next(103).SPY },
    "test",
  );
  expect(rows.every((x) => x.action === "HOLD")).toBe(true);
  expect(b.positions[0].mark).toBe(103);
  expect(rows[1].reason).toMatch(/fresh mark/);
});
