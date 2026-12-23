// Independent local review. No provider or order calls.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
import { z } from "zod";
import {
  fingerprint,
  read,
  root,
  judgment,
  report,
} from "../src/lib/learning/market-assessment";
import { response } from "./market-packet";
const [mode, id, path] = process.argv.slice(2);
const review = fingerprint();
function record(key: string, data: unknown) {
  writeFileSync(root + key + ".json", JSON.stringify(data, null, 2), {
    flag: "wx",
    mode: 0o600,
  });
}
function main() {
  if (!mode) {
    console.log("Review", review, "No changes");
    return;
  }
  if (mode === "summary") {
    console.log(JSON.stringify(report(), null, 2));
    return;
  }
  assert(/^M(0[0-9][0-9]|100)$/.test(id) && id !== "M000");
  const scenario = read("cases").find((c: { id: string }) => c.id === id);
  if (mode === "packet") {
    console.log(
      JSON.stringify(
        { id, market: scenario.market, sources: read("sources") },
        null,
        2,
      ),
    );
    return;
  }
  const source = () => JSON.parse(readFileSync(path, "utf8"));
  if (mode === "blind") {
    const first = z
      .strictObject({
        interpretation: z.string().trim().min(1),
        alternatives: z.string().trim().min(1),
        evidence: z.string().trim().min(1),
      })
      .parse(source());
    record(id + "-blind", { id, review, first });
    return;
  }
  assert.equal(read(id + "-blind").review, review);
  assert(report().approved);
  const item = read(id);
  assert.equal(item.review, review);
  const answer = response.parse(item.answer);
  if (mode === "reveal") {
    console.log(
      JSON.stringify(
        {
          first: read(id + "-blind").first,
          answer,
          expected: scenario.expected,
          engine: read("verified").find((c: { id: string }) => c.id === id),
          sources: read("sources"),
        },
        null,
        2,
      ),
    );
    return;
  }
  assert(mode === "judge" && !existsSync(root + id + "-judgment.json"));
  const scored = judgment.parse({ ...source(), review, id });
  assert.equal(scored.citations.length, answer.citations.length);
  record(id + "-judgment", scored);
}
main();
