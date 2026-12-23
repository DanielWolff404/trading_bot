import { loadEnvConfig } from "@next/env";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { report } from "../src/lib/learning/market-assessment";
import { topicSchema } from "../src/lib/learning/knowledge-evidence";
import { sectionSchema } from "../src/lib/learning/types";
import { citationTimes } from "../src/lib/learning/timestamps";
import {
  symbols,
  universe,
  validateMinutes,
} from "../src/lib/research/v2-data";
import type { HistoricalSession, Candle } from "../src/lib/ibkr/market-types";
import { observe } from "../src/lib/research/intelligence/observe";
import {
  packet,
  assessmentGate,
} from "../src/lib/research/intelligence/review";
import { settlement } from "../src/lib/shadow/costs";
loadEnvConfig(process.cwd(), true);
const root = ".local/intelligence/";
const read = (file: string) =>
  JSON.parse(readFileSync(".local/" + file + ".json", "utf8"));
async function run() {
  const { db } = await import("../src/lib/learning/db");
  const { retrieveKnowledge } = await import("../src/lib/learning/knowledge");
  const risk = await db.researchRisk.findUniqueOrThrow({ where: { id: 1 } });
  assert(
    process.env.TRADING_MODE === "paper" &&
      process.env.ENABLE_ORDERS === "false" &&
      (risk.settings as { killed?: boolean }).killed === true,
  );
  const assessment = report();
  const gate = assessmentGate(assessment);
  const refs = await retrieveKnowledge(topicSchema.options, [], 500);
  const sources = await db.learningSource.findMany({
    where: { id: { in: [...new Set(refs.map((x) => x.sourceId))] } },
    select: { id: true, sections: true },
  });
  const clocks = new Map(
    sources.map((x) => [
      x.id,
      citationTimes(sectionSchema.array().parse(x.sections)),
    ]),
  );
  const verified = refs.filter(
    (x) => clocks.get(x.sourceId)?.(x.quotation) === x.seconds,
  );
  const evidence = read("market-audit/references") as typeof verified;
  assert(
    evidence.length === 37 &&
      evidence.every((x) =>
        verified.some(
          (y) =>
            y.id === x.id &&
            y.sourceId === x.sourceId &&
            y.quotation === x.quotation &&
            y.seconds === x.seconds,
        ),
      ),
  );
  const internal = read("market-audit/sources")[
    "Advanced Liquidity Concepts 51:59"
  ];
  assert.equal(clocks.get(evidence[31].sourceId)?.(internal), 3119);
  const citations = [
    ...evidence.map(({ id, title, seconds, quotation }) => ({
      id,
      title,
      seconds,
      quotation,
    })),
    {
      id: "internal-3119",
      title: evidence[31].title,
      seconds: 3119,
      quotation: internal,
    },
  ];
  const replay = read("shadow-repair/original") as {
    archive: string;
    trades: {
      symbol: string;
      entry: string;
      price: number;
      quantity: number;
      risk: number;
      reason: string;
      net: number;
    }[];
  };
  const digest = createHash("sha256");
  const load = (key: string) => {
    const raw = readFileSync(".local/ghost-v2/" + key + ".json", "utf8");
    digest.update(raw);
    return JSON.parse(raw);
  };
  let sessions: HistoricalSession[] = [];
  for (const s of symbols) {
    const list = load(s + "-schedule").data.sessions.filter(
      (x: HistoricalSession) =>
        x.refDate >= "20260406" && x.refDate <= "20261218",
    );
    assert(
      list.length === 180 &&
        list.every((x: HistoricalSession) => /^2026\d{4}$/.test(x.refDate)),
    );
    if (sessions.length) assert.deepEqual(list, sessions);
    sessions = list;
  }
  const previous = new Map<string, Candle[]>();
  const rows = [];
  let sample;
  for (const day of sessions) {
    const today = new Map<string, Candle[]>();
    for (const s of symbols) {
      const data = load(s + "-" + day.refDate);
      assert(
        data.request.stock.conId === universe[s] &&
          data.request.timeframe === "1m",
      );
      validateMinutes(day, data.data, Date.UTC(2026, 11, 19));
      today.set(s, data.data);
    }
    for (const t of replay.trades.filter(
      (x) => x.entry.slice(0, 10).replace(/-/g, "") === day.refDate,
    )) {
      const peer = t.symbol === "SPY" ? "QQQ" : "SPY";
      const all = today.get(t.symbol)!,
        i = all.findIndex((c) => c.time === t.entry);
      assert(i >= 21 && all[i].open === t.price);
      const bars = all.slice(0, i),
        cutoff = Date.parse(t.entry);
      const o = observe(
        bars,
        today.get(peer)!.slice(0, i),
        previous.get(t.symbol) ?? [],
        cutoff,
      );
      const signal = bars[i - 1],
        priorHigh = Math.max(...bars.slice(-21, -1).map((c) => c.high));
      const target = t.price + 2 * (t.price - signal.low);
      const debit = settlement("original", t.price, t.quantity, true);
      const planned =
        debit - settlement("original", signal.low, t.quantity, false);
      assert(Math.abs(planned - t.risk) < 1e-6);
      const netR =
        (settlement("original", target, t.quantity, false) - debit) / planned;
      if (!sample && o.external && o.higher[0].direction !== "unknown")
        sample = packet(o, citations, t.symbol, peer, {
          entry: t.price,
          stop: signal.low,
          target,
          netR,
          costModel: "original shadow costs, development only",
        });
      // Labels exist only in this offline study, after observations and packet construction.
      const after = all.slice(i, i + 5);
      rows.push({
        symbol: t.symbol,
        cutoff: t.entry,
        window:
          i < 40
            ? "09:50-10:10"
            : i < 150
              ? "10:10-12:00"
              : i < 270
                ? "12:00-14:00"
                : "14:00-close",
        five: o.higher[0].direction,
        fifteen: o.higher[1].direction,
        bias: o.higher[1].bias,
        swingBreak: o.events.some((e) => e.type === "BOS" && e.side === "up"),
        confirmed: !!o.continuation[0]?.confirmed,
        netR,
        failed:
          after.length === 5 ? after.some((x) => x.close <= priorHigh) : null,
        stopped: t.reason === "Protective stop",
        net: t.net,
      });
    }
    for (const [s, bars] of today) previous.set(s, bars);
  }
  assert.equal(digest.digest("hex"), replay.archive);
  assert(rows.length === 366 && sample);
  const summary = {
    gate,
    assessment: {
      id: assessment.review,
      state: assessment.state,
      scored: assessment.results.filter((x) => x.checks).length,
      reviewed: assessment.results.filter((x) => x.human).length,
    },
    evidence: citations.length,
    archive: replay.archive,
  };
  mkdirSync(root, { recursive: true });
  for (const [file, value] of Object.entries({ summary, sample, rows }))
    writeFileSync(root + file + ".json", JSON.stringify(value, null, 2), {
      mode: 0o600,
    });
  writeFileSync(
    root + "diagnostics.csv",
    [
      Object.keys(rows[0]).join(","),
      ...rows.map((r) => Object.values(r).join(",")),
    ].join("\n") + "\n",
    { mode: 0o600 },
  );
  console.log(summary);
}
run().catch((e) => {
  console.error(
    "Study stopped",
    e.name,
    e.stack
      ?.split("\n")
      .filter((line: string) => line.includes("intelligence-study.ts:"))
      .slice(0, 1),
  );
  process.exitCode = 1;
});
