import {
  observe,
  pivots,
  zones,
} from "../src/lib/research/intelligence/observe";
import {
  assessmentGate,
  packet,
  review,
} from "../src/lib/research/intelligence/review";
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
const a = series([10, 11, 14, 12, 11, 16, 17]);
test("confirmation waits for two bars and ignores future candles", () => {
  expect(pivots(a.slice(0, 4))).toEqual([]);
  expect(pivots(a.slice(0, 5))[0]).toMatchObject({ known: cut(5), price: 15 });
  expect(observe(a, a, [], cut(5))).toEqual(
    observe(a.slice(0, 5), a.slice(0, 5), [], cut(5)),
  );
  expect(observe(a, [], [], cut(6)).events[0]).toMatchObject({
    type: "BOS",
    side: "up",
    shift: null,
  });
  expect(observe(a, [], [], cut(7)).events).toEqual([]);
});
test("wick reclaim differs from strict close, equal pivots excluded", () => {
  const wick = a.slice(0, 6);
  wick[5] = { ...wick[5], open: 12, low: 11, close: 14 };
  expect(observe(wick, [], [], cut(6)).events[0].type).toBe("sweep");
  expect(pivots(series([10, 11, 14, 14, 11, 10]))).toEqual([]);
});
test("inversion, retest and retirement stay attached to the original gap", () => {
  const b = series([10, 12, 15, 14, 9, 12, 16]);
  expect(zones(b)[0]).toMatchObject({
    side: "up",
    low: 11,
    high: 14,
    created: cut(3),
    touch: cut(4),
    filled: cut(5),
    inverted: cut(5),
    retest: cut(6),
    retired: cut(7),
  });
  expect(zones(series([10, 11, 12]))).toEqual([]);
});
test("missing and misaligned peer are unknown, strict paired divergence requires opposite swings", () => {
  const b = series([12, 11, 9, 12, 13, 11, 8, 11, 12]);
  const peer = series([12, 11, 9, 12, 13, 11, 10, 11, 12]);
  expect(observe(b, peer, [], cut(9)).smt.bullish?.diverges).toBe(true);
  expect(observe(b, peer.slice(1), [], cut(9)).smt.bullish).toBeNull();
  expect(observe(b, [], [], cut(9)).smt.bullish).toBeNull();
  expect(observe(b, b, [], cut(9)).smt.bullish?.diverges).toBe(false);
});
test("last partial higher timeframe is excluded, stale and gapped primary windows fail closed", () => {
  const b = series(Array(17).fill(10));
  expect(observe(b, [], [], cut(17)).higher[1].asOf).toBe(cut(15));
  expect(() => observe(b, [], [], cut(18))).toThrow(/HOLD/);
  expect(() =>
    observe(
      b.filter((_, i) => i !== 3),
      [],
      [],
      cut(17),
    ),
  ).toThrow(/HOLD/);
  expect(() => observe(b, [], b, cut(17))).toThrow(/prior/);
});
test("opposing structure break marks a shift and leaves the previous range", () => {
  const b = series([11, 12, 15, 12, 10, 12, 17, 14, 11, 13, 14, 8]);
  const r = observe(b, [], [], cut(12));
  expect(r.trend).toBe("up");
  expect(r.events).toContainEqual(
    expect.objectContaining({ side: "down", shift: true }),
  );
  expect(r.location).toBe("outside");
  expect(r.range?.mid).toBe(14);
});
test("model proposals cannot bypass risk, cite unknown evidence, or return levels", () => {
  const p = packet(
    observe(a, [], [], cut(6)),
    [{ id: "ref", title: "Lesson", seconds: 1, quotation: "evidence" }],
    "SPY",
    "QQQ",
  );
  const item = { observation: "events", source: "ref", explanation: "Break" };
  const answer = {
    summary: "Potential continuation",
    support: [item],
    conflict: [],
    uncertainty: "No peer",
  };
  const risk = { allowed: false, reasons: ["Daily lock"] };
  expect(review(p, answer, risk)).toMatchObject({
    action: "HOLD",
    interpretation: answer,
    reasons: expect.arrayContaining(["Daily lock"]),
  });
  expect(review(p, answer, { allowed: true, reasons: [] }).action).toBe("HOLD");
  for (const bad of [
    { proposal: "BUY" },
    { proposal: "HOLD" },
    { summary: "Sell now" },
    { stop: 10 },
    { summary: "Buy at 12" },
    { support: [{ ...item, source: "fake" }] },
    { support: [{ ...item, observation: "future" }] },
  ]) {
    expect(review(p, { ...answer, ...bad }, risk).interpretation).toBeNull();
  }
});
test("completed assessment never grants activation", () => {
  const results = Array.from({ length: 100 }, (_, i) => ({
    id: "M" + String(i + 1).padStart(3, "0"),
    checks: Array(10).fill(true),
    human: {},
  }));
  const r = {
    approved: true,
    state: "complete",
    review: "38e591106788d751af719c51a3a6a62f8ec42d3e9dda1b87687f26565b404708",
    results,
  };
  expect(assessmentGate(r)).toMatchObject({
    complete: true,
    independentReviewRecorded: true,
    activationAllowed: false,
  });
  expect(assessmentGate({ ...r, results: results.slice(1) }).complete).toBe(
    false,
  );
  expect(
    assessmentGate({
      ...r,
      results: results.map((x) => ({ ...x, human: null })),
    }).independentReviewRecorded,
  ).toBe(false);
});
test("a breakout only fails after a subsequent observed close inside", () => {
  const b = series([...Array(20).fill(10), 13, 10]);
  expect(observe(b, [], [], cut(21)).failedBreaks).toEqual([]);
  expect(observe(b, [], [], cut(22)).failedBreaks).toEqual([
    { side: "up", broken: cut(21), failed: cut(22), level: 11 },
  ]);
});
test("a gap touch requires a subsequent response and independent change evidence", () => {
  const b = series([10, 11, 14, 12, 11, 16, 15, 18]);
  // Break creates a bullish gap from 13 to 15, with a partial retest on the next bar.
  expect(observe(b, [], [], cut(7)).continuation[0]?.confirmed).not.toBe(true);
  expect(observe(b, [], [], cut(8)).continuation[0]).toMatchObject({
    confirmed: true,
    change: { bos: true },
  });
});
