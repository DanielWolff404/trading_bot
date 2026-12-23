import { setTimeout as delay } from "node:timers/promises";
import { step } from "../src/lib/learning/exam";
async function main() {
  let run = await step(process.argv.includes("--start") ? "start" : "resume");
  while (run) {
    console.log(
      run.status,
      run.answers.length,
      run.answers.filter((a) => a.correct).length,
    );
    if (run.status === "Complete" || run.status === "Stopped") break;
    await delay(Math.max(200, (run.retryAt ?? 0) - Date.now() + 100));
    run = await step("tick", run.id);
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
