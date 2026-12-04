import { normalizeExcerpt, quotationCandidates, verifiedQuotation } from "../src/lib/learning/excerpts";
import { enqueueLearning, processLearningSectionBatch } from "../src/lib/learning/store";
import { GrokApiError, GrokStructuredOutputError } from "../src/lib/grok/client";
import { dailyBudgetMessage, GrokLimitError } from "../src/lib/grok/usage";

jest.mock("unpdf", () => ({}));

const mockStructured = jest.fn();
let mockBatchSize = 1;
let mockRemaining: number | null = 0;
let mockAvailableUsd = 0;
const mockSource = { id: "lesson", status: "queued", cursor: 0,
  kind: "transcript", youtubeId: "video", updatedAt: new Date(), sections: [
    { text: "Wait for the liquidity sweep before entering.", locator: "Transcript 00:01", seconds: 1 },
    { text: "Use a price stop two percent below the fill.", locator: "Transcript 00:05", seconds: 5 },
  ] };
const mockSave = jest.fn();
const mockAnalysis = jest.fn();
const mockQueue = { queuePaused: false, queueBlockedUntil: null as Date | null, queueBlockedReason: null as string | null };
const mockLogs = new Map<number, { section: number; status: string; attempts: number; failures: number; errorType?: string; stagedExtraction?: unknown }>();
jest.mock("../src/config", () => ({
  configManager: { getGrokConfig: () => ({ apiKey: "test", model: "test" }) },
}));
jest.mock("../src/lib/grok/usage", () => ({
  ...jest.requireActual("../src/lib/grok/usage"),
  getGrokSettings: () => ({ batchSize: mockBatchSize }), getUsage: () => ({ remainingRequests: mockRemaining, limits: { budgetUsd: mockAvailableUsd, perMinute: 3 }, recentRequests: 3, estimatedUsd: 0, reservedUsd: 0 }),
  minuteLimitMessage: "Grok requests per minute limit reached.",
  dailyLimitMessage: "Grok daily request limit reached.",
  dailyBudgetMessage: "The remaining Grok daily budget cannot cover this request.", maxOutputTokens: 512,
  getPricing: () => ({}),
}));
jest.mock("../src/lib/grok/client", () => ({
  initializeGrokClient: () => ({ structured: mockStructured }),
  GrokApiError: class extends Error {
    constructor(message: string, readonly status: number, readonly retryAt: number, readonly upstreamStatus: number) {
      super(message);
    }
  },
  GrokRequestSizeError: class extends Error {},
  GrokStructuredOutputError: class extends Error {},
}));
jest.mock("../src/lib/learning/db", () => ({
  db: {
    $transaction: (write: (tx: unknown) => unknown) => write({
      $queryRaw: jest.fn(), learningCollection: {
        findUnique: async () => mockQueue,
        update: async ({ data }: { data: typeof mockQueue }) => Object.assign(mockQueue, data),
      },
      learningSectionLog: {
        upsert: async ({ create, update }: {
          create: { section: number; status: string; attempts: number; failures?: number };
          update: { status: string; attempts?: { increment: number }; failures?: { increment: number }; errorType?: string };
        }) => {
          const prior = mockLogs.get(create.section);
          const log = prior ? { ...prior, ...update, attempts: prior.attempts + (update.attempts?.increment ?? 0),
            failures: prior.failures + (update.failures?.increment ?? 0) } : { failures: 0, ...create };
          mockLogs.set(create.section, log);
          return { ...log };
        },
        update: async ({ where, data }: { where: { sourceId_section: { section: number } };
          data: { status: string; errorType?: string; attempts?: { increment: number }; failures?: { increment: number } } }) => {
          const log = mockLogs.get(where.sourceId_section.section)!;
          Object.assign(log, { ...data, attempts: log.attempts + (data.attempts?.increment ?? 0), failures: log.failures + (data.failures?.increment ?? 0) });
        },
        createMany: async ({ data }: { data: (typeof mockLogs extends Map<number, infer Log> ? Log : never)[] }) => {
          for (const log of data) mockLogs.set(log.section, log);
        },
        updateMany: async () => {
          for (const log of mockLogs.values()) if (log.status === "failed") log.failures = 0;
        },
      },
      learningFinding: { createMany: mockSave }, learningAnalysis: { createMany: mockAnalysis },
      learningSource: {
        findFirst: async ({ where }: { where: { status?: string } }) =>
          !where.status && mockSource.status === "queued" ? mockSource : null,
        update: async ({ data }: { data: object }) => ({ ...Object.assign(mockSource, data) }),
        updateMany: updateSource,
      },
    }),
    learningSectionLog: {
      update: async ({ where, data }: { where: { sourceId_section: { section: number } }; data: object }) =>
        Object.assign(mockLogs.get(where.sourceId_section.section)!, data),
      findMany: async ({ where }: { where: { section: { gt: number } } }) =>
      [...mockLogs.values()].filter(({ section }) => section > where.section.gt) },
    learningFinding: { findMany: async () => [] },
    learningSource: {
      findMany: async ({ where }: { where: { status: string } }) => mockSource.status === where.status ? [mockSource] : [],
      updateMany: updateSource,
    },
  },
}));

