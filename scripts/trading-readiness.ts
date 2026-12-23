import { loadEnvConfig } from "@next/env";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import {
  timeframes,
  type Stock,
  type Candle,
  type HistoricalSchedule,
} from "../src/lib/ibkr/market-types";
loadEnvConfig(process.cwd(), true);
const symbols = ["SPY", "QQQ", "AAPL", "NVDA", "TSLA", "MSFT"];
async function main() {
  const { db, selectedRules } = await import("../src/lib/learning/store");
  const { researchRisk, analyze } = await import(
    "../src/lib/learning/analysis"
  );
  const { inspectSeries, summarizeJournal } = await import(
    "../src/lib/research/readiness"
  );
  const { dashboard } = await import("../src/lib/learning/adaptive");
  const { collectionId } = await import("../src/lib/learning/types");
  const { topicSchema } = await import(
    "../src/lib/learning/knowledge-evidence"
  );
  const { retrieveKnowledge } = await import("../src/lib/learning/knowledge");
  const { citationTimes } = await import("../src/lib/learning/timestamps");
  const risk = await researchRisk();
  if (
    !risk.killed ||
    process.env.TRADING_MODE !== "paper" ||
    process.env.ENABLE_ORDERS !== "false"
  )
    throw Error("Unsafe configuration");
  const sources = await db.learningSource.findMany({
    where: { collectionId },
    select: { id: true, sections: true },
  });
  const times = new Map(
    sources.map((s) => [
      s.id,
      citationTimes(
        s.sections as import("../src/lib/learning/types").Section[],
      ),
    ]),
  );
  const refs = (
    await retrieveKnowledge([...topicSchema.options], [], 1000)
  ).filter((r) => times.get(r.sourceId)?.(r.quotation) === r.seconds);
  const findings = await db.learningFinding.findMany({
    where: { source: { collectionId } },
    select: { id: true, approval: true },
  });
  const rules = await selectedRules(
    findings.filter((f) => f.approval === "approved").map((f) => f.id),
  );
  if (rules.length)
    throw Error(
      "Approved rules changed. Select a pinned strategy for the next assessment.",
    );
  const adaptive = dashboard();
  const { history } = await import("../src/lib/learning/exam");
  const baseline = history().find((r) => r.started === adaptive.scores[0]?.at);
  const groups: Record<string, { correct: number; total: number }> = {};
  for (const item of baseline?.items ?? []) {
    const name = item.practical
      ? "Practical · " + item.key
      : item.evidence.lesson.replace(/^Path to Profitability: /, "");
    const group = (groups[name] ??= { correct: 0, total: 0 });
    group.total++;
    if (baseline?.answers.find((a) => a.id === item.id)?.correct)
      group.correct++;
  }
  const now = Date.now();
  function read<T>(symbol: string, frame: string) {
    const record = JSON.parse(
      readFileSync(
        process.argv[2] + "/" + symbol + "-" + frame + ".json",
        "utf8",
      ),
    ) as { stock: Stock; data: T };
    if (record.stock.symbol !== symbol || record.stock.currency !== "USD")
      throw Error("Instrument mismatch");
    return record;
  }
  const markets = [];
  for (const symbol of symbols) {
    const { stock, data: schedule } = read<HistoricalSchedule>(
      symbol,
      "schedule",
    );
    const peer = symbol === "SPY" ? "QQQ" : "SPY";
    const series = timeframes.map((frame) =>
      inspectSeries(
        read<Candle[]>(symbol, frame).data,
        read<Candle[]>(peer, frame).data,
        schedule,
        frame,
        now,
      ),
    );
    const decision = await analyze(stock, [], false);
    const one = read<Candle[]>(symbol, "1m").data;
    const five = read<Candle[]>(symbol, "5m").data;
    const daily = read<Candle[]>(symbol, "1d").data.at(-1)!;
    const paired = five.flatMap((b) =>
      one
        .filter((c) => Date.parse(c.time) === Date.parse(b.time) + 240000)
        .map((c) => c.close === b.close),
    );
    const comparison = {
      overlap: paired.length,
      disagreements: paired.filter((x) => !x).length,
      minuteClose: one.at(-1)!.close,
      dailyClose: daily.close,
    };
    markets.push({
      symbol,
      peer,
      series,
      comparison,
      action: decision.action,
      reason: decision.explanation,
    });
  }
  if (markets.some((m) => m.action !== "HOLD"))
    throw Error("Unexpected proposal without approved rules");
  const journal = summarizeJournal([], 0, []);
  const report = {
    journal,
    groups,
    at: new Date(now).toISOString(),
    risk,
    findings: findings.length,
    drafts: findings.filter((f) => f.approval === "draft").length,
    approved: rules.length,
    refs,
    markets,
    exam: adaptive.scores[0],
    remaining: adaptive.remaining,
    weak: adaptive.gaps.map((g) => g.concept),
  };
  const path = ".local/trading-readiness.json";
  writeFileSync(path + ".tmp", JSON.stringify(report, null, 2), {
    mode: 0o600,
  });
  renameSync(path + ".tmp", path);
  console.log(report.at, refs.length, report.drafts, report.exam, report.weak);
  for (const m of markets)
    console.log(
      m.symbol,
      m.action,
      m.series.map((s) => [
        s.frame,
        s.bars,
        s.invalid,
        s.gaps,
        s.missing,
        s.aligned,
        s.holdout,
      ]),
    );
  await db.$disconnect();
  return report;
}
export type ReadinessReport = Awaited<ReturnType<typeof main>>;
void main().catch((e) => {
  console.error(e.name, e.code ?? "Readiness check failed");
  process.exitCode = 1;
});
