import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { z } from "zod";
export const model = "grok-4.3",
  maxOutput = 512;
export const sha = (v: string) => createHash("sha256").update(v).digest("hex");
export const freeze =
  "8a72839138781c2cbd0a743a7591be6d98b55b7c47333bbe3fabce25fec1bcda";
const levels = new Set(
  "close high low mid price target stop eq level".split(" "),
);
const relative = new Set(
  "cutoff known time asOf created touch filled inverted retest retired broken failed zone".split(
    " ",
  ),
);
type Packet = {
  digest: string;
  prompt: string;
  context: {
    id: string;
    symbol: string;
    peer: string;
    observations: { cutoff: number; close: number };
    target: number | null;
    stop: number | null;
  };
  evidence: { id: string; quotation: string }[];
};
function prepare({ digest, prompt, context, evidence }: Packet) {
  const { observations, target, stop } = context;
  const facts = JSON.stringify({ observations, target, stop }, (k, v) => {
    if (v === null) return null;
    if (relative.has(k) && typeof v !== "object") {
      const delta =
        ((typeof v === "string" ? Date.parse(v) : v) - observations.cutoff) /
        60000;
      assert(Number.isInteger(delta) && delta <= 0 && delta >= -390);
      return delta;
    }
    if (levels.has(k) && typeof v === "number")
      return Number(((100 * v) / observations.close).toFixed(6));
    if (typeof v === "number") assert(k === "index" || k === "width");
    return v;
  });
  const refs = evidence.map((_, i) => "E" + (i + 1));
  const schema = z.toJSONSchema(
    z.strictObject({
      probabilities: z.array(z.number()),
      support: z.string(),
      conflict: z.string(),
      uncertainty: z.string(),
      citations: z.array(z.enum(refs)),
    }),
  );
  delete schema.$schema;
  const body = JSON.stringify({
    model,
    reasoning_effort: "none",
    max_completion_tokens: maxOutput,
    messages: [
      {
        role: "system",
        content:
          prompt.replace("digest, ", "") +
          " Levels are rebased to close=100. Times are minutes relative to cutoff=0. Cite one or more E numbers from the supplied excerpts. Give exactly three nonnegative probabilities totaling 1. Keep each explanation under 45 words.",
      },
      {
        role: "user",
        content:
          JSON.stringify({
            excerpts: Object.fromEntries(
              evidence.map((x, i) => [refs[i], x.quotation]),
            ),
          }) +
          "\n" +
          facts,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "context_forecast", strict: true, schema },
    },
  });
  assert(!/\b(SPY|QQQ|AAPL|MSFT|NVDA|TSLA)\b|2026-\d\d-|\d{13}/.test(body));
  const input = Math.max(8192, Buffer.byteLength(body) + 1024);
  assert(input <= 20000);
  return {
    digest,
    body,
    input,
    decode(raw: string) {
      const text = z.string().trim().min(1);
      const value = z
        .strictObject({
          probabilities: z.array(z.number().min(0).max(1)).length(3),
          support: text,
          conflict: text,
          uncertainty: text,
          // An omitted reference is a recorded evidence failure, never a retry.
          citations: z.array(z.enum(refs)),
        })
        .parse(JSON.parse(raw));
      assert(
        Math.abs(value.probabilities.reduce((s, p) => s + p, 0) - 1) < 1e-6,
      );
      return {
        ...value,
        digest,
        citations: value.citations.map((id) => evidence[refs.indexOf(id)].id),
      };
    },
  };
}
export function packets() {
  const file = readFileSync(".local/prediction/blind.ndjson", "utf8");
  assert.equal(sha(file), freeze);
  const all = file
    .trim()
    .split("\n")
    .map((line) => prepare(JSON.parse(line)));
  assert(
    all.length === 120 &&
      new Set(all.map((p) => p.digest)).size === 120 &&
      new Set(all.map((p) => sha(p.body))).size === 120,
  );
  return all;
}
