import type { Candle, HistoricalSchedule, Stock } from "../ibkr/market-types";
import { inspectSeries } from "./readiness";

export type Snapshot = {
  stock: Stock;
  frame: string;
  source: string;
  schedule: HistoricalSchedule;
  data: Candle[];
};
const ny = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
export function synchronizedDays(snapshot: Snapshot, now: number) {
  const { stock, schedule, data } = snapshot;
  if (
    stock.symbol !== "SPY" ||
    stock.currency !== "USD" ||
    stock.exchange !== "ARCA" ||
    stock.conId !== 756733 ||
    snapshot.frame !== "5m" ||
    snapshot.source !== "IBKR TRADES RTH" ||
    !["US/Eastern", "America/New_York"].includes(schedule.timeZone) ||
    schedule.sessions.length !== 90
  )
    throw Error("Wrong instrument, feed or session count");
  let cursor = 0;
  const days = schedule.sessions.map(
    ({ refDate, startDateTime, endDateTime }, i) => {
      const day = data.slice(cursor, cursor + 1)[0];
      if (
        !day ||
        refDate <= (schedule.sessions[i - 1]?.refDate ?? "") ||
        startDateTime !== refDate + "-09:30:00" ||
        !["13:00:00", "16:00:00"].some((t) => endDateTime === refDate + "-" + t)
      )
        throw Error("Invalid schedule");
      const start = Date.parse(day.time);
      const n = endDateTime.endsWith("13:00:00") ? 42 : 78;
      if (
        !Number.isFinite(start) ||
        start % 300000 ||
        day.time.slice(0, 10).replace(/-/g, "") !== refDate ||
        ny.format(start) !== "09:30:00" ||
        start + n * 300000 > now
      )
        throw Error("Invalid session start or incomplete session");
      const five = data.slice(cursor, cursor + n);
      cursor += n;
      if (
        five.length !== n ||
        five.some(
          (b, j) => b.time !== new Date(start + j * 300000).toISOString(),
        )
      )
        throw Error("Missing or off-grid bar");
      const fifteen: Candle[] = [];
      for (let j = 0; j < n; j += 3) {
        const a = five.slice(j, j + 3);
        fifteen.push({
          time: a[0].time,
          open: a[0].open,
          high: Math.max(...a.map((b) => b.high)),
          low: Math.min(...a.map((b) => b.low)),
          close: a[2].close,
          volume: a.reduce((v, b) => v + (b.volume ?? 0), 0),
        });
      }
      return { refDate, five, fifteen };
    },
  );
  if (cursor !== data.length) throw Error("Unexpected bars");
  for (const frame of ["5m", "15m"] as const) {
    const series = frame === "5m" ? data : days.flatMap((d) => d.fifteen);
    const result = inspectSeries(series, [], schedule, frame, now);
    if (
      result.bars !== series.length ||
      result.invalid ||
      result.gaps ||
      result.missing ||
      result.sessionsChecked !== 90
    )
      throw Error("History validation failed: " + frame);
  }
  return days;
}
