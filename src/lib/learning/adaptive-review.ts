import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { db } from "./db";
import { citationTimes, transcriptStamp } from "./timestamps";
import { collectionId, type Section } from "./types";

const dir = ".grok-usage/";
const cache = dir + "adaptive-screen.json";
type Finding = {
  id: string;
  sourceId: string;
  classification: string;
  statement: string;
  quotation: string;
  expectedSeconds: number;
};
type Empty = {
  checkpoint: [string, number];
  terms: string[];
  lesson: string;
  section: number;
};
type Screen = {
  at: string;
  partial: number;
  manual: number;
  candidates: (Finding & { lesson: string })[];
  sections: {
    lesson: string;
    section: number;
    result: string;
    excerpt?: string;
  }[];
};
export function screen() {
  if (!existsSync(cache) || !existsSync(dir + "adaptive-audit.json")) return;
  const data: Screen = JSON.parse(readFileSync(cache, "utf8"));
  if (
    data.at === JSON.parse(readFileSync(dir + "adaptive-audit.json", "utf8")).at
  )
    return data;
}

// One local pass per immutable audit. Never change a finding or rerun extraction.
export async function screenAudit() {
  const summary = dir + "adaptive-audit.json";
  if (!existsSync(summary) || screen()) return;
  const { at } = JSON.parse(readFileSync(summary, "utf8"));
  const audit = dir + "audit-" + Date.parse(at) + ".json";
  const data: { summary: { at: string }; findings: Finding[]; empty: Empty[] } =
    JSON.parse(readFileSync(audit, "utf8"));
  if (data.summary.at !== at) throw Error("Audit mismatch");
  const sources = await db.learningSource.findMany({
    where: { collectionId },
    select: { id: true, title: true, sections: true },
  });
  const lookup = new Map(
    sources.map((s) => [
      s.id,
      { ...s, time: citationTimes(s.sections as Section[]) },
    ]),
  );
  const partial = data.findings.filter(
    (f) => f.classification === "Partially verified",
  );
  const candidates = partial.flatMap((f) => {
    const source = lookup.get(f.sourceId);
    return source && source.time(f.quotation) === f.expectedSeconds
      ? [{ ...f, lesson: source.title }]
      : [];
  });
  const sections = data.empty
    .filter((e) => e.terms.length)
    .map(({ lesson, section, checkpoint: [id, index], terms }) => {
      const source = lookup.get(id);
      const text = (source?.sections as Section[] | undefined)?.[index]?.text;
      if (!text) throw Error("Missing audited section");
      const clean = text
        .split("\n")
        .map((line) => transcriptStamp(line)?.rest ?? line)
        .join(" ")
        .replace(/\s+/g, " ");
      const matches = [
        ...clean.matchAll(
          /\b(if|when|must|avoid|never|unless|wait for|need to|should|means|defined as)\b/gi,
        ),
      ];
      for (const match of matches) {
        const excerpt = clean.slice(
          Math.max(0, match.index! - 110),
          match.index! + 180,
        );
        if (terms.some((t) => excerpt.toLowerCase().includes(t)))
          return { lesson, section, result: "Possible instruction", excerpt };
      }
      return { lesson, section, result: "No nearby instructional cue" };
    });
  const result: Screen = {
    at,
    partial: partial.length,
    manual: data.findings.filter(
      (f) => f.classification === "Requires manual review",
    ).length,
    candidates,
    sections,
  };
  const tmp = cache + "." + process.pid;
  writeFileSync(tmp, JSON.stringify(result), { mode: 0o600 });
  renameSync(tmp, cache);
}
