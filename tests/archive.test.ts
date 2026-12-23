/** @jest-environment node */
import type { DevBatch } from "@prisma/client";
import {
  boundary,
  calendar,
  candles,
  cap,
  previous,
  throttle,
  digest,
} from "../src/lib/archive/core";
import { quality, expected } from "../src/lib/archive/verify";
import { failurePolicy } from "../src/lib/archive/failure";
import { HistoryError } from "../src/lib/ibkr/history-error";
import { nextJob, plan } from "../src/workers/archive";
const sch = calendar(
  {
    timeZone: "US/Eastern",
    sessions: ["20260701", "20261127", "20261218"].map((d) => ({
      refDate: d,
      startDateTime: d + "-09:30:00",
      endDateTime: d + (d === "20261127" ? "-13:00:00" : "-16:00:00"),
    })),
  },
  cap,
);
const sample = {
  open: 10,
  high: 11,
  low: 9,
  close: 10,
  volume: null,
  time: cap,
};
test("validation and malformed dates are excluded before any request", () => {
  for (const bad of [
    "2026-12-19",
    "2027-01-01",
    "2025-02-29",
    "2016-12-18",
    "20261218",
  ])
    expect(() => boundary(bad)).toThrow();
  expect(previous("2024-03-01")).toBe("2024-02-29");
  expect(() =>
    candles([{ ...sample, time: "2026-12-21" }], "1d", cap),
  ).toThrow();
});
test("duplicate keys and bad prices fail before commit, missing volume stays null", () => {
  expect(() => candles([sample, sample], "1d", cap)).toThrow();
  expect(() => candles([{ ...sample, low: 12 }], "1d", cap)).toThrow();
  expect(candles([sample], "1d", cap)[0].volume).toBeNull();
  expect(candles([{ ...sample, time: "2016-12-16" }], "1d", cap)).toEqual([]);
  expect(digest(sample)).not.toBe(digest({ ...sample, volume: 0 }));
});
test("IBKR clock slots preserve DST, opening partials and short sessions", () => {
  expect(sch.map((r) => r.opens.getUTCHours())).toEqual([13, 14, 14]);
  expect(sch.map((r) => expected(r, "4h").length)).toEqual([2, 2, 3]);
  expect(sch.map((r) => expected(r, "1h").length)).toEqual([7, 4, 7]);
  expect(sch.map((r) => expected(r, "15m").length)).toEqual([26, 14, 26]);
});
test("a missing slot is not filled by a displaced bar or compared to the wrong close", () => {
  const bars = candles(
    ["14:30", "16:00", "19:00"].map((t) => ({
      ...sample,
      time: cap + "T" + t + ":00.000Z",
    })),
    "4h",
    cap,
  ).map((x) => ({ ...x, batch: "test", symbol: "SPY", frame: "4h" }));
  const q = quality(
    bars,
    sch.map((x) => ({ ...x, symbol: "SPY", batch: "test" })),
    "4h",
    new Map([[cap, 9]]),
    cap,
  );
  expect(q).toMatchObject({
    missing: 1,
    offGrid: 1,
    compared: 0,
    expected: 3,
    missingVolume: 3,
  });
});
test("worker respects both request spacing and rolling cap on restart", () => {
  const now = 1000000;
  expect(throttle([now - 100], now)).toBe(1500);
  expect(throttle(Array(54).fill(now - 5000), now)).toBe(595500);
  expect(throttle(Array(54).fill(now - 600001), now)).toBe(0);
});
test("stored pages advance backwards, retries keep their date, blocked streams stop", () => {
  const rows = plan([]);
  expect(rows.length).toBe(48);
  expect(rows.every((x) => x.through === cap)).toBe(true);
  const first = rows[0];
  const stored = {
    ...first,
    state: "stored",
    firstDay: "2025-12-19",
  } as unknown as DevBatch;
  const next = plan([stored]).find(
    (x) => x.symbol === first.symbol && x.frame === first.frame,
  )!;
  expect(next.through).toBe("2025-12-18");
  const retry = {
    ...stored,
    ...next,
    state: "retry",
    retryAt: new Date(10000),
  };
  expect(plan([stored, retry]).find((x) => x.id === next.id)?.after).toBe(
    10000,
  );
  expect(plan([stored, { ...retry, state: "blocked" }]).length).toBe(47);
  expect(plan([{ ...stored, firstDay: "2016-12-19" }]).length).toBe(47);
});

