import { z } from "zod";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { facts, response } from "../../../scripts/market-packet";
import { estimateUsd, UsageSchema } from "../grok/usage";

export const root = ".local/market-audit/";
export const read = (key: string) =>
  JSON.parse(readFileSync(root + key + ".json", "utf8"));
export const concepts = [
  "Directional bias",
  "Internal liquidity",
  "External liquidity",
  "Liquidity sweeps",
  "Market structure shift",
  "Break of structure",
  "FVG",
  "IFVG",
  "SMT divergence",
  "Equilibrium",
  "Continuation setup",
  "Entry confirmation",
  "Stop placement",
  "Profit target",
  "Invalidation",
  "BUY, SELL or HOLD",
  "Uncertainty",
] as const;
const grade = z.strictObject({
  score: z.union([z.literal(0), z.literal(1), z.literal(2), z.null()]),
  reason: z.string().trim().min(1),
});
export const judgment = z.strictObject({
  review: z.string(),
  id: z.string(),
  scores: z.record(z.enum(concepts), grade),
  citations: z.array(
    z.strictObject({
      supported: z.boolean(),
      reason: z.string().trim().min(1),
    }),
  ),
  findings: z.array(
    z.strictObject({
      category: z.enum([
        "AI-only insight",
        "AI error",
        "Definition error",
        "Missing concept",
        "False opportunity",
        "Critical risk",
        "Future leakage",
        "Invented data",
        "Defensible alternative",
      ]),
      reason: z.string().trim().min(1),
    }),
  ),
});
export function fingerprint() {
  const hash = createHash("sha256");
  for (const path of [
    "docs/market-audit-rubric.md",
    "scripts/market-packet.ts",
    "scripts/market-assess.ts",
    "scripts/market-attempt.ts",
    "scripts/market-score.ts",
    "scripts/market-oracle.py",
    "scripts/market-prepare.ts",
    "src/lib/learning/market-assessment.ts",
    "src/lib/grok/usage.ts",
    "src/lib/grok/client.ts",
    ...["cases", "sources", "verified", "references"].map(
      (k) => root + k + ".json",
    ),
  ])
    hash.update(readFileSync(path));
  return hash.digest("hex");
}
export function cost(usage: unknown) {
  if (!usage) return null;
  const u = UsageSchema.parse(usage);
  return u.cost_in_usd_ticks === undefined
    ? estimateUsd(
        "grok-4.3",
        u.prompt_tokens,
        u.completion_tokens,
        u.prompt_tokens_details?.cached_tokens ?? 0,
      )
    : u.cost_in_usd_ticks / 1e10;
}
export const reserve = 0.01792;
export function canDispatch(count: number, spent: number, held: number) {
  return (
    count < 100 && spent >= 0 && held >= 0 && spent + held + reserve <= 1.8
  );
}
export function same(a: unknown, b: unknown): boolean {
  if (typeof a === "number" && typeof b === "number")
    return Math.abs(a - b) <= 1e-5;
  if (Array.isArray(a) && Array.isArray(b)) {
    const left = [...b];
    return (
      a.length === b.length &&
      a.every((x) => {
        const i = left.findIndex((y) => same(x, y));
        if (i < 0) return false;
        left.splice(i, 1);
        return true;
      })
    );
  }
  if (a && b && typeof a === "object" && typeof b === "object")
    return Object.entries(a).every(([k, v]) =>
      same(v, (b as Record<string, unknown>)[k]),
    );
  return a === b;
}
export function budget() {
  let spent = 0,
    held = 0,
    count = 0,
    estimated = 0;
  for (const file of readdirSync(root).filter((n) =>
    /^M\d{3}\.claim$/.test(n),
  )) {
    count++;
    const receipt = file.slice(0, 4) + "-receipt";
    const usage = existsSync(root + receipt + ".json")
      ? read(receipt).usage
      : null;
    const amount = cost(usage);
    if (amount === null) held += reserve;
    else {
      spent += amount;
      if (usage.cost_in_usd_ticks === undefined) estimated++;
    }
  }
  return { spent, held, count, estimated };
}
export function report() {
  const review = fingerprint();
  const approved =
    existsSync(root + "authorization.json") &&
    read("authorization").review === review &&
    read("authorization").rubricApproved === true &&
    read("authorization").authenticationOnly === true;
  const refs: Record<string, string> = read("sources");
  const progress = existsSync(root + "progress.json") ? read("progress") : null;
  const rows = read("verified") as {
    id: string;
    group: string;
    observed: z.infer<typeof facts>;
  }[];
  const results = rows.map(({ id, group, observed }) => {
    if (!approved || !existsSync(root + id + ".json")) return { id, group };
    const record = read(id);
    if (
      record.review !== review ||
      readFileSync(root + id + ".claim", "utf8") !== review
    )
      throw Error("Review mismatch");
    const a = response.parse(record.answer);
    const checks = Object.entries(observed).map(([field, target]) => {
      const value = a.observations[field as keyof typeof observed];
      const event = typeof target !== "number";
      const positive = (x: unknown) =>
        Array.isArray(x) ? x.length > 0 : x !== false && x !== "none";
      return {
        field,
        pass: same(target, value),
        positive: event && positive(target),
        falsePositive: event && !positive(target) && positive(value),
      };
    });
    const citations = a.citations.map(
      (c) =>
        Object.hasOwnProperty.call(refs, c.ref) &&
        c.quote.trim().length > 0 &&
        refs[c.ref].includes(c.quote),
    );
    const human = existsSync(root + id + "-judgment.json")
      ? judgment.parse(read(id + "-judgment"))
      : null;
    if (
      human &&
      (human.review !== review ||
        human.id !== id ||
        human.citations.length !== citations.length ||
        !existsSync(root + id + "-blind.json"))
    )
      throw Error("Review record mismatch");
    return { id, group, checks, citations, human, action: a.action };
  });
  return {
    approved,
    review,
    state: approved
      ? progress?.state ?? "Awaiting worker"
      : "Manual review pending",
    wake: approved ? progress?.wake : null,
    ...budget(),
    results,
    concepts,
  };
}
