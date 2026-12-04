import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Prisma } from "@prisma/client";
import { isDeepStrictEqual } from "node:util";
import { db } from "../src/lib/learning/db";
import { normalizeExcerpt } from "../src/lib/learning/excerpts";
import { educationalReviewSchema, evidenceStatus, matchingTopics, topicSchema } from "../src/lib/learning/knowledge-evidence";
import { retrieveKnowledge } from "../src/lib/learning/knowledge";
import { citationTimes, videoTime } from "../src/lib/learning/timestamps";
import { collectionId, sectionSchema } from "../src/lib/learning/types";
import { transcriptWords } from "../src/lib/learning/verification";
import type { z } from "zod";

type Topic = z.infer<typeof topicSchema>;
type Review = [id: string, statement: string, topics: Topic[], replacementExcerpt?: string];
// These dispositions apply to the educational wording below. Original findings and strategy fields are preserved.
const reviewed: Review[] = [
  ["cmx7ji26t010a10s47oqtm6h4", "The lesson calls an uptrend bullish market structure and a downtrend bearish market structure.", ["Market Structure"]],
  ["cmx7jkk0p010w10s4j9mgocw7", "The lesson describes bearish structure as a sequence of lower lows and lower highs.", ["Market Structure"]],
  ["cmx7jm17p011e10s4ofwgz8ge", "The lesson looks for a sequence of higher highs and higher lows in bullish structure.", ["Market Structure"]],
  ["cmx7jm17p011f10s4rpuyg339", "In the higher-high and higher-low example, the instructor looks for a close under the most recent low.", ["Break of Structure", "Market Structure", "Complete TJR Strategy"]],
  ["cmx8ysca800oc2dqmdpsqj4xp", "The lesson defines liquidity as resting orders.", ["Liquidity"]],
  ["cmx6lp0j6001saeiqk8bjo0jw", "The instructor illustrates a move above a high that can fill orders before price moves lower.", ["Liquidity Sweeps", "Liquidity", "Complete TJR Strategy"]],
  ["cmx7gue6t00gs10s49pn2bkcf", "The bullish example uses the gap between the first candle's upper wick and the third candle's lower wick.", ["Fair Value Gaps"]],
  ["cmx7gwyvh00hi10s4acm6xbyg", "The first and third candle colors are immaterial to the wick comparison.", ["Fair Value Gaps"]],
  ["cmx7hqwkd00j810s4mkqd64fs", "The bearish example compares the first candle's bottom wick with the third candle's top wick.", ["Fair Value Gaps"]],
  ["cmx6m5o3n006aaeiqqvm76r3u", "A candle close below the lower edge invalidates the bullish gap in the example.", ["Inverse Fair Value Gaps"]],
  ["cmx6m33to005kaeiqw67mg0q8", "In the example, closing above the gap inverts its continuation confluence.", ["Inverse Fair Value Gaps"]],
  ["cmx6kulre00lk13w8kz0p5dut", "The instructor identifies the midpoint of the recent swing range as a continuation confluence.", ["Equilibrium", "Complete TJR Strategy"],
    "All that it does is it identifies the 50% mark from the most recent swing low up to the most recent swing high within a trend as a continuation confluence."],
  ["cmx6kulre00li13w8gd1kbbsk", "After moving below equilibrium in the long example, the instructor describes the price range as discounted.", ["Equilibrium"]],
  ["cmx6kdk8e0016hcai2topur8r", "The divergence example compares one market making a lower low with Nasdaq holding a higher low.", ["SMT Divergence"]],
  ["cmx6ju6l800bg13w8096mj00z", "The time theory lesson describes a 9:50 to 10:10 entry period.", ["Time Theory", "Entry", "Complete TJR Strategy"]],
  ["cmx6k0qm100d113w8ax9gw4ng", "In this example, the instructor describes upward manipulation between 9:30 and 9:50.", ["Time Theory"]],
  ["cmx8zu5rz01882dqm8tvpmumk", "The chart setup lesson sets the timezone to New York time.", ["Time Theory"],
    "we are going to set our time zone to New York time."],
  ["cmx8xrh7q00cw2dqm63vocjyp", "Previous-day highs and lows are discussed as significant liquidity draws.", ["Liquidity", "Exit", "Complete TJR Strategy"]],
  ["cmx8xvc3400dv2dqm78ewwvqj", "The instructor discusses session highs and lows as potential entry and exit levels.", ["Entry", "Exit", "Liquidity"]],
  ["cmx8yz58900rt2dqmkk27nboe", "In the illustrated uptrend, a stop below the low protects against a break in market structure.", ["Risk Management", "Stop-loss placement", "Complete TJR Strategy"]],
  ["cmx8z4y4z00ut2dqmqd023gns", "In the illustrated short, the instructor describes traders placing the stop above the high.", ["Risk Management", "Stop-loss placement", "Complete TJR Strategy"]],
  ["cmx6geu7o003a6s5yrzu4yrqm", "In the example, a higher-timeframe downtrend and downside liquidity draws informed the instructor's bearish daily bias.", ["Daily Bias", "Complete TJR Strategy"],
    "So, coming into today, my bias was bearish. Why? Because on the high time frame, we had a whole bunch of draws and liquidity to the downside. And on the high time frame, we were forming a downtrend."],
  ["cmx6g1sqb00tew35jiebe7tsa", "The instructor describes sticking to a strategy as taking trades only when that strategy presents itself.", ["Trading Psychology", "Entry", "Complete TJR Strategy"],
    "It means only taking a trade when your strategy presents itself"],
  ["cmx6g5peq0002zc5px78qamfr", "The instructor recommends keeping risk consistent and small enough to withstand consecutive losses.", ["Risk Management", "Trading Psychology"],
    "Like use a consistent risk that is not going to blow your account if you lose a couple trades in a row."],
  ["cmx6kzusg00n413w8ke3sc4o4", "For an uptrend, the lesson measures equilibrium from the most recent low to the most recent high.", ["Equilibrium"]],
  ["cmx6l24tn00nn13w8b0k62ouf", "For a downtrend, the lesson measures equilibrium from the most recent high to the most recent low.", ["Equilibrium"]],
  ["cmx7j2ipw00vs10s4ruuy5db0", "In the chart example the earlier retrace already balanced the gap.", ["Fair Value Gaps"]],
  ["cmx7j2ipw00vt10s4z3em1am4", "The instructor removes the previously balanced gap from the chart in this example.", ["Fair Value Gaps"]],
  ["cmx7iwafc00ub10s4on600pjk", "The lesson illustrates two consecutive bearish fair value gaps.", ["Fair Value Gaps"]],
  ["cmx7jcx2d00yt10s4gx7kpsxw", "The lesson treats two directly stacked gaps as initially valid in this example.", ["Fair Value Gaps"]],
  ["cmx6k9vbm000ahcaiq33orxt4", "When discussing bearish SMT, the instructor says divergence is useful in the context of a sweep of liquidity draws.", ["SMT Divergence"]],
  ["cmx6lca29000swwifzjawiq4y", "A bearish continuation example illustrates equilibrium and a fair value gap as concurrent confluences.", ["Equilibrium", "Entry", "Complete TJR Strategy"]],
  ["cmx6lu5xe003aaeiq2caz4iwk", "A lesson example sequences a move into liquidity, confirmation, and a retrace into a fair value gap before trend continuation.", ["Entry", "Complete TJR Strategy"],
    "we push up into liquidity. We get the confirmation and as of 2 days ago we learned fair value gap. So if there's a fair value gap right here boom we push into the fair value gap and then we see a continuation of the trend."],
  ["cmx8y1rng00fo2dqmsel9ccgn", "The example uses low-resistance liquidity draws as exits.", ["Exit", "Complete TJR Strategy"]],
  ["cmx8yqvdx00ni2dqm2p4kk45t", "The lesson illustrates looking toward lows after a sweep of highs and toward highs after a sweep of lows.", ["Liquidity Sweeps", "Exit", "Complete TJR Strategy"],
    "we sweep out highs, we're looking for sells down to lows. We sweep out lows, we're looking for buys up to highs."],
  ["cmx8z6vtb00vu2dqmr569jkh2", "The order-flow example distinguishes longs selling to exit from new shorts selling below the low.", ["Liquidity"],
    "forced to sell their positions back for a loss. There are also traders that when this low gets pushed underneath that are entering into short positions because they think price is going to go lower."],
  ["cmx9094mk01gv2dqmt2qzk8vo", "The chart lesson identifies successive higher highs and higher lows in the uptrend example.", ["Market Structure"],
    "Higher high. Higher low. Higher high. Higher low. We had the COVID move down"],
];

