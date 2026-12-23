/** @jest-environment node */
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { workflow } from "../scripts/independent-review";
import { concepts } from "../src/lib/learning/market-assessment";
test("human blind commitment, identity, full rubric and exact citation gates", () => {
  const dir = mkdtempSync(tmpdir() + "/ghost-audit-") + "/";
  try {
    const session = () => workflow(dir, "fixture", "M001", [false]);
    writeFileSync(dir + "M001.json", "{}");
    const info = {
      human: true,
      reviewer: "Reviewer",
      alternatives: "range",
      interpretation: "mixed",
      evidence: "example",
    };
    const final = {
      reviewer: "Reviewer",
      human: true,
      checkedRisk: true,
      scores: Object.fromEntries(
        concepts.map((x) => [x, { score: null, reason: "missing evidence" }]),
      ),
      citations: [{ supported: false, reason: "quotation mismatch" }],
      findings: [],
    };
    expect(() => session().save(final)).toThrow();
    expect(() => session().save({ ...info, human: false })).toThrow();
    session().save(info);
    expect(session().first.interpretation).toBe("mixed");
    for (const patch of [
      { reviewer: "different" },
      { scores: {} },
      { citations: [] },
      { citations: [{ supported: true, reason: "wrong" }] },
      { checkedRisk: false },
    ]) {
      expect(() => session().save({ ...final, ...patch })).toThrow();
    }
    session().save(final);
    expect(session().done?.scores).toEqual(final.scores);
    expect(() => session().save(final)).toThrow();
    writeFileSync(dir + "M001.json", "changed");
    expect(session).toThrow();
  } finally {
    rmSync(dir, { recursive: true });
  }
});
