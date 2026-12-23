import { createHash } from "node:crypto";
import { z } from "zod";
import { db } from "./db";
import { evidenceStatus, educationalReviewSchema } from "./knowledge-evidence";
import { citationTimes } from "./timestamps";
import { collectionId, LearningError, sectionSchema } from "./types";
import {
  components,
  decision,
  detect,
  draftKey,
  draftName,
  gaps,
  type reviewTjr,
} from "./tjr";

const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const state = z.object({
  reviews: z.record(
    z.string(),
    decision.extend({ fingerprint: z.string(), at: z.string() }),
  ),
});
export async function tjrDraft() {
  const saved = await db.learningStrategy.findUnique({
    where: { draftSourceId: draftKey },
  });
  const sources = await db.learningSource.findMany({
    where: { collectionId },
    select: {
      title: true,
      url: true,
      sections: true,
      findings: { where: { id: { in: components.map((c) => c.id) } } },
    },
  });
  const reviews = state.parse(saved?.ruleSnapshot ?? { reviews: {} }).reviews;
  const rules = components.map(({ check, yes, no, ...rule }, i) => {
    const source = sources.find((s) =>
      s.findings.some((f) => f.id === rule.id),
    );
    const finding = source?.findings.find((f) => f.id === rule.id);
    const review = educationalReviewSchema.safeParse(
      finding?.educationalReview,
    ).data;
    const citation =
      review?.status === "verified" ? (review.citation ?? finding) : undefined;
    if (
      !source ||
      !finding ||
      finding.approval === "rejected" ||
      !citation ||
      citation.seconds === null ||
      evidenceStatus(finding) !== "verified" ||
      citationTimes(sectionSchema.array().parse(source.sections))(
        citation.quotation,
      ) !== citation.seconds
    )
      throw new LearningError(
        "TJR component evidence is missing or changed. Recheck the course transcripts.",
        422,
      );
    const evidence = {
      title: source.title,
      url: source.url,
      seconds: citation.seconds,
      locator: citation.locator,
      quotation: citation.quotation,
      revision: finding.revision,
      relations: finding.relations,
    };
    const pinned = (
      saved?.ruleSnapshot as {
        rules?: { id: string; evidence: typeof evidence }[];
      } | null
    )?.rules?.find((r) => r.id === rule.id);
    if (
      saved &&
      (!pinned ||
        pinned.evidence.quotation !== citation.quotation ||
        pinned.evidence.seconds !== citation.seconds ||
        pinned.evidence.title !== source.title)
    )
      throw new LearningError(
        "Transcript changed. Recheck the component mapping.",
        409,
      );
    const passed =
      detect(components[i], yes) === true &&
      detect(components[i], no) === false;
    const fingerprint = hash([rule, evidence, check.toString(), yes, no]);
    const prior = reviews[rule.id];
    return {
      ...rule,
      evidence,
      passed,
      fingerprint,
      review: prior?.fingerprint === fingerprint ? prior : undefined,
    };
  });
  return {
    rules,
    version: hash([saved?.ruleSnapshot, rules.map((r) => r.fingerprint)]),
    reviews,
    saved,
  };
}
export async function initializeTjr() {
  const { rules } = await tjrDraft();
  return db.learningStrategy.upsert({
    where: { draftSourceId: draftKey },
    update: {},
    create: {
      collectionId,
      name: draftName,
      draftSourceId: draftKey,
      ruleVersions: rules.map((r) => ({
        id: r.id,
        revision: r.evidence.revision,
      })),
      ruleSnapshot: JSON.parse(JSON.stringify({ gaps, rules, reviews: {} })),
    },
  });
}
export async function saveTjr(input: z.infer<typeof reviewTjr>) {
  const { rules, version, reviews, saved } = await tjrDraft();
  if (
    !saved ||
    saved.archivedAt ||
    saved.collectionId !== collectionId ||
    version !== input.version
  )
    throw new LearningError(
      "Draft changed or archived. Refresh before reviewing.",
      409,
    );
  for (const id of input.ids) {
    const rule = rules.find((r) => r.id === id);
    if (!rule || !rule.passed)
      throw new LearningError("Unknown or failing component.", 422);
    const value =
      input.ids.length > 1
        ? {
            status: input.decision.status,
            note: rule.review?.note ?? "",
            timeframe: rule.review?.timeframe,
          }
        : input.decision;
    reviews[id] = {
      ...value,
      fingerprint: rule.fingerprint,
      at: new Date().toISOString(),
    };
  }
  const result = await db.learningStrategy.updateMany({
    where: {
      id: saved.id,
      archivedAt: null,
      ruleSnapshot: { equals: saved.ruleSnapshot! },
    },
    data: {
      ruleSnapshot: JSON.parse(
        JSON.stringify({
          ...(saved.ruleSnapshot as Record<string, unknown>),
          gaps,
          rules: rules.map((r) => ({ ...r, review: undefined })),
          reviews,
        }),
      ),
      ruleVersions: rules.map((r) => ({
        id: r.id,
        revision: r.evidence.revision,
      })),
    },
  });
  if (!result.count)
    throw new LearningError("Concurrent review. Refresh and retry.", 409);
}
