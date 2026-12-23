import { aggregate, validateMinutes } from "../src/lib/research/v2-data";
import {
  grid,
  planLong,
  simulate,
  stats,
  type Variant,
} from "../src/lib/research/ghost-v2";
import type { Candle } from "../src/lib/ibkr/market-types";
const v: Variant = { minutes: 5, expiry: 30, ratio: 2, target: "liquidity" };
const session = {
  refDate: "20261218",
  startDateTime: "20261218-09:30:00",
  endDateTime: "20261218-16:00:00",
};
function day(d: number): Candle[] {
  return Array.from({ length: 390 }, (_, i) => ({
    time: new Date(Date.UTC(2026, 11, d, 14, 30 + i)).toISOString(),
    open: 100.5,
    high: 101,
    low: 100,
    close: 100.5,
    volume: 2,
  }));
}
function fixture() {
  const a = day(17),
    b = day(18);
  a[75].high = 104;
  a[90].low = 94;
  a[150].high = 110;
  a[180].low = 95;
  a[360].low = 99.9;
  a[375].high = 101.2;
  b[0].low = 99.8;
  b[9].high = 101.4;
  b[9].close = 101.3;
  b[10].open = 101.3;
  b[10].high = 111;
  return [a, b];
}
test("exact minute coverage, completed intervals and shortened sessions", () => {
  const a = day(18),
    now = Date.parse(a[389].time) + 60000;
  validateMinutes(session, a, now);
  validateMinutes(
    { ...session, endDateTime: "20261218-13:00:00" },
    a.slice(0, 210),
    now,
  );
  expect(() => validateMinutes(session, a, now - 1)).toThrow();
  expect(aggregate(a, 15)).toHaveLength(26);
  expect(aggregate(a, 5)[0].volume).toBe(10);
  expect(() => aggregate(a.slice(1), 5)).toThrow();
  a[2].time = a[1].time;
  expect(() => validateMinutes(session, a, now)).toThrow();
});
test("predefined grid, mandatory stop, cash, net risk and reward", () => {
  expect(new Set(grid.map((x) => JSON.stringify(x))).size).toBe(36);
  expect(planLong(v, 10000, 10000, 100, 101, 110)).toBe("invalidStop");
  expect(planLong(v, 10000, 10000, 100, 99)).toBe("missingTarget");
  expect(planLong(v, 10000, 10000, 100, 99, 102)).toBe("rewardRisk");
  expect(planLong(v, 10000, 10000, 2000, 1999, 2020)).toBe("sizing");
  expect(planLong(v, 9900, 10000, 100, 99, 110)).toBe("risk");
  expect(planLong(v, 10000, 10000, 100, 90, 150)).toBe("risk");
  for (const ratio of [1.5, 2, 3] as const) {
    const p = planLong({ ...v, ratio, target: "fixed" }, 10000, 10000, 100, 99);
    if (typeof p === "string") throw Error(p);
    expect(p.loss).toBeLessThanOrEqual(50);
    expect(p.gain).toBeGreaterThanOrEqual(p.loss * ratio);
  }
});
test("synthetic next-open timing, no future dependence, gaps and invalidation", () => {
  const days = fixture();
  const r = simulate(v, days);
  expect(r.fills[0]).toMatchObject({
    entryAt: days[1][10].time,
    reason: "target",
    stop: 99.78,
  });
  expect(r.metrics.status).toBe("inconclusive");
  days[1][300].high = 999;
  expect(simulate(v, days).fills[0]).toEqual(r.fills[0]);
  days[1][10].open = 101.31;
  expect(simulate(v, days).counts.missed).toBe(1);
  days[1][10].open = 101.3;
  days[1][10].high = 102;
  days[1][11].open = 80;
  days[1][11].low = 80;
  const gap = simulate(v, days);
  expect(gap.counts.breaches).toBe(1);
  expect(gap.counts.dailyHalts).toBe(1);
  expect(gap.fills[0].reason).toBe("gap stop");
  days[1][8].low = 99.8;
  expect(simulate(v, days).counts.structure).toBe(1);
  expect(simulate(v, days).fills).toHaveLength(0);
});
test("no partial higher confirmation or premature fills", () => {
  const days = fixture();
  days[1][10].high = 102;
  expect(simulate({ ...v, minutes: 15, expiry: 15 }, days).counts.expiry).toBe(
    1,
  );
  days[1][6].close = 101.3;
  days[1][6].high = 101.4;
  expect(simulate({ ...v, minutes: 1 }, days).fills[0].entryAt).toBe(
    days[1][7].time,
  );
  expect(stats([])).toMatchObject({
    winRate: null,
    profitFactor: null,
    winWilson95: null,
    expectancyDKK: null,
    status: "inconclusive",
  });
});
