import {
  previewShort,
  manageShort,
  gapBroken,
  type ShortExample,
} from "../src/lib/learning/tjr-candidate";
const t = Date.parse("2026-12-18T15:00Z");
const x: ShortExample = {
  validated: true,
  singleSeries: true,
  eligibleSession: true,
  swings: [115, 120, 95, 98],
  downsideDrawOnly: true,
  significantHigh: 110,
  sweepHigh: 111,
  sweepAt: t - 900000,
  change: "IFVG",
  changedAt: t - 600000,
  continuation: "FVG",
  touchedAt: t - 300000,
  oneMinuteUpAt: t - 120000,
  triggerAt: t,
  recentLow: 101,
  close: 100,
  singleActiveZone: true,
  invalidated: false,
  protectiveHigh: 105,
  buffer: 1,
  targetLow: 95,
  baseUnits: 5,
  wideStop: false,
  adverseNews: false,
  tickValueMinor: 10,
  maxLossMinor: 300,
};
const plan = previewShort(x);
test("ordered short example and management", () => {
  expect(plan).toEqual({
    action: "REVIEW_SHORT",
    reference: 100,
    stop: 106,
    target: 95,
    units: 5,
  });
  expect(manageShort(plan, 96, 106)).toBe("STOP_TOUCHED");
  expect(manageShort(plan, 95, 105)).toBe("TARGET_TOUCHED");
  expect(manageShort(plan, 95, 106)).toBe("HOLD");
  expect(manageShort(plan, 99, 104)).toBe("HOLD");
});
test.each(Object.keys(x))("missing %s holds", (k) =>
  expect(previewShort({ ...x, [k]: undefined }).action).toBe("HOLD"),
);
test.each<Partial<ShortExample>>([
  { validated: false },
  { singleSeries: false },
  { swings: [120, 120, 95, 98] },
  { downsideDrawOnly: false },
  { sweepHigh: 110 },
  { changedAt: x.sweepAt },
  { oneMinuteUpAt: t },
  { close: 101 },
  { close: 102 },
  { invalidated: true },
  { singleActiveZone: false },
  { eligibleSession: false },
  { triggerAt: t + 1800000 },
  { triggerAt: t + 86400000 },
  { buffer: 0 },
  { protectiveHigh: 99 },
  { targetLow: 100 },
  { baseUnits: 1, wideStop: true },
  { maxLossMinor: 299 },
  { tickValueMinor: NaN },
])("blocked %j", (patch) =>
  expect(previewShort({ ...x, ...patch }).action).toBe("HOLD"),
);
test("alternative confluences, late window and reduced size", () => {
  for (const patch of [
    { wideStop: true },
    { adverseNews: true },
    { wideStop: true, adverseNews: true },
  ])
    expect(
      previewShort({
        ...x,
        ...patch,
        change: "BOS",
        continuation: "EQ",
        triggerAt: t + 1740000,
      }),
    ).toMatchObject({ units: 2 });
});
test("gap requires a strict close", () => {
  expect(gapBroken("bull", 99, 100)).toBe(true);
  expect(gapBroken("bear", 101, 100)).toBe(true);
  expect(gapBroken("bear", 100, 100)).toBe(false);
  expect(gapBroken("bull", 101, 100)).toBe(false);
  expect(gapBroken("bull", NaN, 100)).toBeNull();
});
