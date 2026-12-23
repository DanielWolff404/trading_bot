import { loadEnvConfig } from "@next/env";
import {
  mkdirSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  readFileSync,
} from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

async function main() {
  const { workerStep } = await import("../lib/learning/adaptive");
  const { screenAudit } = await import("../lib/learning/adaptive-review");
  const { db } = await import("../lib/learning/db");
  let stopping = false,
    error = false,
    prepared = false;
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => {
      stopping = true;
    });
  mkdirSync(".grok-usage", { recursive: true });
  const path = ".grok-usage/adaptive-worker.json";
  function heartbeat() {
    const tmp = path + "." + process.pid;
    writeFileSync(
      tmp,
      JSON.stringify({ pid: process.pid, at: Date.now(), error }),
      { mode: 0o600 },
    );
    renameSync(tmp, path);
  }
  const timer = setInterval(heartbeat, 4000);
  try {
    while (!stopping) {
      try {
        if (!prepared) {
          await screenAudit();
          prepared = true;
        }
        if (!stopping) await workerStep();
        error = false;
      } catch {
        if (!error)
          console.error(
            "Adaptive worker could not read the audit or advance learning. Retrying.",
          );
        error = true;
      }
      heartbeat();
      if (!stopping) await delay(2000);
    }
  } finally {
    clearInterval(timer);
    if (JSON.parse(readFileSync(path, "utf8")).pid === process.pid)
      unlinkSync(path);
    await db.$disconnect();
  }
}
void main().catch(() => {
  console.error("Adaptive worker stopped unexpectedly.");
  process.exit(1);
});
