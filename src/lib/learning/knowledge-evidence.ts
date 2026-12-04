import { z } from "zod";

export const topicAliases = {
  "Market Structure": /\b(market structure|higher highs?|lower lows?|higher lows?|lower highs?)\b/,
  Liquidity: /\bliquidity\b/,
  "Liquidity Sweeps": /\b(sweeps?|swept)\b/,
  "Fair Value Gaps": /\b(fair value gaps?|fvg)\b/,
  "Inverse Fair Value Gaps": /\b(inverse fair value gaps?|ifvg|inversion)\b/,
  "Break of Structure": /\b(break(?:s|ing)? of structure|bos|structural break)\b/,
  Equilibrium: /\b(equilibrium|discounted price|premium and discount)\b/,
  "SMT Divergence": /\b(smt|divergence)\b/,
  "Daily Bias": /\b(daily bias|higher timeframe bias)\b/,
  "Time Theory": /\b(time theory|entry period|entry window|new york time|session timing)\b/,
  Entry: /\b(entr(?:y|ies)|enter)\b/,
  Exit: /\b(exits?|take profits?|targets?)\b/,
  "Stop-loss placement": /\bstop loss\b/,
  "Risk Management": /\b(risk|stops?|stop loss|position sizing)\b/,
  "Trading Psychology": /\b(psychology|overtrading|discipline)\b/,
  "Complete TJR Strategy": /\b(complete tjr strategy|strategy explained)\b/,
};
export const topicSchema = z.enum(Object.keys(topicAliases) as [keyof typeof topicAliases, ...(keyof typeof topicAliases)[]]);
export const educationalReviewSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("verified"), statement: z.string().min(1), topics: topicSchema.array().min(1),
    citation: z.object({ quotation: z.string().min(1), seconds: z.number().int().nonnegative(), locator: z.string() }).optional() }),
  z.object({ status: z.literal("pending") }),
  z.object({ status: z.literal("rejected"), reason: z.string().min(1) }),
]);

export function matchingTopics(terms: string[]) {
  const topics = new Set<keyof typeof topicAliases>();
  for (const term of terms) {
    const normalized = term.toLowerCase().replace(/[-_]/g, " ").trim();
    const canonical = topicSchema.options.find((topic) => topic.toLowerCase().replace(/-/g, " ") === normalized);
    if (canonical) {
      topics.add(canonical);
      continue;
    }
    const gapTerms = normalized.replace(/\binverse fair value gaps?\b/g, "");
    for (const topic of topicSchema.options) {
      if (topicAliases[topic].test(topic === "Fair Value Gaps" ? gapTerms : normalized)) topics.add(topic);
    }
  }
  return [...topics];
}

export function evidenceStatus(finding: { educationalReview: unknown; provenance: string; verification: unknown }) {
  const review = educationalReviewSchema.safeParse(finding.educationalReview);
  if (review.success && review.data.status === "rejected") return "rejected";
  if (review.success && review.data.status === "pending") return "pending-review";
  const support = (finding.verification as { support?: string } | null)?.support;
  if (support === "unsupported") return "rejected";
  if (finding.provenance !== "source" || support === "inference") return "interpretation";
  if (review.success && review.data.status === "verified") return "verified";
  return finding.verification ? "pending-review" : "extracted";
}
