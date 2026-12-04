import { z } from "zod";
import { timeframes } from "../ibkr/market-types";

export class LearningError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export const collectionId = "tjr-path-to-profitability";
export const collectionName = "TJR Path to Profitability";
export const concepts = [
  "Liquidity", "Liquidity Sweeps", "Break of Structure (BOS)", "Fair Value Gaps (FVG)",
  "Inverse Fair Value Gaps (IFVG)", "SMT Divergence", "Equilibrium", "Daily Bias",
  "Time Theory", "Risk Management", "Trading Psychology",
];
export const categories = [
  "concept", "strategy", "entry", "exit", "structure", "timeframe", "risk", "invalidation", "example", "ambiguity",
  "liquidity", "fair_value_gap", "order_block", "psychology", "key_learning_point",
] as const;
export const events = [
  "bullishBOS", "bearishBOS", "bullishFVG", "bearishFVG", "bullishIFVG", "bearishIFVG",
  "sweptHigh", "sweptLow", "aboveEquilibrium", "belowEquilibrium", "bullishBias", "bearishBias", "bullishSMT", "bearishSMT",
] as const;

export const conditionSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("event"), timeframe: z.enum(timeframes), event: z.enum(events),
    direction: z.enum(["BUY", "SELL"]).optional(),
    lookback: z.number().int().min(3).max(100),
  }),
  z.strictObject({ kind: z.literal("stop"), percent: z.number().gt(0).lte(25) }),
]);

export const sectionSchema = z.object({
  locator: z.string(), seconds: z.number().int().nonnegative().nullable(), text: z.string(),
});
export type Section = z.infer<typeof sectionSchema>;
export type Condition = z.infer<typeof conditionSchema>;
export type Direction = "BUY" | "SELL";

export const reviewSchema = z.strictObject({
  id: z.string().cuid(), revision: z.number().int().nonnegative(), reviewedText: z.string().trim().min(1).max(1000),
  approval: z.enum(["draft", "approved", "rejected"]), condition: conditionSchema.nullable(),
});

export const costsSchema = z.strictObject({
  commission: z.number().gt(0).max(100), spreadBps: z.number().gt(0).max(500),
  slippageBps: z.number().gt(0).max(500),
});

export function allowedCondition(category: string, condition: Condition | null) {
  if (condition?.kind === "stop") return category === "risk";
  if (!condition) return true;
  return category === "entry" ? Boolean(condition.direction) :
    ["exit", "invalidation"].includes(category) && !condition.direction;
}

export const selectionBatchSize = 400;