const rejected = new Map([
  ["cmx8y1rng00fp2dqmpzrz9qmw", "The fragment points to a chart location without identifying the level or an educational exit rule. The repeated phrase also lacks a unique citation."],
  ["cmx7f5sfn0023k0b653gmm4im", "The claim omits the second stacked gap. The lesson says the first close is insufficient to imply reversal while the second gap remains valid."],
  ["cmx7jac8q00y110s4wnqhb4lv", "The statement omits the example's identifying condition, a close above the prior high without balancing this gap."],
]);

function auditEvent(subject: string, detail: Prisma.InputJsonObject, version: unknown = detail) {
  return { id: createHash("sha256").update(JSON.stringify([subject, version])).digest("hex"), subject, detail };
}

async function main() {
  const sources = await db.learningSource.findMany({ where: { collectionId }, include: { findings: true } });
  const findings = sources.flatMap((source) => source.findings);
  const changes: Prisma.PrismaPromise<unknown>[] = [];
  const events: ReturnType<typeof auditEvent>[] = [];
  const findingById = new Map(findings.map((finding) => [finding.id, finding]));
  const relations = new Map<string, number>();
  for (const line of readFileSync("scripts/tjr-relation-reviews.tsv", "utf8").trim().split("\n")) {
    const [kind, first, second, disposition, reason] = line.split("\t");
    const hasFlag = (from: string, to: string) => {
      const flags = findingById.get(from)?.relations as { findingId: string; kind: string }[] | null;
      return flags?.some((flag) => flag.findingId === to && flag.kind === kind);
    };
    if (!findingById.has(first) || !findingById.has(second) ||
      (!hasFlag(first, second) && !hasFlag(second, first))) throw new Error(`Missing ${kind} flag for ${first} and ${second}`);
    const subject = [kind, first, second].join(":");
    if (relations.has(subject)) throw new Error(`Repeated relation review for ${subject}`);
    relations.set(subject, 1);
    events.push(auditEvent(subject, { kind, findingIds: [first, second], disposition, reason }));
  }
  const records: { id: string; topics: Topic[]; status: string; [key: string]: unknown }[] = [];
  const dispositions = new Set<string>();
  for (const source of sources) {
    const sections = sectionSchema.array().parse(source.sections);
    const resolve = citationTimes(sections);
    const transcript = normalizeExcerpt(transcriptWords(source.rawTranscript ?? sections.map(({ text }) => text).join("\n")));
    for (const finding of source.findings) {
      const row = reviewed.find(([id]) => id === finding.id);
      const quotation = row?.[3] ?? finding.quotation;
      const seconds = resolve(quotation);
      const transcriptMatch = transcript.includes(normalizeExcerpt(transcriptWords(quotation))) && !!quotation.trim();
      records.push({
        id: finding.id, sourceId: source.id, category: finding.category,
        status: evidenceStatus(finding), transcriptMatch, timestampMatch: seconds !== null && seconds === finding.seconds,
        support: (finding.verification as { support?: string } | null)?.support ?? "unreviewed",
        topics: matchingTopics([finding.category, finding.statement, source.title]), relations: finding.relations,
        duplicateKey: JSON.stringify([finding.category, normalizeExcerpt(finding.statement)]),
        oldTopics: topicSchema.options.filter((topic) => finding.statement.toLowerCase().includes(topic.toLowerCase())),
      });
      const rejection = rejected.get(finding.id);
      if (!row && !rejection) continue;
      if (row && (finding.provenance !== "source" || seconds === null || !transcriptMatch ||
        (finding.seconds !== seconds && !row[3]))) throw new Error(`Citation validation failed for ${finding.id}`);
      dispositions.add(finding.id);
      const educationalReview = educationalReviewSchema.parse(row ? {
        status: "verified", statement: row[1], topics: row[2],
        ...(row[3] && seconds !== null ? { citation: { quotation, seconds, locator: videoTime(seconds) } } : {}),
      } : { status: "rejected", reason: rejection });
      const unchanged = isDeepStrictEqual(educationalReview, finding.educationalReview);
      const previous = educationalReviewSchema.safeParse(finding.educationalReview);
      if (!unchanged && previous.success && previous.data.status !== "pending" &&
          !process.argv.includes("--update-dispositions")) throw new Error(`Existing educational disposition for ${finding.id}`);
      events.push(auditEvent(finding.id, {
        educationalReview, sourceId: source.id, lesson: source.title, url: source.url,
        citation: { quotation, seconds, locator: seconds === null ? finding.locator : videoTime(seconds), transcriptMatch },
        original: { statement: finding.statement, quotation: finding.quotation, seconds: finding.seconds,
          locator: finding.locator, ...(unchanged ? {} : { previousReview: finding.educationalReview as Prisma.InputJsonValue ?? null }) },
      }, educationalReview));
      if (!unchanged) changes.push(db.learningFinding.update({ where: { id: finding.id, revision: finding.revision },
        data: { educationalReview, revision: { increment: 1 } } }));
    }
  }
  if (dispositions.size !== reviewed.length + rejected.size) throw new Error("Missing reviewed finding.");
  if (process.argv.includes("--apply")) {
    await db.$transaction([...changes, db.educationalReviewEvent.createMany({ data: events, skipDuplicates: true })]);
  }
  const probes = await Promise.all(topicSchema.options.map(async (topic) => {
    const eligible = await retrieveKnowledge([topic], [], findings.length);
    const returned = await retrieveKnowledge([topic]);
    const excluded = records.filter((row) => row.topics.includes(topic) && !eligible.some(({ id }) => id === row.id));
    return { topic, eligible: eligible.length, returned: returned.map(({ id }) => id),
      excluded: excluded.reduce<Record<string, number>>((counts, row) => {
        const reason = dispositions.has(row.id) ? "verified-on-other-topics" : row.status;
        counts[reason] = (counts[reason] ?? 0) + 1;
        return counts;
      }, {}) };
  }));
  console.log(JSON.stringify({ findings: findings.length, reviewed: dispositions.size, changes: changes.length, relationReviews: relations.size, probes, records }, null, 2));
}

void main().finally(() => db.$disconnect());
