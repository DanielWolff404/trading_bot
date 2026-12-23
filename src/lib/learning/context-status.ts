import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";
import type { GrokUsage } from "../grok/usage";
const progress = z.object({
  state: z
    .enum([
      "Running",
      "Budget pause",
      "Rate pause",
      "Scoring",
      "Complete",
      "Safety or integrity pause",
      "Receipt or answer review required",
      "Spending limit",
      "Reconciliation required",
    ])
    .catch("Reconciliation required"),
  count: z.number().int().min(0).max(120).default(0),
  held: z.number().nonnegative().default(0),
  spent: z.number().nonnegative().default(0),
  updated: z.number(),
  wake: z.number().optional(),
});
const metric = z.object({
  model: z.enum([
    "random",
    "majority",
    "momentum",
    "geometry",
    "intelligence",
    "grok",
  ]),
  balanced_accuracy: z.number(),
  brier: z.number(),
  ece: z.number(),
  holm: z.number().nullable(),
  gain: z.number().nullable(),
  classes: z
    .array(
      z.object({
        precision: z.number().nullable(),
        recall: z.number(),
        fp: z.number(),
      }),
    )
    .length(3),
});
export function contextStatus(u: GrokUsage) {
  const root = ".local/context-run/";
  if (!existsSync(root + "progress.json")) return null;
  const p = progress.parse(
    JSON.parse(readFileSync(root + "progress.json", "utf8")),
  );
  const now = Date.now(),
    remaining = 120 - p.count;
  const active = ["Running", "Rate pause", "Budget pause", "Scoring"].includes(
    p.state,
  );
  const stale = active && now > Math.max(p.updated, p.wake ?? 0) + 150000;
  let eta = Math.max(now, p.wake ?? 0),
    available =
      eta >= Date.parse(u.resetsAt)
        ? 0.5
        : 0.5 - u.estimatedUsd - u.reservedUsd + p.held;
  const cost = p.count ? p.spent / p.count : 0.00825;
  for (let i = 0; i < remaining; i++) {
    if (available < 0.019) {
      eta = Date.parse(new Date(eta).toISOString().slice(0, 10)) + 86400000;
      available = 0.5;
    }
    available -= cost;
    eta += 14000;
  }
  const result =
    p.state === "Complete"
      ? z
          .array(metric)
          .length(6)
          .parse(JSON.parse(readFileSync(root + "result.json", "utf8")))
      : null;
  return {
    ...p,
    state: stale ? "Worker heartbeat overdue" : p.state,
    remaining,
    eta: active && !stale ? eta : null,
    result,
  };
}