function updateSource({ where, data }: { where: { status: string; cursor?: number }; data: object }) {
  if (where.status !== mockSource.status || (where.cursor !== undefined && where.cursor !== mockSource.cursor)) {
    return { count: 0 };
  }
  Object.assign(mockSource, data);
  return { count: 1 };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockStructured.mockReset();
  mockLogs.clear();
  mockQueue.queuePaused = false;
  mockQueue.queueBlockedUntil = null;
  mockQueue.queueBlockedReason = null;
  mockBatchSize = 1;
  mockRemaining = 0;
  mockAvailableUsd = 0;
  Object.assign(mockSource, { cursor: 0, status: "queued" });
});

test("normalizes whitespace, Unicode, case and typographic quotation marks", () => {
  expect(normalizeExcerpt("  “CAFE\u0301”\r\n\tＷＡＩＴ\u00a0  ‘Now’ ")).toBe('"café" wait \'now\'');
});

test("recovers original text and rejects paraphrases or partial compatibility characters", () => {
  expect(verifiedQuotation("He said “Wait\n  for the sweep.”", '"wait for the sweep."')).toBe("“Wait\n  for the sweep.”");
  expect(verifiedQuotation("Wait for the sweep.", "wait for liquidity")).toBeUndefined();
  expect(verifiedQuotation("aﬃnity", "finity")).toBeUndefined();
});

test("citation retry candidates use exact bounded spans from the source", () => {
  const text = `Wait for the sweep. ${"Confirmation matters ".repeat(20)}Use a stop.`;
  const candidates = quotationCandidates(text);
  expect(candidates[0]).toBe("Wait for the sweep.");
  expect(candidates.length).toBeGreaterThan(2);
  expect(candidates.every((quote) => quote.length <= 240 && text.includes(quote))).toBe(true);
});

const directVerdict = { verdicts: [{ candidate: 0, support: "direct", condition: null, relations: [] }] };

async function nextRetry() {
  jest.setSystemTime(+mockQueue.queueBlockedUntil! + 1);
  await processLearningSectionBatch();
}

