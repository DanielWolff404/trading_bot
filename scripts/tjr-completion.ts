import { loadEnvConfig } from "@next/env";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import {
  citationTimes,
  transcriptStamp,
  videoTime,
} from "../src/lib/learning/timestamps";
import { sectionSchema, collectionId } from "../src/lib/learning/types";
import { draftName, gaps } from "../src/lib/learning/tjr";
loadEnvConfig(process.cwd(), true);
const S = "TJR's Strategy Explained",
  R = "Risk Management & Psychology",
  T = "Time Theory Explained";
const proposals: [
  keyof typeof gaps,
  string,
  string,
  [string, number, number][],
][] = [
  [
    "Daily bias",
    "Hourly downtrend with lower liquidity draws supports the bearish example.",
    "Require lower highs and lows and unopposed downside draws. HOLD on conflict. Swing selection and competing horizons remain open.",
    [["How To Find Daily Bias", 141, 155]],
  ],
  [
    "Setup",
    "A significant high or low is crossed, then a lower timeframe change via BOS or inverse FVG, then continuation via equilibrium or FVG. The lesson allows discretion.",
    "Require strictly ordered events for the short branch. No universal SMT gate inferred. Significance and event detection remain open.",
    [
      [S, 2152, 2196],
      [S, 765, 765],
      ["Advanced Liquidity Concepts", 3209, 3209],
    ],
  ],
  [
    "Entry",
    "Touch alone is insufficient. A following bearish five-minute close is one option. Another uses a one-minute reversal. The example enters on inversion.",
    "Model only the five-minute continuation with one-minute up structure then close strictly below the recent low. Reference price only. Fill timing and expiry remain open.",
    [
      [S, 1957, 1965],
      [S, 1982, 1999],
      [S, 2050, 2066],
      [S, 2108, 2108],
      ["Break of Structure Explained", 281, 290],
    ],
  ],
  [
    "Stop",
    "The short example places protection above chart highs.",
    "Use a manually identified high plus a positive buffer in ticks. Anchor selection, buffer and gap fills need review.",
    [[S, 2113, 2113]],
  ],
  [
    "Exit",
    "The example targets London, possible Asia and hourly lows with multiple targets.",
    "Require one preselected lower draw. Flag touches only. Ranking, partial exits, time exits and ambiguous bars need review.",
    [
      [S, 2118, 2127],
      [S, 2431, 2431],
    ],
  ],
  [
    "Invalidation",
    "A close through the gap invalidates that zone. Other gaps may remain viable.",
    "Check strict boundary closes. Reject ambiguous zones and invalid setups. Zone lifecycle and post-entry response remain open.",
    [
      ["Fair Value Gaps Explained", 1077, 1084],
      ["Fair Value Gaps Explained", 1236, 1251],
      ["Inverse Fair Value Gaps Explained", 715, 715],
    ],
  ],
  [
    "No trade",
    "Preferred 09:50–10:10 allows exceptions. He stops looking by 10:30.",
    "Use a supplied eligible session and exclude 10:30 New York onward. Opening boundary, holiday and news filters need review.",
    [
      [T, 317, 333],
      [T, 568, 577],
    ],
  ],
  [
    "Risk",
    "He moved away from fixed 1% risk toward contract counts and describes halving for unusually wide stops or concerning news.",
    "Require supplied base units and flags. Halve once, round down and reject excess nominal risk. Thresholds, tick economics, stock conversion and exposure controls remain open.",
    [
      [R, 627, 659],
      [R, 844, 867],
      [R, 875, 884],
    ],
  ],
];
async function main() {
  const { tjrDraft } = await import("../src/lib/learning/tjr-store");
  const { db } = await import("../src/lib/learning/db");
  const { saved } = await tjrDraft();
  const risk = await db.researchRisk.findUniqueOrThrow({ where: { id: 1 } });
  if (
    process.env.TRADING_MODE !== "paper" ||
    process.env.ENABLE_ORDERS !== "false" ||
    (risk.settings as { killed: boolean }).killed !== true ||
    !saved ||
    saved.name !== draftName ||
    saved.activatedAt ||
    saved.archivedAt ||
    !saved.ruleSnapshot
  )
    throw Error("Unsafe state");
  const sources = (
    await db.learningSource.findMany({
      where: { collectionId },
      select: {
        id: true,
        title: true,
        sections: true,
        url: true,
        findings: { select: { statement: true, quotation: true, id: true } },
      },
    })
  )
    .map((s) => ({ ...s, sections: sectionSchema.array().parse(s.sections) }))
    .filter((s) => s.sections.length);
  const analyses = await db.learningAnalysis.findMany({
    where: { sourceId: { in: sources.map((s) => s.id) } },
    select: { sourceId: true, start: true, end: true },
  });
  const covered = new Set(
    analyses
      .filter((a) => a.end === a.start + 1)
      .map((a) => a.sourceId + "/" + a.start),
  );
  const terms =
    /bias|liquidity|sweep|structure|entry|enter|gap|stop|target|exit|invalid|session|news|risk|contract|profit|trade/i;
  const findings = sources.flatMap((s) => s.findings);
  if (
    sources.length !== 16 ||
    findings.length !== 507 ||
    analyses.length !== 2623 ||
    sources.some((s) => s.sections.some((_, i) => !covered.has(s.id + "/" + i)))
  )
    throw Error("Coverage changed");
  console.log(
    "Matching sections and findings",
    sources.flatMap((s) => s.sections).filter((x) => terms.test(x.text)).length,
    findings.filter((f) => terms.test(f.statement + " " + f.quotation)).length,
  );
  const decisions = proposals.map(
    ([area, documented, interpretation, refs]) => ({
      area,
      documented,
      interpretation,
      evidence: refs.map(([lesson, start, end]) => {
        const s = sources.find(
          (s) =>
            s.title
              .replace("Path to Profitability: ", "")
              .replace(" (Path to Profitability)", "") === lesson,
        )!;
        // Structured captions carry authoritative times. A spoken clock time
        // at the start of a caption can otherwise look like a transcript stamp.
        const timed = s.sections.some(
          (section) =>
            section.seconds === start &&
            section.locator.startsWith("Transcript "),
        );
        const lines = timed
          ? s.sections.map((section) => ({
              seconds: section.seconds,
              rest: section.text,
            }))
          : s.sections.flatMap((section) =>
              section.text
                .split("\n")
                .map(
                  (line) =>
                    transcriptStamp(line) ?? {
                      seconds: section.seconds,
                      rest: line,
                    },
                ),
            );
        const excerpt = lines.filter(
          (x) => x.seconds !== null && x.seconds >= start && x.seconds <= end,
        );
        const quotation = excerpt.map((x) => x.rest.trim()).join(" ");
        if (
          excerpt[0]?.seconds !== start ||
          excerpt.at(-1)?.seconds !== end ||
          !quotation ||
          (!timed && citationTimes(s.sections)(quotation) !== start)
        )
          throw Error(lesson + " " + start + " " + quotation.slice(0, 60));
        return { title: s.title, url: s.url, seconds: start, quotation };
      }),
    }),
  );
  const file = "src/lib/learning/tjr-candidate.ts";
  const completion = {
    status: "manual review required",
    file,
    sha256: createHash("sha256").update(readFileSync(file)).digest("hex"),
    decisions,
  };
  const snapshot = saved.ruleSnapshot as Record<string, unknown>;
  if (process.argv.includes("--save")) {
    if (snapshot.completion) throw Error("Existing completion preserved");
    const result = await db.learningStrategy.updateMany({
      where: {
        id: saved.id,
        archivedAt: null,
        activatedAt: null,
        ruleSnapshot: { equals: saved.ruleSnapshot },
      },
      data: {
        ruleSnapshot: JSON.parse(JSON.stringify({ ...snapshot, completion })),
      },
    });
    if (result.count !== 1) throw Error("Concurrent change");
    const after = await db.learningStrategy.findUniqueOrThrow({
      where: { id: saved.id },
    });
    const { completion: stored, ...rest } = after.ruleSnapshot as Record<
      string,
      unknown
    >;
    const canonical = (x: unknown) =>
      JSON.stringify(x, (_, v) =>
        v && typeof v === "object" && !Array.isArray(v)
          ? Object.fromEntries(
              Object.entries(v).sort(([a], [b]) => a.localeCompare(b)),
            )
          : v,
      );
    if (
      canonical(stored) !== canonical(completion) ||
      canonical(rest) !== canonical(snapshot) ||
      canonical(after.ruleVersions) !== canonical(saved.ruleVersions)
    )
      throw Error("Readback mismatch");
    console.log("Saved and verified", after.name);
  }
  writeFileSync(
    "docs/tjr-completion-evidence.md",
    "# TJR completion review\n\nAll interpretations require manual approval. Times identify the first caption.\n" +
      decisions
        .map(
          (d) =>
            "\n## " +
            d.area +
            "\n\n" +
            d.documented +
            "\n\n**Candidate interpretation** " +
            d.interpretation +
            "\n\n" +
            d.evidence
              .map(
                (e) =>
                  "- " +
                  e.title +
                  " " +
                  videoTime(e.seconds) +
                  " — “" +
                  e.quotation +
                  "”",
              )
              .join("\n") +
            "\n",
        )
        .join(""),
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
