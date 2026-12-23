import { loadEnvConfig } from "@next/env";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { topicSchema } from "../src/lib/learning/knowledge-evidence";
import { sectionSchema } from "../src/lib/learning/types";
import { citationTimes } from "../src/lib/learning/timestamps";
loadEnvConfig(process.cwd(), true);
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
  assert.equal(new Set(citations.map((x) => x.id)).size, citations.length);
  writeFileSync(".local/prediction/evidence.json", JSON.stringify(citations));
  console.log(
    "Verified transcript timestamps",
    citations.length,
    "paper, orders disabled, kill switch active",
  );
}
void run();
