import { components, draftKey } from "../src/lib/learning/tjr";
import { collectionId } from "../src/lib/learning/types";
import { saveTjr, tjrDraft } from "../src/lib/learning/tjr-store";
import { db } from "../src/lib/learning/db";

jest.mock("../src/lib/learning/db", () => ({
  db: {
    learningStrategy: { findUnique: jest.fn(), updateMany: jest.fn() },
    learningSource: { findMany: jest.fn() },
  },
}));

test("reviews pin evidence, preserve individual decisions and fail closed on stale submissions", async () => {
  const quotation = "Example transcript";
  const findings = components.map(({ id }) => ({
    id,
    quotation,
    seconds: 10,
    revision: 1,
    locator: "0:10",
    provenance: "source",
    verification: { support: "direct" },
    relations: [],
    approval: "draft",
    educationalReview: {
      status: "verified",
      topics: ["Entry"],
      statement: "An example",
    },
  }));
  const source = {
    title: "Test lesson",
    url: null,
    sections: [{ text: quotation, locator: "0:10", seconds: 10 }],
    findings,
  };
  (db.learningSource.findMany as jest.Mock).mockResolvedValue([source]);
  const saved = {
    id: "test",
    draftSourceId: draftKey,
    collectionId,
    ruleSnapshot: {
      rules: findings.map((f) => ({
        id: f.id,
        evidence: { ...f, title: source.title },
      })),
      reviews: {},
    },
  };
  (db.learningStrategy.findUnique as jest.Mock).mockImplementation(async () =>
    JSON.parse(JSON.stringify(saved)),
  );
  (db.learningStrategy.updateMany as jest.Mock).mockImplementation(
    async ({ data }) => {
      Object.assign(saved, data);
      return { count: 1 };
    },
  );
  const first = await tjrDraft();
  const ids = first.rules.slice(0, 2).map((r) => r.id);
  const input = {
    action: "reviewTjr",
    version: first.version,
    ids,
    decision: { status: "approved", note: "" },
  } as const;
  await saveTjr(input);
  const after = await tjrDraft();
  expect(
    after.rules.filter((r) => r.review?.status === "approved"),
  ).toHaveLength(2);
  expect(saved.draftSourceId).toBe(draftKey);
  await expect(saveTjr(input)).rejects.toThrow("Draft changed");
  await saveTjr({
    ...input,
    version: after.version,
    ids: [ids[0]],
    decision: { status: "draft", note: "Check timing", timeframe: "5m" },
  });
  const edited = await tjrDraft();
  expect(edited.rules[0].review?.status).toBe("draft");
  expect(edited.rules[1].review?.status).toBe("approved");
  findings[1].revision++;
  expect((await tjrDraft()).rules[1].review).toBeUndefined();
  source.sections[0].seconds++;
  await expect(tjrDraft()).rejects.toThrow("evidence");
});
