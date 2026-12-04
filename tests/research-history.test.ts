import { scheduledCoverage } from "../src/lib/research/history";

const schedule = {
  timeZone: "US/Eastern",
  sessions: [
    { startDateTime: "20261127-09:30:00", endDateTime: "20261127-13:00:00", refDate: "20261127" },
    { startDateTime: "20261130-09:30:00", endDateTime: "20261130-16:00:00", refDate: "20261130" },
  ],
};

test("uses the broker's sessions for daily omissions and respects early closes", () => {
  const bars = [{ time: "2026-11-27", open: 10, high: 10, low: 10, close: 10, volume: 100 }];
  expect(scheduledCoverage(schedule, bars, "1d", Date.parse("2026-12-01T10:00:00Z"))).toEqual({ sessionsChecked: 2, missing: 1 });
  const hourStarts = ["14:30", "15:30", "16:30", "17:30"].map((time) => ({ ...bars[0], time: `2026-11-27T${time}:00Z` }));
  expect(scheduledCoverage(schedule, hourStarts, "1h", Date.parse("2026-11-27T19:00:00Z"))).toEqual({ sessionsChecked: 1, missing: 0 });
  expect(scheduledCoverage(schedule, hourStarts.slice(1), "1h", Date.parse("2026-11-27T19:00:00Z"))).toEqual({ sessionsChecked: 1, missing: 1 });
});
