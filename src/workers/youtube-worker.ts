import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

async function main() {
  const { processYouTubeJob } = await import("../lib/learning/playlist-jobs");
  let stopping = false;
  process.on("SIGINT", () => { stopping = true; });
  process.on("SIGTERM", () => { stopping = true; });
  let healthy = true;
  while (!stopping) {
    try {
      await processYouTubeJob();
      healthy = true;
    } catch {
      if (healthy) console.error("YouTube import queue could not access MySQL. Retrying.");
      healthy = false;
    }
    if (!stopping) await new Promise((resolve) => setTimeout(resolve, healthy ? 2000 : 10_000));
  }
  const { db } = await import("../lib/learning/db");
  await db.$disconnect();
}

void main().catch(() => {
  console.error("YouTube worker startup failed.");
  process.exitCode = 1;
});
