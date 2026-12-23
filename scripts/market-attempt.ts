import { writeFileSync, unlinkSync } from "node:fs";
import { GrokLimitError } from "../src/lib/grok/usage";

// A claim is removed only for a local reservation refusal before dispatch.
export async function attemptOnce(
  marker: string,
  review: string,
  dispatch: () => Promise<void>,
): Promise<
  | { state: string; wake: number }
  | { state: "recorded" | "reconcile before continuing" }
> {
  writeFileSync(marker, review, { flag: "wx", mode: 0o600 });
  try {
    await dispatch();
    return { state: "recorded" };
  } catch (error) {
    if (error instanceof GrokLimitError) {
      unlinkSync(marker);
      return { state: error.kind, wake: error.retryAt ?? Date.now() + 60000 };
    }
    return { state: "reconcile before continuing" };
  }
}
