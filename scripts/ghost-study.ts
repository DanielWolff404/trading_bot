import { loadEnvConfig } from "@next/env";
import { readFileSync } from "node:fs";
import { synchronizedDays } from "../src/lib/research/ghost-data";
import {
  experiment,
  reviewDigest,
  researchOnly,
} from "../src/lib/research/ghost-v1";
loadEnvConfig(process.cwd(), true);
async function main() {
  const { db } = await import("../src/lib/learning/db");
  const risk = await db.researchRisk.findUniqueOrThrow({ where: { id: 1 } });
  if (
    (risk.settings as { killed: boolean }).killed !== true ||
    process.env.TRADING_MODE !== "paper" ||
    process.env.ENABLE_ORDERS !== "false"
  )
    throw Error("Unsafe state");
  const snapshot = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const days = synchronizedDays(snapshot, Date.now());
  console.log(
    experiment.name,
    days.length,
    days[0].refDate,
    days[62].refDate,
    days[63].refDate,
    days[89].refDate,
    snapshot.data.length,
  );
  if (!process.argv[3])
    console.log("HOLD — manual approval required", reviewDigest(snapshot));
  else
    console.log(
      JSON.stringify(researchOnly(snapshot, process.argv[3]), null, 2),
    );
}
main().catch((e) => {
  console.error(e.message.slice(-120));
  process.exitCode = 1;
});
