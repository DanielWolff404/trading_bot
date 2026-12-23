import { loadEnvConfig } from "@next/env";
import { readFileSync, writeFileSync, existsSync, renameSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { spawnSync } from "node:child_process";
import { createServer } from "node:net";
import assert from "node:assert/strict";
import {
  getUsage,
  reserveRequest,
  recordUsage,
  UsageSchema,
  estimateUsd,
  GrokLimitError,
} from "../src/lib/grok/usage";
import { packets, sha, model, maxOutput, freeze } from "./context-packet";
const root = ".local/context-run/";
const read = (k: string) =>
  JSON.parse(readFileSync(root + k + ".json", "utf8"));
function save(k: string, data: unknown) {
  const path = root + k + ".json";
  writeFileSync(path + ".tmp", JSON.stringify(data), { mode: 0o600 });
  renameSync(path + ".tmp", path);
}
export function fits(spent: number, reserve: number) {
  return Math.round(spent * 1e10) + Math.ceil(reserve * 1e10) <= 14000000000;
}
async function run() {
  loadEnvConfig(process.cwd(), true);
  const { configManager } = await import("../src/config");
  const { db } = await import("../src/lib/learning/db");
  const {
    apiKey,
    perDay,
    perMinute,
    budgetUsd,
    model: configured,
  } = configManager.getGrokConfig();
  const limits = { perDay, perMinute, budgetUsd };
  const all = packets(),
    wire = sha(all.map((p) => p.body).join("\n"));
  const check = () =>
    assert.deepEqual(read("authorization"), {
      freeze,
      wire,
      model,
      count: 120,
      daily: 0.5,
      total: 1.4,
      rpm: 6,
    });
  check();
  assert(
    apiKey &&
      configured === model &&
      all.every((p) => !p.body.includes(apiKey)),
  );
  let spent = 0,
    held = 0,
    count = 0;
  const answers = [],
    seen = new Set<string>();
  function progress(state: string, wake?: number) {
    const u = getUsage(limits);
    save("progress", {
      state,
      spent,
      held,
      count,
      wake,
      updated: Date.now(),
      day: u.day,
      today: u.estimatedUsd,
      dayHeld: u.reservedUsd,
    });
  }
  for (const p of all) {
    const id = p.digest,
      claim = root + id + ".claim",
      reserve = estimateUsd(model, p.input, maxOutput);
    if (!existsSync(root + id + ".json")) {
      if (existsSync(claim)) {
        held = reserve;
        progress("Reconciliation required");
        return;
      }
      if (!fits(spent, reserve)) {
        progress("Spending limit");
        return;
      }
      while (true) {
        check();
        const risk = await db.researchRisk.findUniqueOrThrow({
          where: { id: 1 },
        });
        assert(
          process.env.TRADING_MODE === "paper" &&
            process.env.ENABLE_ORDERS === "false" &&
            (risk.settings as { killed: boolean }).killed === true,
        );
        const u = getUsage(limits);
        assert(
          u.limits.budgetUsd <= 0.5 &&
            u.limits.budgetUsd > 0 &&
            u.limits.perMinute &&
            u.limits.perMinute <= 6,
        );
        if (u.recentRequests >= 6) {
          progress("Rate pause", Date.now() + 10500);
          await delay(10500);
          continue;
        }
        let reservation: string;
        try {
          reservation = reserveRequest(model, limits, maxOutput, p.input, true);
        } catch (error) {
          if (!(error instanceof GrokLimitError)) throw error;
          const wake = (error.retryAt ?? Date.now() + 60000) + 1200;
          progress(
            error.kind === "local_rate_limit" ? "Rate pause" : "Budget pause",
            wake,
          );
          await delay(Math.max(1000, wake - Date.now()));
          continue;
        }
        writeFileSync(
          claim,
          JSON.stringify({ reservation, wire: sha(p.body), reserve }),
          { flag: "wx", mode: 0o600 },
        );
        held = reserve;
        progress("Running");
        try {
          const response: Response = await fetch(
            "https://api.x.ai/v1/chat/completions",
            {
              method: "POST",
              redirect: "error",
              headers: {
                Authorization: "Bearer " + apiKey,
                "Content-Type": "application/json",
              },
              body: p.body,
              signal: AbortSignal.timeout(90000),
            },
          );
          if (!response.ok) {
            progress("Reconciliation required · HTTP " + response.status);
            return;
          }
          const data = await response.json();
          const usage = UsageSchema.parse(data.usage);
          const raw = data.choices[0].message.content;
          assert(
            typeof raw === "string" &&
              !raw.includes(apiKey) &&
              typeof data.id === "string" &&
              !data.id.includes(apiKey),
          );
          save(id, {
            reservation,
            usage,
            raw,
            provider: data.id,
            at: Date.now(),
          });
        } catch {
          progress("Reconciliation required");
          return;
        }
        break;
      }
    }
    try {
      const receipt = read(id),
        marker = JSON.parse(readFileSync(claim, "utf8"));
      assert(
        marker.wire === sha(p.body) &&
          marker.reservation === receipt.reservation &&
          marker.reserve === reserve &&
          !seen.has(receipt.reservation),
      );
      seen.add(receipt.reservation);
      const usage = UsageSchema.parse(receipt.usage);
      assert(usage.cost_in_usd_ticks !== undefined);
      const cost = Number(usage.cost_in_usd_ticks) / 1e10;
      assert(Number.isFinite(cost) && cost >= 0);
      const entry = JSON.parse(
        readFileSync(".grok-usage/requests.json", "utf8"),
      ).find((e: { id: string }) => e.id === receipt.reservation);
      assert(entry && entry.model === model && entry.reservedUsd === reserve);
      if (!entry.usage)
        recordUsage(receipt.reservation, model, usage, receipt.provider);
      else
        assert(
          entry.usage.billed &&
            entry.usage.usd === cost &&
            entry.providerId === receipt.provider,
        );
      spent += cost;
      held = 0;
      assert(
        cost <= reserve &&
          usage.prompt_tokens <= p.input &&
          usage.completion_tokens <= maxOutput,
      );
      answers.push(p.decode(receipt.raw));
      count++;
      if (count < 120) {
        const wait = receipt.at + 10500 - Date.now();
        if (wait > 0) {
          progress("Running");
          await delay(wait);
        }
      }
    } catch {
      progress("Receipt or answer review required");
      return;
    }
  }
  progress("Scoring");
  save("answers", answers);
  const scored = spawnSync("python3", ["-B", "scripts/context-results.py"], {
    stdio: "ignore",
    timeout: 120000,
    env: { PATH: process.env.PATH, NODE_ENV: "production" },
  });
  assert.equal(scored.status, 0);
  progress("Complete");
}
if (require.main === module && process.argv[2] === "--resume") {
  const lock = createServer((s) => s.destroy());
  lock.once("error", () => process.exit(1));
  lock.listen(38762, "127.0.0.1", () => {
    run()
      .then(() => process.exit(0))
      .catch(() => {
        try {
          save("progress", {
            ...(existsSync(root + "progress.json") ? read("progress") : {}),
            state: "Safety or integrity pause",
            updated: Date.now(),
          });
        } finally {
          process.exit(1);
        }
      });
  });
}
