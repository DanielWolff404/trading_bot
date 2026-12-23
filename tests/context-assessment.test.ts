/** @jest-environment node */
import { packets, sha } from "../scripts/context-packet";
import { fits } from "../scripts/context-worker";
import { readFileSync } from "node:fs";
test("120 distinct, frozen, anonymized requests and local digest binding", () => {
  const all = packets();
  expect(all.length).toBe(120);
  expect(sha(all.map((x) => x.body).join("\n"))).toBe(
    "1952d3cef0b5b9d107955e695e64b5cfc6edf01a27ab40ac0bbaf90a268e727f",
  );
  const original = readFileSync(".local/prediction/blind.ndjson", "utf8")
    .trim()
    .split("\n");
  all.forEach(({ body, digest, input }, i) => {
    const packet = JSON.parse(original[i]);
    expect(digest).toBe(packet.digest);
    expect(body).not.toContain(packet.context.id);
    expect(body).not.toContain(packet.evidence[0].id);
    expect(body).not.toContain(digest);
    expect(body).not.toMatch(
      /2026-|pair-key|forward_return|actual_outcome|\b(SPY|QQQ|AAPL|TSLA|MSFT|NVDA)\b/,
    );
    expect(Buffer.byteLength(body) + 1024).toBeLessThanOrEqual(input);
  });
  const r = {
    support: "a",
    conflict: "b",
    uncertainty: "c",
    probabilities: [0.1, 0.2, 0.7],
    citations: ["E2"],
  };
  const decode = (v: unknown) => all[0].decode(JSON.stringify(v));
  expect(decode(r).citations).toEqual([JSON.parse(original[0]).evidence[1].id]);
  for (const change of [
    { support: "" },
    { conflict: "" },
    { citations: ["E99"] },
    { probabilities: [1, 1, 1] },
  ])
    expect(() => decode({ ...r, ...change })).toThrow();
});
test("reserve before crossing the authorized total", () => {
  expect(fits(1.39, 0.01)).toBe(true);
  expect(fits(1.3900000001, 0.01)).toBe(false);
});
