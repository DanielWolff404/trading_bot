import { loadEnvConfig } from "@next/env";
import {
  fingerprint,
  budget,
  canDispatch,
  reserve,
} from "../src/lib/learning/market-assessment";
import { z } from "zod";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import {
  instructions,
  name,
  prompt,
  response,
  size,
  tokens,
} from "./market-packet";
import { attemptOnce } from "./market-attempt";
import { getUsage, estimateUsd } from "../src/lib/grok/usage";
import { initializeGrokClient } from "../src/lib/grok/client";
loadEnvConfig(process.cwd(), true);
const root = ".local/market-audit/";
const read = (key: string) =>
  JSON.parse(readFileSync(root + key + ".json", "utf8"));
const save = (key: string, data: unknown) => {
  const path = root + key + ".json";
  writeFileSync(path + ".tmp", JSON.stringify(data), { mode: 0o600 });
  renameSync(path + ".tmp", path);
};
async function main() {
  const { configManager } = await import("../src/config");
  const { db } = await import("../src/lib/learning/db");
  const config = configManager.getGrokConfig();
  const { apiKey, model, perMinute, perDay, budgetUsd } = config;
  assert(model === "grok-4.3");
  const limits = { perMinute, perDay, budgetUsd };
  const refs = read("sources");
  const cases: { id: string; market: unknown }[] = read("cases");
  const numeric = (n: number, width: number) =>
    z.array(z.array(z.number().positive()).length(width)).length(n);
  const window = z.strictObject({
    one: numeric(21, 4),
    five: numeric(79, 4),
    fifteen: numeric(52, 4),
    peerHL: numeric(21, 2),
  });
  for (const item of cases) window.parse(item.market);
  assert.equal(Object.keys(refs).length, 13);
  const packets = cases.map(({ id, market }) => ({
    id,
    input: prompt(market, refs),
  }));
  assert.equal(packets.length, 100);
  assert.equal(new Set(packets.map((p) => p.input)).size, 100);
  assert(
    packets.every(
      (p, i) =>
        p.id === "M" + String(i + 1).padStart(3, "0") && size(p.input) <= 11264,
    ),
  );
  const review = fingerprint();
  assert.equal(reserve, estimateUsd(model, 12288, tokens));
  const usage = getUsage(limits);
  console.log({
    review,
    reserve,
    total: 100 * reserve,
    day: usage.day,
    estimated: usage.estimatedUsd,
    held: usage.reservedUsd,
    limits: usage.limits,
  });
  const guard = async () => {
    const risk = await db.researchRisk.findUniqueOrThrow({ where: { id: 1 } });
    assert(
      process.env.TRADING_MODE === "paper" &&
        process.env.ENABLE_ORDERS === "false" &&
        (risk.settings as { killed: boolean }).killed === true,
    );
    const u = getUsage(limits);
    assert(
      u.limits.budgetUsd <= 0.5 &&
        u.limits.budgetUsd > 0 &&
        u.limits.perMinute !== null &&
        u.limits.perMinute <= 6 &&
        u.limits.perMinute > 0,
    );
    return u;
  };
  await guard();
  if (
    process.argv[2] !== "--resume" ||
    !existsSync(root + "authorization.json")
  ) {
    console.log("HOLD — manual rubric and authentication review required");
    return;
  }
  function checkFreeze() {
    const a = read("authorization");
    assert(
      a.rubricApproved === true &&
        a.authenticationOnly === true &&
        a.review === review &&
        fingerprint() === review,
    );
    assert.equal(
      readFileSync(root + "frozen-rubric.md", "utf8"),
      readFileSync("docs/market-audit-rubric.md", "utf8"),
    );
  }
  checkFreeze();
  assert(apiKey);
  const client = initializeGrokClient({ apiKey, model, limits });
  for (const { id, input } of packets) {
    const marker = root + id + ".claim";
    if (existsSync(root + id + ".json")) {
      assert.equal(read(id).review, review);
      continue;
    }
    if (existsSync(marker))
      throw Error(id + " unresolved dispatch; reconcile without retry");
    while (true) {
      checkFreeze();
      const exposure = budget();
      assert.equal(exposure.count, Number(id.slice(1)) - 1);
      assert(canDispatch(exposure.count, exposure.spent, exposure.held));
      const u = await guard();
      if (u.recentRequests >= 6) {
        await delay(10500);
        continue;
      }
      const outcome = await attemptOnce(marker, review, async () => {
        const answer = await client.structured(
          name,
          response,
          input,
          instructions,
          tokens,
          undefined,
          undefined,
          (reservation, usage) =>
            save(id + "-receipt", { review, reservation, usage }),
        );
        save(id, { review, answer });
      });
      if (outcome.state === "recorded") {
        save("progress", { review, last: id, state: "recorded" });
        break;
      }
      save("progress", { review, id, ...outcome });
      if (!("wake" in outcome)) throw Error("Unresolved dispatch");
      await delay(Math.max(1000, outcome.wake - Date.now() + 1000));
    }
    await delay(10500);
  }
  save("progress", { review, state: "complete" });
}
main().catch((e) => {
  console.error(
    "Assessment paused. Check local review, limits and claims.",
    e.name,
  );
  process.exitCode = 1;
});
