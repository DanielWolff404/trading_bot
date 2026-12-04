import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { configManager } from "../src/config";
import { availableBudgetUsd, estimateUsd, getUsage, GrokLimitError, maxOutputTokens, maxReservedInputTokens, prioritizeAssessment } from "../src/lib/grok/usage";
import { GrokApiError } from "../src/lib/grok/client";
import { diagnosticStocks } from "../src/lib/ibkr/market-types";
import { researchRisk } from "../src/lib/learning/analysis";
import { db } from "../src/lib/learning/db";
import { answerCourseQuestion } from "../src/lib/learning/education";
import { evaluate, marketStructure, through } from "../src/lib/learning/engine";
import { retrieveKnowledge } from "../src/lib/learning/knowledge";
import { topicSchema } from "../src/lib/learning/knowledge-evidence";
import { readHistory } from "../src/lib/research/history";
import type { events } from "../src/lib/learning/types";

const aliases: Record<string, string> = { "Entry conditions": "Entry", "Exit conditions": "Exit", "Complete TJR strategy": "Complete TJR Strategy" };
const cases: { cutoff: string; event?: typeof events[number]; level?: number }[] = [
  { cutoff: "15:00", event: "sweptHigh" }, { cutoff: "16:25", event: "sweptLow" },
  { cutoff: "15:20", event: "bearishBOS" }, { cutoff: "16:00", event: "bullishBOS" },
  { cutoff: "15:25", event: "bearishFVG" }, { cutoff: "16:55", event: "bullishFVG" },
  { cutoff: "17:05", event: "bearishIFVG" }, { cutoff: "15:00", level: 738.81 },
  { cutoff: "15:05" },
];

