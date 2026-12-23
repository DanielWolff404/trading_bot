import type { Candle, HistoricalSession } from "../ibkr/market-types";
export const universe = {
  SPY: 756733,
  QQQ: 320227571,
  AAPL: 265598,
  NVDA: 4815747,
  MSFT: 272093,
  TSLA: 76792991,
};
export const symbols = Object.keys(universe) as (keyof typeof universe)[];
const ny = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
export function validateMinutes(
  session: HistoricalSession,
  data: Candle[],
  now: number,
) {
  const { refDate: d, startDateTime, endDateTime } = session;
  const start = Date.parse(data[0]?.time);
  if (
    !Number.isFinite(start) ||
    start % 60000 ||
    ny.format(start) !== "09:30:00" ||
    data[0].time.slice(0, 10).replace(/-/g, "") !== d ||
    startDateTime !== d + "-09:30:00" ||
    ![d + "-13:00:00", d + "-16:00:00"].includes(endDateTime) ||
    data.length !== (endDateTime.endsWith("13:00:00") ? 210 : 390) ||
    start + data.length * 60000 > now
  )
    throw Error("Session coverage " + d + " bars " + data.length);
  data.forEach((b, i) => {
    if (
      b.time !== new Date(start + 60000 * i).toISOString() ||
      ![b.open, b.high, b.low, b.close, b.volume].every(Number.isFinite) ||
      b.volume === null ||
      b.volume < 0 ||
      b.low <= 0 ||
      b.low > Math.min(b.open, b.close) ||
      b.high < Math.max(b.open, b.close)
    )
      throw Error("Invalid minute " + d + " " + i);
  });
}
export function aggregate(data: Candle[], n: 1 | 5 | 15) {
  if (data.length % n) throw Error("Partial interval");
  const rows: Candle[] = [];
  for (let i = 0; i < data.length; i += n) {
    const a = data.slice(i, i + n);
    rows.push({
      time: a[0].time,
      open: a[0].open,
      close: a[n - 1].close,
      high: Math.max(...a.map((b) => b.high)),
      low: Math.min(...a.map((b) => b.low)),
      volume: a.reduce((s, b) => s + b.volume!, 0),
    });
  }
  return rows;
}
