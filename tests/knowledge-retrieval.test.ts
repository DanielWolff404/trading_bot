import { evidenceStatus, matchingTopics } from "../src/lib/learning/knowledge-evidence";

test("canonical topics and aliases distinguish gaps from inversions", () => {
  expect(matchingTopics(["Inverse Fair Value Gaps", "IFVG"])).toEqual(["Inverse Fair Value Gaps"]);
  expect(matchingTopics(["fair_value_gap", "BOS"])).toEqual(["Fair Value Gaps", "Break of Structure"]);
  expect(matchingTopics(["Stop-loss placement"])).toEqual(["Stop-loss placement"]);
});

test("educational verification is independent of strategy approval and automated support", () => {
  const extracted = { provenance: "source", verification: null, educationalReview: null };
  const automated = { ...extracted, verification: { support: "direct" } };
  const verified = { ...extracted, approval: "draft",
    educationalReview: { status: "verified", statement: "Supported educational claim.", topics: ["Liquidity"] } };
  expect(evidenceStatus(extracted)).toBe("extracted");
  expect(evidenceStatus(automated)).toBe("pending-review");
  expect(evidenceStatus(verified)).toBe("verified");
  expect(evidenceStatus({ ...verified, provenance: "interpretation" })).toBe("interpretation");
  expect(evidenceStatus({ ...verified, verification: { support: "unsupported" } })).toBe("rejected");
});
