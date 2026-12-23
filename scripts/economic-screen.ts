import { archive } from "./economic-data";
import {
  candidate,
  screen,
  key,
  objective,
  scenarios,
  type Signal,
} from "../src/lib/research/economics";
import { writeFileSync, mkdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
const root = ".local/economics/";
mkdirSync(root + "screens", { recursive: true });
const raw: (Signal & { symbol: string; time: string; day: number })[] = [];
const previous = new Map<string, number>();
archive().forEach(({ series }, day) => {
  for (const { symbol, bars } of series) {
    for (let i = 21; i < bars.length; i++) {
      if (bars[i - 1].low <= bars[i - 3].high) continue;
      const signal = candidate(
        bars.slice(0, i),
        bars[i].open,
        previous.get(symbol),
      );
      if (signal) raw.push({ ...signal, time: bars[i].time, symbol, day });
    }
    previous.set(symbol, Math.max(...bars.map((b) => b.high)));
  }
});
assert.equal(raw.length, 11511);
writeFileSync(root + "signals.json", JSON.stringify(raw));
const summary = [];
for (const a of scenarios) {
  const records = raw.map((x) => screen(x, a));
  const csv = [
    "symbol,time,day,entry,stop,target,source,reason,shares,binding,netR,breakEven,risk,reward,stopCost,targetCost,riskUsed,capitalUsed,fractionalR",
  ];
  const fmt = (x: unknown) =>
    typeof x === "number" ? Number(x.toFixed(7)) : x;
  raw.forEach((s, i) => {
    const r = records[i];
    csv.push(
      [
        s.symbol,
        s.time,
        s.day + 1,
        s.price,
        s.stop,
        objective(s, a.kind),
        a.kind === "2R" ? "2R" : s.liquidity?.source,
        r.reason,
        r.q,
        r.binding,
        r.netR,
        r.breakEven,
        r.risk,
        r.reward,
        r.stopCost,
        r.targetCost,
        r.utilization,
        r.capitalUsed,
        r.fractionalR,
      ]
        .map(fmt)
        .join(","),
    );
  });
  writeFileSync(
    root + "screens/" + key(a) + ".csv.gz",
    gzipSync(csv.join("\n") + "\n", { level: 1 }),
  );
  for (const split of [0, 1, 2, 3]) {
    const rows = records.filter(
      (_, i) => !split || Math.floor(raw[i].day / 60) + 1 === split,
    );
    const positive = rows.filter((x) => x.reason === "positive");
    const count = (r: number) =>
      rows.filter((x) => (x.netR ?? -1) + 1e-10 >= r).length;
    const quantile = (arr: number[]) => {
      if (!arr.length) return null;
      arr.sort((x, y) => x - y);
      return (
        (arr[Math.floor((arr.length - 1) / 2)] +
          arr[Math.floor(arr.length / 2)]) /
        2
      );
    };
    const reason = (why: string) => rows.filter((x) => x.reason === why).length;
    const binds = (why: string) => rows.filter((x) => x.binding === why).length;
    summary.push({
      ...a,
      split,
      total: rows.length,
      lost: reason("lost break"),
      invalid: reason("invalid stop"),
      missing: reason("missing draw"),
      noShare: reason("no share"),
      costs: reason("costs"),
      positive: positive.length,
      R1: count(1),
      R15: count(1.5),
      R2: count(2),
      cash: binds("cash"),
      risk: binds("risk"),
      both: binds("both"),
      fractionalOnlyR1: rows.filter(
        (x) => (x.netR ?? -1) < 1 - 1e-10 && (x.fractionalR ?? -1) >= 1 - 1e-10,
      ).length,
      medianShares: quantile(positive.map((x) => x.q!)),
      medianR: quantile(positive.map((x) => x.netR!)),
      medianBE: quantile(positive.map((x) => x.breakEven!)),
      medianBudgetUsed: quantile(positive.map((x) => x.utilization!)),
    });
  }
}
writeFileSync(root + "screen.json", JSON.stringify(summary));
console.log(
  "Screened",
  raw.length,
  "signals across",
  scenarios.length,
  "scenarios",
);
