import { readFileSync } from "node:fs";
import { db } from "../src/lib/learning/db";
import { collectionId, type Section } from "../src/lib/learning/types";
import { citationTimes } from "../src/lib/learning/timestamps";
import { retrieveKnowledge } from "../src/lib/learning/knowledge";
import {
  topicSchema,
  evidenceStatus,
} from "../src/lib/learning/knowledge-evidence";

async function audit() {
  const sources = await db.learningSource.findMany({
    where: { collectionId, status: "studied" },
    include: { sectionLogs: true, findings: true },
    orderBy: { createdAt: "asc" },
  });
  const reviews = readFileSync("scripts/tjr-relation-reviews.tsv", "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  const pairs = new Set<string>();
  const statements = new Set<string>();
  const counts: Record<string, number> = {};
  function count(key: string) {
    counts[key] = (counts[key] ?? 0) + 1;
  }
  for (const s of sources) {
    const sections = s.sections as Section[];
    const analyses = await db.learningAnalysis.findMany({
      where: { sourceId: s.id },
      orderBy: { start: "asc" },
    });
    const logs = new Set(
      s.sectionLogs
        .filter((l) => l.status === "completed")
        .map((l) => l.section),
    );
    if (
      !sections.length ||
      s.cursor !== sections.length ||
      analyses.length !== sections.length ||
      sections.some(
        (v, i) =>
          !v.text.trim() ||
          analyses[i].start !== i ||
          analyses[i].end !== i + 1 ||
          !Array.isArray(analyses[i].findings),
      )
    )
      throw Error(s.title);
    const time = citationTimes(sections);
    const missing = sections.flatMap((_, i) =>
      logs.has(i + 1) ? [] : [i + 1],
    );
    const extracted = analyses.flatMap(
      (a) => a.findings as { statement: string }[],
    );
    console.log(
      s.title,
      sections.length,
      logs.size,
      extracted.length,
      s.findings.length,
      missing,
    );
    for (const a of analyses)
      if (!(a.findings as unknown[]).length) count("emptyAnalyses");
    for (const f of s.findings) {
      count(evidenceStatus(f));
      if (statements.has(f.statement.trim().toLowerCase()))
        count("repeatStatement");
      statements.add(f.statement.trim().toLowerCase());
      if (!extracted.some((x) => x.statement === f.statement))
        count("outsideCheckpointStatements");
      if (!f.quotation.trim()) count("blank");
      if (f.seconds === null) count("noOriginalStamp");
      const c =
        (
          f.educationalReview as {
            citation?: { quotation: string; seconds: number };
          } | null
        )?.citation ?? f;
      const actual = time(c.quotation);
      if (actual === null || actual !== c.seconds)
        count("citationCheck:" + evidenceStatus(f));
      for (const r of (f.relations ?? []) as {
        kind: string;
        findingId: string;
      }[]) {
        if (r.kind === "related") continue;
        const pair = [f.id, r.findingId].sort().join("/");
        if (pairs.has(pair)) continue;
        pairs.add(pair);
        const row = reviews.find(
          ([k, a, b]) => k === r.kind && [a, b].sort().join("/") === pair,
        );
        count(r.kind + " " + (row?.[3] ?? "unreviewed"));
      }
    }
  }
  console.log(counts);
  const hits = new Set<string>();
  for (const topic of topicSchema.options) {
    const found = await retrieveKnowledge([topic], [], 1000);
    console.log(topic, found.length);
    found.forEach((f) => hits.add(f.id));
  }
  console.log("unique retrieved", hits.size);
}
audit().finally(() => db.$disconnect());
