import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import type { Candle, HistoricalSchedule } from "../ibkr/market-types";

export const floor = "2016-12-19",
  cap = "2026-12-18";
export const frames = ["1d", "cal", "4h", "1h", "15m"] as const;
export type Frame = (typeof frames)[number];
const zone = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  timeZoneName: "longOffset",
});
export const iso = (v: Date) => v.toISOString().slice(0, 10);
export function previous(day: string) {
  return iso(new Date(Date.parse(day) - 86400000));
}
export function boundary(day: string) {
  assert(
    /^\d{4}-\d\d-\d\d$/.test(day) &&
      day >= floor &&
      day <= cap &&
      iso(new Date(day)) === day,
  );
  return day + "T23:00:00Z";
}
function local(label: string, day: string) {
  assert(
    label.slice(0, 8) === day.replace(/-/g, "") &&
      /^\d{8}[- ]\d\d:\d\d:\d\d$/.test(label),
  );
  const offset = zone
    .formatToParts(new Date(day + "T16:00:00Z"))
    .find((x) => x.type === "timeZoneName")!
    .value.slice(3);
  assert(["-05:00", "-04:00"].includes(offset));
  const d = new Date(day + "T" + label.slice(9) + offset);
  assert(iso(d) === day);
  return d;
}
export function calendar(data: HistoricalSchedule, end: string) {
  boundary(end);
  assert(["US/Eastern", "America/New_York"].includes(data.timeZone));
  const seen = new Set<string>();
  return data.sessions
    .map((x) => {
      const session = x.refDate.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3");
      const opens = local(x.startDateTime, session),
        closes = local(x.endDateTime, session);
      assert(session <= end && opens < closes && !seen.has(session));
      seen.add(session);
      return { session, opens, closes, zone: data.timeZone };
    })
    .filter((r) => r.session >= floor)
    .sort((a, b) => a.session.localeCompare(b.session));
}
export function candles(data: Candle[], frame: Frame, end: string) {
  boundary(end);
  assert(frame !== "cal");
  const seen = new Set<number>();
  return data
    .map(({ time, open, high, low, close, volume }) => {
      const stamp = new Date(time),
        session = iso(stamp);
      assert(
        (frame === "1d" ? time === session : time === stamp.toISOString()) &&
          session <= end &&
          stamp.getTime() <= Date.parse(boundary(end)),
      );
      assert(
        !seen.has(+stamp) &&
          [open, high, low, close].every((v) => v > 0 && Number.isFinite(v)) &&
          high >= Math.max(open, close) &&
          low <= Math.min(open, close),
      );
      assert(volume === null || (Number.isFinite(volume) && volume >= 0));
      seen.add(+stamp);
      return { session, stamp, open, high, low, close, volume };
    })
    .filter((r) => r.session >= floor)
    .sort((a, b) => +a.stamp - +b.stamp);
}
export function digest(data: unknown) {
  return createHash("sha256").update(JSON.stringify(data)).digest("hex");
}
export function throttle(times: number[], now: number) {
  const recent = times.filter((t) => t > now - 600000);
  return Math.max(
    0,
    (recent.at(-1) ?? 0) + 1600 - now,
    recent.length >= 54 ? recent[recent.length - 54] + 600500 - now : 0,
  );
}
