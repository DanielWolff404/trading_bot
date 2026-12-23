import { readFileSync, writeFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
import { db } from "../src/lib/learning/db";
import { retrieveKnowledge } from "../src/lib/learning/knowledge";
import { topicSchema } from "../src/lib/learning/knowledge-evidence";
import { sectionSchema } from "../src/lib/learning/types";
import { citationTimes, videoTime } from "../src/lib/learning/timestamps";
import {
  marketStructure,
  evaluate,
  type Rule,
} from "../src/lib/learning/engine";
import { bullish, pivots, sweep } from "../src/lib/research/ghost-v1";
import { aggregate, validateMinutes } from "../src/lib/research/v2-data";
import type { Candle, HistoricalSession } from "../src/lib/ibkr/market-types";
import { facts, prompt, size } from "./market-packet";
const dir = ".local/market-audit/";
const read = (key: string) =>
  JSON.parse(readFileSync(".local/ghost-v2/" + key + ".json", "utf8"));
const save = (key: string, data: unknown) => {
  const path = dir + key + ".json",
    body = JSON.stringify(data);
  if (existsSync(path)) assert.equal(readFileSync(path, "utf8"), body);
  else writeFileSync(path, body, { mode: 0o600, flag: "wx" });
};
type Case = {
  id: string;
  symbol: string;
  peer: string;
  date: string;
  cutoff: string;
  group: string;
  expected: unknown;
  market: unknown;
};
async function main() {
  const all = await retrieveKnowledge(topicSchema.options, [], 500);
  const sources = await db.learningSource.findMany({
    select: { id: true, sections: true },
  });
  const check = new Map(
    sources.map((s) => [
      s.id,
      citationTimes(sectionSchema.array().parse(s.sections)),
    ]),
  );
  const refs = all.filter(
    (r) => check.get(r.sourceId)?.(r.quotation) === r.seconds,
  );
  assert.equal(refs.length, 37);
  const selected = [7, 28, 4, 31, 2, 22, 3, 14, 15, 19, 11, 29].map(
    (i) => refs[i],
  );
  const excerpts = Object.fromEntries(
    selected.map((r) => [
      r.title
        .replace("Path to Profitability: ", "")
        .replace(" (Path to Profitability)", "") +
        " " +
        videoTime(r.seconds),
      r.quotation,
    ]),
  );
  const internal="always either looking to take out external liquidity, which is uh highs and lows, or fill [snorts] imbalances, which is internal liquidity, okay? Which is typically like fair value gaps and imbalances, okay?";
  assert.equal(check.get(refs[31].sourceId)?.(internal),3119);
  excerpts["Advanced Liquidity Concepts 51:59"]=internal;
  const cases: Case[] = JSON.parse(readFileSync(dir + "cases.json", "utf8"));
  assert.equal(cases.length, 100);
  const rows = cases.map((c) => {
    const cutoff = Date.parse(c.cutoff);
    const days: HistoricalSession[] = read(c.symbol + "-schedule")
      .data.sessions.filter((s: HistoricalSession) => s.refDate <= c.date)
      .slice(-4);
    assert(
      c.date >= "20260406" &&
        c.date <= "20261218" &&
        days.at(-1)?.refDate === c.date,
    );
    function load(symbol: string, d: HistoricalSession) {
      const { data, request } = read(symbol + "-" + d.refDate);
      assert.equal(request.stock.symbol, symbol);
      validateMinutes(d, data, Date.now());
      return (data as Candle[]).filter(
        (b) => Date.parse(b.time) + 60000 <= cutoff,
      );
    }
    const history = days.map((d) => load(c.symbol, d));
    const one = history.at(-1)!.slice(-21),
      peer = load(c.peer, days.at(-1)!).slice(-21);
    const five = history.flatMap((a) => aggregate(a, 5)).slice(-79),
      higher = history.flatMap((a) => aggregate(a, 15)).slice(-52);
    const prices = (a: Candle[]) =>
      a.map((b) => [b.open, b.high, b.low, b.close]);
    assert.deepEqual(
      {
        one: prices(one),
        five: prices(five),
        fifteen: prices(higher),
        peerHL: peer.map((b) => [b.high, b.low]),
      },
      c.market,
    );
    const s = marketStructure(one)!,
      e = s.events;
    const rules: Rule[] = (["bullishSMT", "bearishSMT"] as const).map(
      (event) => ({
        id: event,
        category: "entry",
        condition: { kind: "event", event, timeframe: "1m", lookback: 20 },
      }),
    );
    const [bull, bear] = evaluate(
      rules,
      { "1m": one, peer: { "1m": peer } },
      cutoff,
    );
    const zones = (inv: boolean) =>
      s.zones
        .filter((z) => (inv ? z.inverted : z.created) === one[20].time)
        .map((z) => ({
          index: one.findIndex((b) => b.time === z.created),
          side: (z.side === "bullish") !== inv ? "up" : "down",
          lo: z.low,
          hi: z.high,
        }));
    const observed = facts.parse({
      high: s.high,
      low: s.low,
      mid: Number(s.equilibrium.toFixed(7)),
      rangeBreak: e.bullishBOS ? "up" : e.bearishBOS ? "down" : "none",
      sweptHigh: e.sweptHigh,
      sweptLow: e.sweptLow,
      bullSMT: bull.matched,
      bearSMT: bear.matched,
      fvg: zones(false),
      ifvg: zones(true),
    });
    assert.deepEqual(observed, c.expected);
    const prior = five.slice(0, -1),
      bar = five[78];
    const low = pivots(prior, "low", true).at(-1),
      high = pivots(prior, "high", true).at(-1);
    const engine = marketStructure(five.slice(-21))!;
    return {
      id: c.id,
      group: c.group,
      observed,
      legacyBias: s.bias,
      legacyFiveBias: engine.bias,
      legacyFiveSweep: engine.events.sweptLow,
      rising: bullish(higher),
      low: low ?? null,
      high: high ?? null,
      sweep: !!sweep(prior, bar),
      noAnchor: !low || !high,
      bytes: size(prompt(c.market, excerpts)),
    };
  });
  console.log(
    "body range",
    Math.min(...rows.map((r) => r.bytes)),
    Math.max(...rows.map((r) => r.bytes)),
  );
  assert(rows.every((r) => r.bytes <= 11264));
  save("references", refs);
  save("sources", excerpts);
  const old=JSON.parse(readFileSync(dir+"comparison.json","utf8"));
  for (const [i,row] of rows.entries())assert.deepEqual({...row,bytes:old[i].bytes},old[i]);
  save("verified", rows);
}
main().catch((e) => {
  console.error(e.message.slice(0, 400));
  process.exitCode = 1;
});
