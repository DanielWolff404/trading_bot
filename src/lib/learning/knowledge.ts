import { db } from "./db";
import { educationalReviewSchema, evidenceStatus, matchingTopics } from "./knowledge-evidence";
import { collectionId } from "./types";

export async function retrieveKnowledge(terms: string[], exclude: string[] = [], limit = 4) {
  const topics = matchingTopics(terms);
  if (!topics.length) return [];
  const findings = await db.learningFinding.findMany({
    where: { source: { collectionId }, provenance: "source", id: { notIn: exclude },
      educationalReview: { path: "$.status", equals: "verified" } },
    orderBy: { id: "asc" },
    select: { id: true, sourceId: true, source: { select: { title: true, url: true, youtubeId: true } },
      seconds: true, locator: true, quotation: true, educationalReview: true, verification: true, provenance: true },
  });
  const eligible = findings.flatMap((finding) => {
    const review = educationalReviewSchema.safeParse(finding.educationalReview);
    if (!review.success || review.data.status !== "verified" || evidenceStatus(finding) !== "verified") return [];
    const citation = review.data.citation ?? finding;
    if (citation.seconds === null || !citation.quotation.trim()) return [];
    const matched = review.data.topics.filter((topic) => topics.includes(topic));
    return matched.length ? [{ id: finding.id, sourceId: finding.sourceId, ...finding.source,
      seconds: citation.seconds, locator: citation.locator, quotation: citation.quotation, statement: review.data.statement,
      evidenceStatus: "verified" as const, topics: review.data.topics, matched }] : [];
  });
  // Cover distinct requested topics before returning additional citations.
  const ranked = new Map<string, typeof eligible[number]>();
  for (const topic of topics) {
    const first = eligible.find((finding) => finding.matched.includes(topic));
    if (first) ranked.set(first.id, first);
  }
  for (const finding of eligible) ranked.set(finding.id, finding);
  return [...ranked.values()].slice(0, limit).map(({ matched, ...finding }) => {
    void matched;
    return finding;
  });
}
