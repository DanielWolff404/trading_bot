import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { z } from "zod";

const run = "5fc9cd498403b54df6503862208ecacf5cf9f09b1bc51dde5c4af1270120853c";
const check =
  "26fe86d3df2970db7c8bb288ce1cdcf6cf794ab64d9a882dcdb270b83669b046";
function verified(path: string, hash: string) {
  const buf = readFileSync(".local/benchmark/" + path);
  if (createHash("sha256").update(buf).digest("hex") !== hash)
    throw Error("Benchmark integrity failure");
  return JSON.parse(buf.toString());
}
const n = z.number().finite();
const result = z.object({
  final: n,
  net: n,
  cagr: n,
  drawdown: n,
  costs: n,
  orders: n,
  held: n,
});
const summary = z.object({
  version: z.literal(
    "e2bb35f157e84ec74dfb7c61a37ae4b68f689bca61d88d35cbef6db999f465ac",
  ),
  protocol: z.literal(
    "964ce278f4d6f4efc7f684e690c9e1cf639e30a662a3c9aa3df4ff5b8a2cd747",
  ),
  start: z.literal("2017-08-03"),
  end: z.literal("2026-12-18"),
  sessions: z.literal(2358),
  events: z.literal(650),
  results: z
    .array(
      z.object({
        name: z.string().max(20),
        price: result,
        gross: result,
        stress: result,
      }),
    )
    .length(5),
});
export function benchmarkSummary() {
  try {
    const m = verified(run + "/manifest.json", run);
    const data = summary.parse(
      verified(run + "/summary.json", m.files["summary.json"]),
    );
    const comparisons = z
      .array(z.tuple([z.string(), z.string(), z.string(), n, n]))
      .length(120)
      .parse(verified(check + ".comparison.json", check));
    return {
      ...data,
      run,
      checks: comparisons.length,
      flags: comparisons
        .filter((x) => Math.abs(x[4]) > 10)
        .map(([s, , d]) => s + " " + d.slice(0, 4)),
    };
  } catch {
    return null;
  }
}