import { valuation, remaining } from "../src/lib/archive/policy";
test("expansion has only daily bars and calendars with unique contracts", () => {
  const added = plan([]).filter((x) =>
    ["IWM", "EFA", "EEM", "SHY", "TLT", "LQD", "GLD", "VNQ", "DBC"].includes(
      x.symbol,
    ),
  );
  expect(added).toHaveLength(18);
  expect(new Set(added.map((x) => x.frame))).toEqual(new Set(["1d", "cal"]));
  expect(new Set(added.map((x) => x.contract)).size).toBe(9);
});
test("strict prior FX skips same-day and future rates and expires after seven days", () => {
  const rates = [
    { session: "2026-12-10", dkkPerUsd: 6 },
    { session: "2026-12-18", dkkPerUsd: 7 },
  ];
  const values = valuation(["2026-12-10", "2026-12-17", "2026-12-18"], rates);
  expect(values.map((x) => x.dkkPerUsd)).toEqual([null, 6, null]);
  expect(() => valuation(["2026-12-19"], rates)).toThrow();
  expect(() => valuation([], rates.concat(rates))).toThrow();
});
test("ETA includes unresolved partial pages", () => {
  expect(
    remaining([
      { frame: "15m", from: "2016-12-27" },
      { frame: "1d", from: "2016-12-19" },
    ]),
  ).toBe(2);
});

test.each([
  ["HMDS query returned no data: SHY@SMART Trades", "deferred", 0],
  ["No market data permissions for NASDAQ STK", "blocked", 0],
  ["Historical data request pacing violation", "retry", 610000],
  ["Invalid duration", "blocked", 0],
  ["HMDS connection lost", "retry", 0],
])("162 classification: %s", (detail, state, globalHold) => {
  expect(
    failurePolicy(new HistoryError(162, 100, String(detail)), 4),
  ).toMatchObject({ state, globalHold });
});
test("transient failures back off, no-data retries once, and the final pacing failure still pauses the queue", () => {
  const err = new HistoryError(162, 42, "HMDS query returned no data");
  expect(failurePolicy(err, 1)).toMatchObject({
    state: "retry",
    delay: 610000,
    globalHold: 0,
  });
  expect(failurePolicy(err, 2).state).toBe("deferred");
  expect(failurePolicy(new Error("timeout"), 2).delay).toBe(120000);
  expect(failurePolicy(new Error("timeout"), 5).state).toBe("deferred");
  expect(failurePolicy(new HistoryError(420, 9, "limit"), 5)).toMatchObject({
    state: "deferred",
    globalHold: 610000,
  });
});
test("deferred SHY page cannot be skipped backwards or block schedules and other timeframes", () => {
  const rows = [
    { symbol: "SHY", frame: "1d", state: "stored", firstDay: "2017-08-03" },
    {
      symbol: "SHY",
      frame: "1d",
      state: "deferred",
      id: "SHY_1d_2017-08-02",
      attempts: 4,
    },
  ] as unknown as DevBatch[];
  const jobs = plan(rows);
  expect(jobs.some((j) => j.symbol === "SHY" && j.frame === "1d")).toBe(false);
  expect(jobs.some((j) => j.symbol === "SHY" && j.frame === "cal")).toBe(true);
  const rest = jobs.filter((j) => j.frame !== "1d");
  expect(
    new Set(Array.from({ length: 6 }, (_, i) => nextJob(rest, i, 0)?.frame)),
  ).toEqual(new Set(["cal", "4h", "1h", "15m"]));
});
