jest.mock("unpdf", () => ({}));
import { grade, cost } from "../src/lib/learning/exam";
const evidence = {
  lesson: "Lesson",
  sourceId: "s",
  seconds: 9,
  excerpt: "Close above the high",
};
const item = {
  id: 1,
  question: "Example",
  key: "HOLD",
  practical: true,
  evidence,
};
const answer = { id: 1, answer: "HOLD", citation: 1 };
test("both decision and exact source evidence are required", () => {
  expect(grade([item], [evidence], { answers: [answer] })[0].correct).toBe(
    true,
  );
  for (const answers of [
    [],
    [answer, answer],
    [{ ...answer, answer: "BUY" }],
    [{ ...answer, citation: 0 }],
  ]) {
    expect(grade([item], [evidence], { answers })[0].correct).toBe(false);
  }
  for (const changed of [
    { sourceId: "other" },
    { seconds: 10 },
    { excerpt: "Different" },
  ]) {
    expect(
      grade([item], [{ ...evidence, ...changed }], { answers: [answer] })[0]
        .correct,
    ).toBe(false);
  }
});
test("full exam estimate reserves twelve guarded batches", () => {
  expect(cost("grok-4.3", 120)).toBeCloseTo(0.21504);
});

test("failed-only retest checkpoints and waits for UTC budget reset", async () => {
  const fs = await import("node:fs");
  const os = await import("node:os");
  const path = await import("node:path");
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "exam-"));
  const cwd = jest.spyOn(process, "cwd").mockReturnValue(directory);
  const env = process.env.ENABLE_ORDERS;
  process.env.ENABLE_ORDERS = "false";
  jest.useFakeTimers().setSystemTime(new Date("2026-12-19T23:59:30Z"));
  try {
    await jest.isolateModulesAsync(async () => {
      const { configManager } = await import("../src/config");
      jest
        .spyOn(configManager, "getGrokConfig")
        .mockReturnValue({ model: "grok-4.3" } as ReturnType<
          typeof configManager.getGrokConfig
        >);
      jest
        .spyOn(configManager, "get")
        .mockReturnValue({ TRADING_MODE: "paper" } as ReturnType<
          typeof configManager.get
        >);
      const risk = await import("../src/lib/learning/analysis");
      jest
        .spyOn(risk, "researchRisk")
        .mockResolvedValue({ killed: true } as Awaited<
          ReturnType<typeof risk.researchRisk>
        >);
      const usage = await import("../src/lib/grok/usage");
      const limits = { budgetUsd: 0.5, perMinute: 6, perDay: null };
      const id = usage.reserveRequest("grok-4.3", limits);
      usage.recordUsage(id, "grok-4.3", {
        prompt_tokens: 100,
        completion_tokens: 10,
        cost_in_usd_ticks: 4950000000,
      });
      const store = await import("../src/lib/learning/store");
      const structured = jest.fn(() => {
        usage.reserveRequest("grok-4.3", limits, 1024, 12288, true);
        return { answers: [answer] };
      });
      jest
        .spyOn(store, "learningGrok")
        .mockReturnValue({ structured } as unknown as ReturnType<
          typeof store.learningGrok
        >);
      const { step, history } = await import("../src/lib/learning/exam");
      fs.writeFileSync(
        path.join(directory, ".grok-usage", "knowledge-exams.json"),
        JSON.stringify([
          {
            id: "first",
            status: "Complete",
            items: [item, { ...item, id: 2 }],
            answers: [
              { id: 1, correct: false },
              { id: 2, correct: true },
            ],
          },
        ]),
      );
      const run = await step("retest", "first");
      expect(run.status).toBe("Budget paused");
      expect(run.items).toHaveLength(1);
      await step("tick", run.id);
      expect(structured).toHaveBeenCalledTimes(1);
      jest.setSystemTime(new Date("2026-12-20T00:00:01Z"));
      expect((await step("tick", run.id)).status).toBe("Complete");
      expect(history()[0].answers[0].correct).toBe(true);
      expect(history()).toHaveLength(2);
    });
  } finally {
    jest.useRealTimers();
    cwd.mockRestore();
    if (env === undefined) delete process.env.ENABLE_ORDERS;
    else process.env.ENABLE_ORDERS = env;
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
