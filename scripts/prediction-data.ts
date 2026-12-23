import { archive } from "./economic-data";
import {
  forecasts,
  horizons,
  outcome,
  snapshot,
  type Task,
} from "../src/lib/research/intelligence/prediction";
import type { Candle } from "../src/lib/ibkr/market-types";
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const root = ".local/prediction/";
mkdirSync(root, { recursive: true });
const previous = new Map<string, Candle[]>();
const rows = [],
  packets = [];
const hash = (x: string) => createHash("sha256").update(x).digest("hex");
for (const [day, { series, n, date }] of archive().entries()) {
  for (const [index, { symbol, bars }] of series.entries()) {
    const peer = series[symbol === "SPY" ? 1 : 0];
    let nextBreak = 30;
    for (let i = 30; i + 5 <= n; i += 5) {
      const cutoff = Date.parse(bars[i - 1].time) + 60000;
      const s = snapshot(
        bars.slice(0, i),
        peer.bars.slice(0, i),
        previous.get(symbol) ?? [],
        cutoff,
      );
      const tasks: [Task, number][] = [];
      for (const h of horizons)
        if ((i - 30) % h === 0 && i + h <= n)
          tasks.push([("dir" + h) as Task, h]);
      if (i >= nextBreak && s.side && i + 15 <= n) {
        tasks.push(["breakout", 15]);
        nextBreak = i + 15;
      }
      if ((i - 30) % 30 === 0 && i + 30 <= n) {
        tasks.push(["regime", 30]);
        if (s.target !== null) {
          tasks.push(["liquidity", 30]);
          if (s.stop !== null) tasks.push(["first", 30]);
        }
      }
      const id = hash(symbol + "|" + cutoff).slice(0, 20);
      if (day >= 60 && i === 60 && index === day % 6)
        packets.push({
          id,
          symbol,
          peer: peer.symbol,
          observations: s.obs,
          target: s.target,
          stop: s.stop,
        });
      for (const [task, h] of tasks) {
        const calls = forecasts(s, task);
        const result = outcome(task, s, bars.slice(i, i + h));
        rows.push(
          JSON.stringify({
            id,
            date,
            day,
            symbol,
            cutoff,
            h,
            task,
            ...calls,
            ...result,
          }),
        );
      }
    }
    previous.set(symbol, bars);
  }
  if (day % 30 === 29) console.log(day + 1, rows.length);
}
writeFileSync(root + "observations.ndjson", rows.join("\n") + "\n");
writeFileSync(root + "contexts.json", JSON.stringify(packets));
