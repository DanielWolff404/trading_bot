import { boundary, cap, floor } from "./core";
export function valuation(
  days: string[],
  rates: { session: string; dkkPerUsd: number }[],
) {
  const byDate = new Map<string, number>();
  for (const r of rates) {
    if (r.session !== "2016-12-16") boundary(r.session);
    if (
      byDate.has(r.session) ||
      !Number.isFinite(r.dkkPerUsd) ||
      r.dkkPerUsd <= 0
    )
      throw Error("Invalid ECB rate");
    byDate.set(r.session, r.dkkPerUsd);
  }
  return days.map((session) => {
    boundary(session);
    for (let age = 1; age <= 7; age++) {
      const date = new Date(Date.parse(session) - age * 86400000)
        .toISOString()
        .slice(0, 10);
      if (byDate.has(date))
        return {
          session,
          date,
          age,
          dkkPerUsd: byDate.get(date)!,
          missingSameDay: !byDate.has(session),
        };
    }
    return {
      session,
      date: null,
      age: null,
      dkkPerUsd: null,
      missingSameDay: !byDate.has(session),
    };
  });
}
export function remaining(streams: { frame: string; from: string | null }[]) {
  const days: Record<string, number> = {
    "1d": 365.25,
    cal: 365.25,
    "4h": 91.31,
    "1h": 30.44,
    "15m": 7,
  };
  return streams.reduce(
    (sum, s) =>
      sum +
      Math.ceil(
        ((Date.parse(s.from ?? cap) - Date.parse(floor)) / 86400000 +
          (s.from ? 0 : 1)) /
          days[s.frame],
      ),
    0,
  );
}
