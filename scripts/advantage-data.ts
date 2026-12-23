import { archive } from "./economic-data";
import { pivots } from "../src/lib/research/intelligence/observe";
import { draw } from "../src/lib/research/economics";
import { efficiency } from "../src/lib/research/intelligence/prediction";
import { mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const prev = new Map<string, number>(),
  rows = [];
for (const [day, { series, n }] of archive().entries()) {
  for (const { symbol, bars } of series) {
    for (let i = 30; i + 30 <= n; i += 30) {
      const b = bars.slice(0, i),
        last = b[i - 1],
        c = last.close,
        cutoff = Date.parse(last.time) + 60000;
      const id = createHash("sha256")
        .update(symbol + "|" + cutoff)
        .digest("hex")
        .slice(0, 20);
      const high = draw(b, c, prev.get(symbol))?.price;
      const low = pivots(b)
        .filter((x) => x.kind === "low" && x.price < c)
        .at(-1)?.price;
      const trailing = b.slice(-20);
      const vol =
        (Math.sqrt(
          trailing.reduce(
            (v, x, j) => v + (x.close - b[i - 21 + j].close) ** 2,
            0,
          ) / 20,
        ) *
          10000) /
        c;
      rows.push({
        id,
        day,
        symbol,
        i,
        c,
        high,
        low,
        vol,
        regime: efficiency(b[i - 21].close, trailing),
        up: high ? ((high - c) * 10000) / c : null,
        down: low ? ((c - low) * 10000) / c : null,
      });
    }
    prev.set(symbol, Math.max(...bars.map((x) => x.high)));
  }
}
mkdirSync(".local/advantage", { recursive: true });
writeFileSync(".local/advantage/features.json", JSON.stringify(rows));
