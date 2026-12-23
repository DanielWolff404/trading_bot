import {
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { heldOut } from "../src/lib/learning/adaptive-bank";
import {
  control,
  dashboard,
  score,
  contextFor,
} from "../src/lib/learning/adaptive";
import type { Run } from "../src/lib/learning/exam";
import { GrokLimitError } from "../src/lib/grok/usage";
const mockCall = jest.fn();
const mockText = "A confirmed close below the prior low is required.";
const mockBank = Array.from({ length: 50 }, (_, i) => ({
  id: i + 1,
  key: "TRUE",
  question: "private baseline " + i,
  practical: false,
  evidence: {
    seconds: 10,
    excerpt: mockText,
    sourceId: "s",
    lesson: "Daily Bias",
  },
}));
const mockBaseline: Run = {
  id: "base",
  started: "2020",
  model: "grok-4.3",
  items: mockBank,
  answers: mockBank.map((i) => ({ id: i.id, answer: "FALSE", correct: false })),
  status: "Complete",
  receipts: [],
};
jest.mock("../src/lib/learning/store", () => ({
  learningGrok: () => ({ structured: mockCall }),
}));
jest.mock("../src/lib/learning/analysis", () => ({
  researchRisk: async () => ({ killed: true }),
}));
jest.mock("../src/lib/learning/exam-bank", () => ({
  buildExam: () => mockBank,
}));
jest.mock("../src/lib/learning/exam", () => ({
  ...jest.requireActual("../src/lib/learning/exam"),
  history: () => [mockBaseline],
}));
jest.mock("../src/config", () => ({
  configManager: {
    getGrokConfig: () => ({ model: "grok-4.3" }),
    get: () => ({ TRADING_MODE: "paper" }),
  },
}));
jest.mock("../src/lib/learning/db", () => ({
  db: {
    $transaction: (fn: (tx: unknown) => unknown) =>
      fn({ $queryRaw: async () => [{ ok: 1 }] }),
    learningSource: {
      findMany: async () => [],
      findFirstOrThrow: async () => ({
        sections: [{ text: mockText, seconds: 10 }],
      }),
    },
  },
}));
const root = process.cwd(),
  original = process.env.ENABLE_ORDERS;
let temp: string;
beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), "adaptive-"));
  process.chdir(temp);
  process.env.ENABLE_ORDERS = "false";
  mockCall.mockReset();
});
afterEach(() => {
  process.chdir(root);
  rmSync(temp, { recursive: true });
  if (original === undefined) delete process.env.ENABLE_ORDERS;
  else process.env.ENABLE_ORDERS = original;
});
const limits = { auto: true, iterations: 2, requests: 12, usd: 0.5 };
const tick = () => control({ action: "tick", version: dashboard().version });
test("fresh forms reject repetition and a critical miss blocks readiness at 95%", () => {
  const first = heldOut(0, mockBank, new Set());
  const used = new Set(first.map((i) => i.question));
  expect(() => heldOut(0, mockBank, used)).toThrow();
  expect(heldOut(1, mockBank, used)).toHaveLength(20);
  const run = {
    ...mockBaseline,
    items: first,
    answers: first.map((i) => ({ id: i.id, answer: i.key, correct: true })),
  };
  expect(score(run).ready).toBe(true);
  run.answers[10].correct = false;
  expect(score(run)).toMatchObject({
    overall: 95,
    practical: 90,
    ready: false,
  });
});
test("localized timestamps retain context", () =>
  expect(
    contextFor(
      [
        {
          locator: "",
          seconds: null,
          text: "before\n0:10 10 sekunder middle\nafter",
        },
      ],
      10,
    ),
  ).toBe("before middle after"));
test("opt in, pause, stale tick, two-pass review and held-out grading without disclosing keys", async () => {
  await control({
    action: "start",
    version: 0,
    limits: { ...limits, auto: false },
  });
  expect(dashboard().status).toBe("Idle");
  await control({ action: "start", version: 0, limits });
  await control({ action: "pause", version: 1 });
  await tick();
  expect(mockCall).not.toHaveBeenCalled();
  await control({ action: "resume", version: 2 });
  mockCall
    .mockResolvedValueOnce({ statement: mockText, quotation: mockText })
    .mockResolvedValueOnce({ direct: true, conflict: false });
  await tick();
  await control({ action: "tick", version: 3 });
  expect(mockCall).toHaveBeenCalledTimes(1);
  await tick();
  expect(dashboard().revisions[0].verified).toBe(true);
  expect(JSON.stringify(mockCall.mock.calls)).not.toContain("private baseline");
  const form = heldOut(0, mockBank, new Set());
  mockCall.mockImplementation(async (_, __, prompt) => ({
    answers: JSON.parse(prompt).questions.map(({ id }: { id: number }) => ({
      id,
      answer: form[id - 1].key,
      citation: 1,
    })),
  }));
  await tick();
  await tick();
  expect(dashboard().status).toBe("Educational threshold reached");
  expect(mockCall.mock.calls[2][2]).not.toContain('"key"');
  expect(JSON.stringify(dashboard())).not.toContain(form[0].question);
});
test("budget refusal does not consume an attempt", async () => {
  await control({ action: "start", version: 0, limits });
  mockCall.mockRejectedValueOnce(
    new GrokLimitError("budget", undefined, "budget"),
  );
  await tick();
  expect(dashboard()).toMatchObject({
    status: "Budget exhausted",
    requests: 0,
    usd: 0,
  });
});
test("unsupported quotation stops without promoting a revision", async () => {
  await control({ action: "start", version: 0, limits });
  mockCall.mockResolvedValueOnce({ statement: "bad", quotation: "fabricated" });
  await tick();
  expect(dashboard().status).toMatch(/Manual review/);
  expect(dashboard().revisions).toHaveLength(0);
});
test("stop before examination preserves unseen forms and verified work", async () => {
  await control({ action: "start", version: 0, limits });
  mockCall
    .mockResolvedValueOnce({ statement: mockText, quotation: mockText })
    .mockResolvedValueOnce({ direct: true, conflict: false });
  await tick();
  await tick();
  await control({ action: "stop", version: dashboard().version });
  expect(dashboard().remaining).toBe(2);
  await control({ action: "start", version: dashboard().version, limits });
  await tick();
  expect(mockCall).toHaveBeenCalledTimes(2);
  expect(dashboard()).toMatchObject({ phase: "Examine", requests: 0 });
});
test("cost cap blocks dispatch", async () => {
  await control({
    action: "start",
    version: 0,
    limits: { ...limits, usd: 0.001 },
  });
  await tick();
  expect(dashboard()).toMatchObject({ status: "Limit reached", requests: 0 });
  expect(mockCall).not.toHaveBeenCalled();
});