test("saves valid excerpts while retrying invalid findings and bounds repeated failures", async () => {
  const valid = { category: "entry", provenance: "source", statement: "Wait for the sweep",
    excerpt: 0, relationships: [] };
  mockStructured.mockImplementation(async (name) => name === "learning_evidence" ? directVerdict : [
    { section: 1, findings: [valid, { ...valid, excerpt: 99 }] },
  ]);
  for (let attempt = 0; attempt < 4; attempt++) await processLearningSectionBatch();
  expect(mockStructured).toHaveBeenCalledTimes(8);
  expect(mockSource).toMatchObject({ cursor: 0, status: "failed" });
  expect(mockLogs.get(1)).toMatchObject({ status: "failed", errorType: "section_output" });
  expect(mockSave).toHaveBeenCalledWith({ skipDuplicates: true, data: [
    expect.objectContaining({ quotation: "Wait for the liquidity sweep before entering.", seconds: 1,
      checkpointKey: expect.stringMatching(/^[a-f0-9]{64}$/) }),
  ] });
  await enqueueLearning("lesson", true);
  mockStructured.mockResolvedValueOnce([{ section: 1, findings: [valid, valid] }]).mockResolvedValueOnce(directVerdict);
  await processLearningSectionBatch();
  expect(mockSource.cursor).toBe(1);
});

test("resumes from the stored checkpoint after structured-response retries are exhausted", async () => {
  jest.useFakeTimers();
  try {
    mockStructured.mockResolvedValue([{ section: 1, findings: [] }]);
    await processLearningSectionBatch();
    expect(mockSource.cursor).toBe(1);
    mockStructured.mockRejectedValue(new GrokStructuredOutputError("Invalid response", 502));
    await processLearningSectionBatch();
    for (let retry = 0; retry < 3; retry++) await nextRetry();
    expect(mockSource).toMatchObject({ cursor: 1, status: "failed" });
    expect(mockStructured).toHaveBeenCalledTimes(5);
    expect(await enqueueLearning("lesson", true)).toEqual({ queued: 1 });
    mockStructured.mockResolvedValue([{ section: 2, findings: [] }]);
    await processLearningSectionBatch();
    expect(mockSource).toMatchObject({ cursor: 2, status: "studied" });
    expect(JSON.parse(mockStructured.mock.lastCall![2]).sections).toEqual([{ section: 2, excerpts: ["Use a price stop two percent below the fill."] }]);
    expect(mockAnalysis.mock.calls.flatMap(([{ data }]) => data.map(({ start, end }: { start: number; end: number }) => [start, end]))).toEqual([[0, 1], [1, 2]]);
  } finally {
    jest.useRealTimers();
  }
});

test("persists the local minute pause and resumes the queued section", async () => {
  jest.useFakeTimers();
  try {
    mockStructured
      .mockRejectedValueOnce(new GrokStructuredOutputError("Invalid response", 502))
      .mockRejectedValueOnce(new GrokLimitError("Grok requests per minute limit reached."))
      .mockResolvedValueOnce([{ section: 1, findings: [] }]);
    await processLearningSectionBatch();
    await nextRetry();
    expect(+mockQueue.queueBlockedUntil! - Date.now()).toBe(60_000);
    await processLearningSectionBatch();
    expect(mockStructured).toHaveBeenCalledTimes(2);
    expect(mockSource.cursor).toBe(0);
    await nextRetry();
    expect(mockSource.cursor).toBe(1);
  } finally {
    jest.useRealTimers();
  }
});

test("batches pending sections, verifies their own citations and checkpoints each section once", async () => {
  mockBatchSize = 3;
  const finding = { category: "risk", provenance: "source", statement: "Use a stop",
    excerpt: 0, relationships: [] };
  mockStructured.mockResolvedValueOnce([
    { section: 2, findings: [finding, finding] },
    { section: 1, findings: [] },
  ]).mockResolvedValueOnce(directVerdict);
  await processLearningSectionBatch();
  await processLearningSectionBatch();
  expect(mockStructured).toHaveBeenCalledTimes(2);
  expect(mockSource).toMatchObject({ status: "studied", cursor: 2 });
  expect(mockSave).toHaveBeenCalledWith({ skipDuplicates: true, data: [expect.objectContaining({ seconds: 5, quotation: "Use a price stop two percent below the fill." })] });
  expect(mockAnalysis).toHaveBeenCalledWith({ data: [
    expect.objectContaining({ start: 0, end: 1, findings: [] }),
    expect.objectContaining({ start: 1, end: 2, findings: [expect.objectContaining({ segmentId: "lesson:1" })] }),
  ] });
  expect([...mockLogs.values()].map(({ status }) => status)).toEqual(["completed", "completed"]);
});

