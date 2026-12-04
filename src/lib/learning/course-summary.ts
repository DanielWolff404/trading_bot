import type { LearningFinding } from "@prisma/client";
import { z } from "zod";
import { evidenceStatus } from "./knowledge-evidence";

type CourseSource = {
  id: string;
  kind: string;
  status: string;
  url: string | null;
  parentUrl: string | null;
  playlistLessons: unknown;
  analysisCompletedAt: Date | null;
};

const relationships = z.array(z.object({
  findingId: z.string(), kind: z.enum(["duplicate", "contradiction", "related"]),
}));
const lessonIds = z.array(z.string());

export const knowledgeCategories = [
  "Market Structure", "Liquidity", "Entry", "Exit", "Risk Management", "Trading Psychology",
] as const;

export function knowledgeCategory(category: string) {
  switch (category) {
    case "liquidity": return "Liquidity";
    case "entry": return "Entry";
    case "exit":
    case "invalidation": return "Exit";
    case "risk": return "Risk Management";
    case "psychology": return "Trading Psychology";
    default: return "Market Structure";
  }
}

export function consolidateFindings(findings: LearningFinding[]) {
  const evidence = findings.filter(({ approval }) => approval !== "rejected");
  const byId = new Map(evidence.map((finding) => [finding.id, finding]));
  const parents = new Map<string, string>();
  function root(id: string) {
    while (parents.has(id)) id = parents.get(id)!;
    return id;
  }
  const exact = new Map<string, string>();
  const links = new Map<string, { kind: "duplicate" | "contradiction" | "related"; findingIds: string[] }>();
  function link(first: LearningFinding, second: LearningFinding, kind: "duplicate" | "contradiction" | "related") {
    if (first.id === second.id || first.provenance !== second.provenance) return;
    const findingIds = [first.id, second.id].sort();
    links.set(JSON.stringify([kind, ...findingIds]), { kind, findingIds });
  }
  for (const finding of evidence) {
    const { id, category, statement, relations, provenance, verification } = finding;
    const key = JSON.stringify([category, provenance, Boolean(verification),
      statement.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim().replace(/[.!?]+$/, "")]);
    const match = exact.get(key);
    if (match) link(finding, byId.get(match)!, "duplicate");
    else exact.set(key, id);
    // Historical relationships were proposed at extraction time and have no separate audit.
    if (!verification) continue;
    const parsed = relationships.safeParse(relations);
    for (const relation of parsed.success ? parsed.data : []) {
      const other = byId.get(relation.findingId);
      if (other) link(finding, other, relation.kind);
    }
  }
  const conflicts = [...links.values()].filter(({ kind }) => kind === "contradiction");
  for (const { kind, findingIds: [first, second] } of links.values()) {
    if (kind === "contradiction" || knowledgeCategory(byId.get(first)!.category) !== knowledgeCategory(byId.get(second)!.category)) continue;
    const left = root(first);
    const right = root(second);
    if (left === right) continue;
    const blocked = conflicts.some(({ findingIds: [a, b] }) => {
      const firstRoot = root(a);
      const secondRoot = root(b);
      return (firstRoot === left && secondRoot === right) || (firstRoot === right && secondRoot === left);
    });
    if (!blocked) parents.set(right, left);
  }
  const groups = new Map<string, { category: string; provenance: string; statements: string[]; findingIds: string[] }>();
  for (const finding of evidence) {
    if (evidenceStatus(finding) === "rejected") continue;
    const key = root(finding.id);
    const group = groups.get(key) ?? {
      category: knowledgeCategory(finding.category), provenance: finding.provenance, statements: [], findingIds: [],
    };
    if (!group.statements.includes(finding.statement)) group.statements.push(finding.statement);
    group.findingIds.push(finding.id);
    groups.set(key, group);
  }
  return { concepts: [...groups.values()], links: [...links.values()] };
}

export function courseSummaries(sources: CourseSource[], findings: LearningFinding[]) {
  const sourcesById = new Map(sources.map((source) => [source.id, source]));
  return sources.filter(({ kind }) => kind === "playlist").flatMap((playlist) => {
    const savedIds = lessonIds.safeParse(playlist.playlistLessons);
    const members = new Set(savedIds.success ? savedIds.data : sources
      .filter(({ parentUrl }) => playlist.url && parentUrl === playlist.url).map(({ id }) => id));
    if (!members.size) return [];
    const completed = [...members].every((id) => sourcesById.get(id)?.status === "studied");
    const completedAt = completed ? Math.max(0, ...[...members].map((id) =>
      sourcesById.get(id)?.analysisCompletedAt?.getTime() ?? 0)) : 0;
    const result = consolidateFindings(findings.filter(({ sourceId }) => members.has(sourceId)));
    if (!result.concepts.length && !completed) return [];
    return [{ playlistId: playlist.id, completedAt: completedAt ? new Date(completedAt) : null, ...result }];
  });
}