test("worker respects daily reset and persistent manual pause", async () => {
  const { workerStep } = await import("../src/lib/learning/adaptive");
  await control({ action: "start", version: 0, limits });
  const now = Date.now();
  const clock = jest.spyOn(Date, "now").mockReturnValue(now);
  try {
    mockCall
      .mockRejectedValueOnce(new GrokLimitError("budget", now + 5000, "budget"))
      .mockResolvedValueOnce({ statement: mockText, quotation: mockText });
    await workerStep();
    await workerStep();
    expect(mockCall).toHaveBeenCalledTimes(1);
    await control({ action: "pause", version: dashboard().version });
    clock.mockReturnValue(now + 6000);
    await workerStep();
    expect(mockCall).toHaveBeenCalledTimes(1);
    await control({ action: "resume", version: dashboard().version });
    await workerStep();
    expect(dashboard()).toMatchObject({ phase: "Verify", requests: 1 });
  } finally {
    clock.mockRestore();
  }
});
test("worker resumes automatically when daily requests reset", async () => {
  const { workerStep } = await import("../src/lib/learning/adaptive");
  await control({ action: "start", version: 0, limits });
  mockCall
    .mockRejectedValueOnce(
      new GrokLimitError("daily", Date.now() - 1, "daily_request_limit"),
    )
    .mockResolvedValueOnce({ statement: mockText, quotation: mockText });
  await workerStep();
  expect(dashboard()).toMatchObject({
    status: "Daily requests exhausted",
    requests: 0,
  });
  await workerStep();
  expect(dashboard()).toMatchObject({
    status: "Running",
    phase: "Verify",
    requests: 1,
  });
});
test("restart retains the interrupted reservation and retires exposed questions", async () => {
  await control({ action: "start", version: 0, limits });
  const file = ".grok-usage/adaptive.json";
  const state = JSON.parse(readFileSync(file, "utf8"));
  const job = state.jobs[0];
  Object.assign(job, { inFlight: true, requests: 1, usd: 0.01 });
  Object.assign(job.cycles[0], {
    phase: "Examine",
    exposed: true,
    targets: [],
  });
  writeFileSync(file, JSON.stringify(state));
  mockCall.mockResolvedValueOnce({ statement: mockText, quotation: mockText });
  await tick();
  expect(dashboard()).toMatchObject({
    iteration: 2,
    remaining: 1,
    requests: 2,
    phase: "Verify",
  });
  expect(dashboard().usd).toBeGreaterThan(0.01);
  expect(mockCall.mock.calls[0][0]).toBe("adaptive_revision");
});
test("partial evidence is checked after failed topics without promoting conflicting claims", async () => {
  mkdirSync(".grok-usage");
  writeFileSync(
    ".grok-usage/adaptive-audit.json",
    JSON.stringify({ at: "fixture" }),
  );
  writeFileSync(
    ".grok-usage/adaptive-screen.json",
    JSON.stringify({
      at: "fixture",
      partial: 1,
      manual: 106,
      sections: [],
      candidates: [
        {
          id: "f",
          lesson: "Daily Bias",
          sourceId: "s",
          expectedSeconds: 10,
          statement: "claim",
          quotation: mockText,
        },
      ],
    }),
  );
  await control({ action: "start", version: 0, limits });
  mockCall
    .mockResolvedValueOnce({ statement: mockText, quotation: mockText })
    .mockResolvedValueOnce({ direct: true, conflict: false })
    .mockResolvedValueOnce({ direct: true, conflict: true });
  await tick();
  await tick();
  await tick();
  expect(dashboard().phase).toBe("Examine");
  expect(dashboard().revisions[1]).toMatchObject({
    statement: "claim",
    verified: false,
  });
  expect(dashboard().reviewed?.manual).toBe(106);
});