test("checkpoints later successful sections and retries only the invalid section", async () => {
  mockBatchSize = 3;
  mockStructured.mockResolvedValueOnce([
    { section: 1, findings: [{ category: "risk", provenance: "source",
      statement: "Use a stop", excerpt: 5, relationships: [] }] },
    { section: 2, findings: [] },
  ]).mockResolvedValueOnce([{ section: 1, findings: [] }]);
  await processLearningSectionBatch();
  expect(mockSource.cursor).toBe(0);
  expect(mockSave).not.toHaveBeenCalled();
  expect(mockLogs.get(2)?.status).toBe("completed");
  await processLearningSectionBatch();
  expect(mockSource.cursor).toBe(2);
  expect(JSON.parse(mockStructured.mock.lastCall![2]).sections).toEqual([{ section: 1, excerpts: ["Wait for the liquidity sweep before entering."] }]);
});

test("resumes a daily quota pause immediately when switched to Unlimited", async () => {
  mockStructured.mockRejectedValueOnce(new GrokLimitError("Grok daily request limit reached.", undefined, "daily_request_limit"))
    .mockResolvedValueOnce([{ section: 1, findings: [] }]);
  await processLearningSectionBatch();
  await processLearningSectionBatch();
  expect(mockStructured).toHaveBeenCalledTimes(1);
  mockRemaining = null;
  await processLearningSectionBatch();
  expect(mockSource.cursor).toBe(1);
  expect(mockQueue.queueBlockedUntil).toBeNull();
});

test("counts a dispatched network error and applies bounded retry backoff", async () => {
  jest.useFakeTimers();
  try {
    mockStructured.mockImplementation((...args) => {
      args[6]?.();
      throw new GrokApiError("Could not reach xAI.", 502);
    });
    await processLearningSectionBatch();
    expect(mockLogs.get(1)).toMatchObject({ status: "retrying", attempts: 1, failures: 1, errorType: "network" });
    expect(+mockQueue.queueBlockedUntil! - Date.now()).toBe(2000);
    for (let failure = 1; failure < 5; failure++) await nextRetry();
    expect(mockLogs.get(1)).toMatchObject({ status: "failed", attempts: 5, failures: 5, errorType: "network" });
    expect(mockStructured).toHaveBeenCalledTimes(5);
  } finally { jest.useRealTimers(); }
});

test("keeps the provider cooldown even when local quota is available", async () => {
  jest.useFakeTimers();
  try {
    mockRemaining = 20;
    const retryAt = Date.now() + 120_000;
    mockStructured.mockRejectedValueOnce(new GrokApiError("xAI rate limit reached (HTTP 429).", 429, retryAt, 429))
      .mockResolvedValueOnce([{ section: 1, findings: [] }]);
    await processLearningSectionBatch();
    expect(mockQueue.queueBlockedUntil).toEqual(new Date(retryAt));
    await processLearningSectionBatch();
    expect(mockStructured).toHaveBeenCalledTimes(1);
    await nextRetry();
    expect(mockSource.cursor).toBe(1);
  } finally {
    jest.useRealTimers();
  }
});


test("uses a smaller batch when the budget can cover a single section", async () => {
  mockBatchSize = 5;
  mockStructured.mockRejectedValueOnce(new GrokLimitError(dailyBudgetMessage, undefined, "budget"))
    .mockResolvedValueOnce([{ section: 1, findings: [] }]);
  await processLearningSectionBatch();
  expect(mockStructured.mock.calls.map(([, , prompt]) => JSON.parse(prompt).sections.length)).toEqual([2, 1]);
  expect(mockSource.cursor).toBe(1);
  expect(mockQueue.queueBlockedUntil).toBeNull();
});

