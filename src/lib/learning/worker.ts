import { databaseCode, processLearningSectionBatch } from "./store";

const runtime = globalThis as typeof globalThis & { wakeLearningWorker?: () => void };

export function startLearningWorker() {
  if (runtime.wakeLearningWorker) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wakePending = false;
  let failures = 0;

  async function tick() {
    let queueDelay: number | void = undefined;
    try {
      queueDelay = await processLearningSectionBatch();
      failures = 0;
    } catch (error) {
      failures++;
      console.error("Learning queue poll failed. Retrying automatically.", {
        exception: error instanceof Error ? error.constructor.name : "unknown",
        code: databaseCode(error),
        attempt: failures,
      });
    } finally {
      const delay = failures ? Math.min(60_000, 2_000 * 2 ** (failures - 1)) : queueDelay ?? 1500;
      timer = setTimeout(run, wakePending ? 0 : delay).unref();
      wakePending = false;
    }
  }

  function run() {
    timer = undefined;
    void tick();
  }

  runtime.wakeLearningWorker = () => {
    if (timer) {
      clearTimeout(timer);
      run();
    } else {
      wakePending = true;
    }
  };
  run();
}

export function wakeLearningWorker() {
  runtime.wakeLearningWorker?.();
}
