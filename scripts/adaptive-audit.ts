import { readFileSync, mkdirSync, writeFileSync, renameSync } from "node:fs";
import { db } from "../src/lib/learning/db";
import { collectionId, type Section } from "../src/lib/learning/types";
import { citationTimes } from "../src/lib/learning/timestamps";
import {
  evidenceStatus,
  educationalReviewSchema,
} from "../src/lib/learning/knowledge-evidence";

async function audit() {
  const sources = await db.learningSource.findMany({
    where: { collectionId },
    include: { findings: true, sectionLogs: true },
    orderBy: { createdAt: "asc" },
  });
  const reviews = readFileSync("scripts/tjr-relation-reviews.tsv", "utf8")
    .trim()
    .split("\n")
    .map((x) => x.split("\t"));
  const all = sources
    .flatMap((s) => s.findings)
    .sort(
      (a, b) =>
        Number(evidenceStatus(b) === "verified") -
          Number(evidenceStatus(a) === "verified") || a.id.localeCompare(b.id),
    );
  const canonical = new Map(all.map((f) => [f.id, f.id]));
  for (const f of all) {
    const peers = reviews
      .filter(([, a, b, v]) => v === "same-claim" && (a === f.id || b === f.id))
      .flatMap(([, a, b]) => [a, b]);
    const group = new Set(
      all
        .filter(
          (g) =>
            peers.includes(g.id) ||
            g.statement.trim().toLowerCase() ===
              f.statement.trim().toLowerCase(),
        )
        .map((g) => canonical.get(g.id)),
    );
    const first = all.find((g) => group.has(g.id))!;
    for (const [id, parent] of canonical)
      if (group.has(parent)) canonical.set(id, first.id);
  }
  const counts: Record<string, number> = { Contradictory: 0 };
  const empty = [],
    missing = [],
    findings = [];
  let completed = 0,
    total = 0;
  for (const s of sources) {
    const sections = s.sections as Section[];
    const analyses = await db.learningAnalysis.findMany({
      where: { sourceId: s.id },
    });
    const time = citationTimes(sections);
    for (const [i, section] of sections.entries()) {
      const a = analyses.find(
        (x) => x.start === i && x.end === i + 1 && Array.isArray(x.findings),
      );
      const location = {
        lesson: s.title,
        section: i + 1,
        checkpoint: a ? [s.id, a.start] : null,
        analyzedAt: a?.createdAt,
        extracted: a ? (a.findings as unknown[]).length : null,
      };
      total++;
      if (a && section.text.trim() && s.cursor > i) completed++;
      if (
        !s.sectionLogs.some(
          (l) => l.section === i + 1 && l.status === "completed",
        )
      )
        missing.push(location);
      if (a && !(a.findings as unknown[]).length) {
        const terms = [
          ...new Set(
            section.text
              .toLowerCase()
              .match(
                /\b(?:liquidity|sweep|bias|strategy|inversion|imbalance|fair value gap|ifvg|fvg|risk|stop loss|entry|invalidation|candle close|break of structure|equilibrium|smt)\b/g,
              ) ?? [],
          ),
        ];
        empty.push({ ...location, terms });
      }
    }
    for (const f of s.findings.sort((a, b) => a.id.localeCompare(b.id))) {
      const review = educationalReviewSchema.safeParse(
        f.educationalReview,
      ).data;
      const c = (review?.status === "verified" && review.citation) || f;
      const actual = time(c.quotation),
        match = actual !== null && actual === c.seconds;
      const status = evidenceStatus(f);
      const relations = (f.relations ?? []) as {
        kind: string;
        findingId: string;
      }[];
      const duplicate =
        canonical.get(f.id) === f.id ? undefined : canonical.get(f.id);
      const conflict = relations.some(
        (r) =>
          r.kind === "contradiction" &&
          !reviews.some(
            ([, a, b, v]) =>
              v === "context-resolved" &&
              [a, b].includes(f.id) &&
              [a, b].includes(r.findingId),
          ),
      );
      const classification = conflict
        ? "Contradictory"
        : duplicate
          ? "Duplicate"
          : status === "rejected"
            ? "Unsupported"
            : !match || status === "interpretation"
              ? "Requires manual review"
              : status === "verified"
                ? "Verified"
                : "Partially verified";
      counts[classification] = (counts[classification] ?? 0) + 1;
      findings.push({
        id: f.id,
        sourceId: s.id,
        status,
        classification,
        actual,
        match,
        duplicate,
        originalSeconds: time(f.quotation),
        statement: f.statement,
        reviewedStatement:
          review?.status === "verified" ? review.statement : undefined,
        expectedSeconds: c.seconds,
        quotation: c.quotation,
      });
    }
  }
  const summary = {
    at: new Date().toISOString(),
    counts,
    total,
    completed,
    missing,
    empty: empty.length,
    flagged: empty.filter((x) => x.terms.length).length,
    findings: findings.length,
    matched: findings.filter((x) => x.match).length,
  };
  const dir = ".grok-usage";
  mkdirSync(dir, { recursive: true });
  const file = dir + "/audit-" + Date.parse(summary.at) + ".json";
  writeFileSync(file, JSON.stringify({ summary, empty, findings }), {
    mode: 0o600,
    flag: "wx",
  });
  writeFileSync(file + ".tmp", JSON.stringify(summary), { mode: 0o600 });
  renameSync(file + ".tmp", dir + "/adaptive-audit.json");
  console.log(file, summary);
}
audit().finally(() => db.$disconnect());