test("resumes a staged audit after the budget pause and rejects a plausible but unsupported claim", async () => {
  jest.useFakeTimers();
  try {
    const reset = Date.now() + 60 * 60_000;
    mockStructured.mockImplementationOnce((...args) => {
      args[6]?.();
      return [{ section: 1, findings: [
        { category: "entry", provenance: "source", statement: "Enter immediately after every sweep with a profitable result.", excerpt: 0, relationships: [] },
      ] }];
    }).mockRejectedValueOnce(new GrokLimitError(
      `${dailyBudgetMessage} Required reserve $0.011520.`, reset, "budget",
    )).mockResolvedValueOnce({ verdicts: [{ ...directVerdict.verdicts[0], support: "unsupported" }] });
    await processLearningSectionBatch();
    expect(mockSource.cursor).toBe(0);
    expect(mockLogs.get(1)).toMatchObject({ status: "paused", attempts: 1, failures: 0, errorType: "budget" });
    expect(mockLogs.get(1)?.stagedExtraction).toBeTruthy();
    mockAvailableUsd = 0.01104;
    await expect(processLearningSectionBatch()).resolves.toBe(1500);
    await expect(processLearningSectionBatch()).resolves.toBe(1500);
    expect(mockStructured).toHaveBeenCalledTimes(2);
    expect(mockLogs.get(1)).toMatchObject({ attempts: 1, failures: 0 });
    mockAvailableUsd = 0.01152;
    mockQueue.queuePaused = true;
    await processLearningSectionBatch();
    expect(mockStructured).toHaveBeenCalledTimes(2);
    mockQueue.queuePaused = false;
    await processLearningSectionBatch();
    expect(mockStructured.mock.calls.map(([name]) => name)).toEqual(["learning_sections", "learning_evidence", "learning_evidence"]);
    expect(mockSave).toHaveBeenCalledWith({
      data: [expect.objectContaining({ educationalReview: expect.objectContaining({ status: "rejected" }),
        verification: { version: 1, draft: null, support: "unsupported" } })],
      skipDuplicates: true,
    });
    expect(mockSource.cursor).toBe(1);
  } finally { jest.useRealTimers(); }
});

test("rejects citations too short to support a claim without an additional API call", async () => {
  const prior = mockSource.sections[0].text;
  mockSource.sections[0].text = "Use a stop.";
  try {
    mockStructured.mockResolvedValueOnce([{ section: 1, findings: [
      { category: "risk", provenance: "source", statement: "Use a 2% stop.", excerpt: 0, relationships: [] },
    ] }]);
    await processLearningSectionBatch();
    expect(mockStructured).toHaveBeenCalledTimes(1);
    expect(mockSave).not.toHaveBeenCalled();
    expect(mockSource.cursor).toBe(1);
  } finally { mockSource.sections[0].text = prior; }
});

test("keeps a measurable draft unapproved and downgrades a grounded inference", async () => {
  const extracted = { category: "risk", provenance: "source", excerpt: 0, relationships: [] };
  mockBatchSize = 3;
  mockStructured.mockResolvedValueOnce([
    { section: 1, findings: [{ ...extracted, statement: "Waiting may help avoid impulsive entries." }] },
    { section: 2, findings: [{ ...extracted, statement: "Use a price stop two percent below the fill." }] },
  ]).mockResolvedValueOnce({ verdicts: [{ candidate: 0, support: "inference", condition: null, relations: [] }] })
    .mockResolvedValueOnce({ verdicts: [{ candidate: 1, support: "direct", condition: { kind: "stop", percent: 2 }, relations: [] }] });
  await processLearningSectionBatch();
  expect(mockSave.mock.calls[0][0].data).toEqual([
    expect.objectContaining({ provenance: "interpretation", verification: { version: 1, draft: null, support: "inference" } }),
    expect.objectContaining({ provenance: "source", verification: { version: 1, draft: { kind: "stop", percent: 2 }, support: "direct" } }),
  ]);
  expect(mockSave.mock.calls[0][0].data.every((row: object) => !("condition" in row) && !("approval" in row))).toBe(true);
});
