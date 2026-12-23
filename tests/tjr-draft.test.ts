import { components, detect, reviewTjr } from "../src/lib/learning/tjr";
import { reconcileDaily } from "../src/lib/research/history";

test.each(components.map((r) => ({ name: r.name, rule: r })))(
  "$name checks confirmation, boundary and missing inputs",
  ({ rule }) => {
    expect(detect(rule, rule.yes)).toBe(true);
    expect(detect(rule, rule.no)).toBe(false);
    expect(detect(rule, [])).toBeNull();
    expect(detect(rule, [NaN, ...rule.yes.slice(1)])).toBeNull();
  },
);
test("no implicit group approval", () => {
  expect(
    reviewTjr.safeParse({
      action: "reviewTjr",
      version: "a".repeat(64),
      ids: [],
      decision: { status: "approved", note: "" },
    }).success,
  ).toBe(false);
});
test("daily reconciliation rejects inconsistent closes, incomplete minutes and extended hours", () => {
  const day = {
    time: "2026-12-18",
    open: 10,
    high: 11,
    low: 9,
    close: 10,
    volume: 100,
  };
  const bars = Array.from({ length: 390 }, (_, i) => ({
    ...day,
    time: new Date(Date.parse(day.time + "T14:30Z") + i * 60000).toISOString(),
  }));
  expect(reconcileDaily(day, bars)).toBeNull();
  expect(reconcileDaily({ ...day, close: 10.01 }, bars)).toMatch(/closes/);
  expect(reconcileDaily(day, bars.slice(1))).toMatch(/incomplete/);
  expect(
    reconcileDaily(day, [...bars, { ...day, time: day.time + "T21:00Z" }]),
  ).toMatch(/misaligned/);
});