async function main() {
  const report = readFileSync("docs/tjr-knowledge-assessment-2026-12-04.md", "utf8");
  const questionMatches = [...report.matchAll(/^(\d+)\. \*\*(.+?)\*\*\. (.+)$/gm)];
  const keyEnd = report.indexOf("\n## Strategy comprehension");
  const questions = questionMatches.map(([line, number, label, question], index) => {
    const start = questionMatches[index].index! + line.length;
    return {
      number: Number(number), topic: topicSchema.parse(aliases[label] ?? label), question,
      independentKey: report.slice(start, questionMatches[index + 1]?.index ?? keyEnd).trim(),
    };
  });
  if (questions.length !== 30) throw new Error("The original exam must contain 30 questions.");
  const probes = await Promise.all(topicSchema.options.map(async (topic) => ({
    topic, retrieved: (await retrieveKnowledge([topic])).length,
  })));
  const stock = diagnosticStocks.find(({ symbol }) => symbol === "SPY")!;
  const date = "2026-12-02";
  const history = await readHistory(stock, ["5m"], { start: `${date}T14:30:00Z`, end: `${date}T20:00:00Z` });
  const candles = history["5m"] ?? [];
  const windows = cases.map(({ cutoff, event, level }) => {
    const end = Date.parse(`${date}T${cutoff}:00Z`);
    const bars = through(candles, "5m", end).slice(-6);
    if (bars.length !== 6 || bars.some((bar, index) => bar.volume === null ||
      Date.parse(bar.time) !== end - (6 - index) * 300_000)) throw new Error(`Incomplete window for ${cutoff}`);
    const structure = marketStructure(bars)!;
    const detectors = Object.entries(structure.events).filter(([name, present]) => present && /(?:BOS|swept|FVG)/.test(name));
    const passed = event ? evaluate([{ id: event, category: "example",
      condition: { kind: "event", event, lookback: 5, timeframe: "5m" } }], history, end)[0].matched === true :
      level === undefined ? !detectors.length : Math.abs(structure.equilibrium - level) < 1e-8 && structure.events.aboveEquilibrium;
    return { cutoff, bars, passed };
  });
  const instruments = await db.historicalCandle.groupBy({ by: ["conId"], _count: { _all: true } });
  const { model, ...limits } = configManager.getGrokConfig();
  const usage = getUsage(limits);
  const available = availableBudgetUsd(usage);
  const reserve = estimateUsd(model, maxReservedInputTokens, maxOutputTokens);
  const killed = (await researchRisk()).killed;
  console.log(JSON.stringify({ probes, questions: questions.length, candles: candles.length, instruments,
    replay: windows.map(({ cutoff, passed }) => ({ cutoff, passed })), killed, budget: usage.limits.budgetUsd,
    available, reserve, resetsAt: usage.resetsAt }, null, 2));
  const batch = process.argv.includes("--assessment");
  const live = process.argv.find((arg) => arg.startsWith("--question=") || arg.startsWith("--window="));
  if (!live && !batch) return;
  if (!killed || configManager.get().TRADING_MODE !== "paper" || process.env.ENABLE_ORDERS !== "false" || usage.limits.budgetUsd > 0.5) throw new Error("Assessment safety settings differ from the requested state.");
  if (available < reserve) throw new Error("Insufficient budget for the guarded assessment request.");
  if (probes.some(({ retrieved }) => !retrieved)) throw new Error("A course topic has no verified evidence.");
  const answerQuestion = async (question: typeof questions[number]) => {
    const topics = question.number === 27
      ? topicSchema.array().parse([question.topic, "Daily Bias", "Stop-loss placement", "Time Theory", "Exit"])
      : [question.topic];
    const answer = await answerCourseQuestion({ question: question.question, topics }, {
      archive: { symbol: stock.symbol, instrumentCount: instruments.length },
    }, true);
    if (!answer.providerCalled) throw new Error(`Question ${question.number} lacked verified evidence.`);
    return { question, answer };
  };
  const answerWindow = async (window: typeof windows[number]) => {
    const answer = await answerCourseQuestion({
      question: "Using the last completed candle and the five prior bars, identify any liquidity sweep, close beyond the prior range, wick gap, or gap inversion. " +
        "Calculate the prior range midpoint and identify gaps in the evidence, including whether SMT can be tested.",
      topics: ["Liquidity Sweeps", "Break of Structure", "Fair Value Gaps", "Inverse Fair Value Gaps", "Equilibrium"],
    }, { symbol: stock.symbol, timeframe: "5m", cutoff: `${date}T${window.cutoff}:00Z`, bars: window.bars }, true);
    if (!answer.providerCalled) throw new Error("The archive exercise lacked verified evidence.");
    return { answer, window, independentEngine: marketStructure(window.bars) };
  };

  if (batch) {
    if (windows.some(({ passed }) => !passed)) throw new Error("An archived assessment scenario failed preflight.");
    const requestedDay = process.argv.find((arg) => arg.startsWith("--utc-day="))?.split("=")[1];
    if (requestedDay !== usage.day) throw new Error("The assessment is outside its scheduled UTC day.");
    const directory = join(".grok-usage", "tjr-assessment");
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const tasks = [
      ...questions.map((question) => ({ id: `question-${question.number}`, run: () => answerQuestion(question) })),
      ...windows.map((window, index) => ({ id: `window-${index + 1}`, run: () => answerWindow(window) })),
    ];
    const deadline = Math.min(Date.now() + 30 * 60_000, Date.parse(usage.resetsAt));
    prioritizeAssessment(deadline);
    try {
      for (const task of tasks) {
        const path = join(directory, `${task.id}.json`);
        if (existsSync(path)) continue;
        while (Date.now() < deadline) {
          if (!(await researchRisk()).killed) throw new Error("The Emergency Kill Switch is disabled.");
          try {
            const result = await task.run();
            writeFileSync(`${path}.tmp`, JSON.stringify(result, null, 2), { mode: 0o600, flag: "wx" });
            renameSync(`${path}.tmp`, path);
            console.log(`Saved ${task.id}`);
            break;
          } catch (error) {
            if (error instanceof GrokLimitError && error.kind !== "local_rate_limit") throw error;
            const canRetry = error instanceof GrokLimitError || error instanceof GrokApiError && error.status === 429;
            if (!canRetry) throw error;
            const wait = Math.max(1000, (error.retryAt ?? Date.now() + 2000) - Date.now());
            if (Date.now() + wait >= deadline) throw error;
            await delay(wait);
          }
        }
        if (!existsSync(path)) throw new Error(`Assessment paused before ${task.id}.`);
      }
    } finally {
      prioritizeAssessment(0);
    }
    return;
  }
  if (!live) return;
  const index = Number(live.split("=")[1]);
  if (live.startsWith("--question=")) {
    const question = questions.find(({ number }) => number === index);
    if (!question) throw new Error("Question must be 1 through 30.");
    console.log(JSON.stringify(await answerQuestion(question), null, 2));
    return;
  }
  const window = windows[index - 1];
  if (!window?.passed) throw new Error("Choose a verified window from 1 through 9.");
  console.log(JSON.stringify(await answerWindow(window), null, 2));
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Assessment failed.");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
