import { button, muted } from "./shared";
import type { useFindingSelection } from "./finding-selection";

export function FindingSelectionStatus({ status, ready, error, retry }: ReturnType<typeof useFindingSelection>) {
  if (status === "error") return <div className="flex flex-wrap items-center gap-2">
    <p role="alert" className="text-sm text-amber-300">
      {ready ? "Selection changes haven’t been saved." : "Couldn’t load the saved selection."} {error}
    </p>
    <button type="button" className={button} onClick={retry}>Retry</button>
  </div>;
  return <p role="status" className={muted}>
    {status === "loading" ? "Loading saved selection…" : status === "saving" ? "Saving selection…" : "Selection saved automatically"}
  </p>;
}
