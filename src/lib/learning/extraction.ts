import { z } from "zod";
import { GrokStructuredOutputError } from "../grok/client";
import { categories } from "./types";

export const findingSchema = z.strictObject({
  category: z.enum(categories),
  provenance: z.enum(["source", "interpretation"]),
  statement: z.string().min(1).max(240),
  excerpt: z.number().int().nonnegative(),
  relationships: z.array(z.strictObject({
    reference: z.number().int().min(0).max(7),
    kind: z.enum(["related", "duplicate", "contradiction"]),
  })).max(2),
});
const section = z.strictObject({
  section: z.number().int().positive(),
  findings: z.array(findingSchema).max(2),
});
export const extractionSchema = z.strictObject({ sections: z.array(section).max(5) });

const responseSchema = z.object({ sections: z.array(z.unknown()).max(5) });
const rowSchema = z.object({ section: section.shape.section, findings: z.array(z.unknown()).max(2).optional() });

export function decodeExtraction(value: unknown) {
  const result = responseSchema.safeParse(value);
  if (!result.success) throw new GrokStructuredOutputError("xAI returned no usable section results.", 502, "response_schema");
  return result.data.sections.flatMap((row) => {
    const parsed = rowSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

export function evidenceExcerpts(text: string) {
  return (text.match(/[\s\S]{1,200}(?:\s|$)|[\s\S]{1,200}/gu) ?? []).map((part) => part.trim());
}
