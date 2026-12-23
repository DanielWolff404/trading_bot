import { timeframes } from "@/lib/ibkr/market-types";
import {
  educationalReviewSchema,
  evidenceStatus,
} from "@/lib/learning/knowledge-evidence";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { draftName, gaps } from "@/lib/learning/tjr";
import type { tjrDraft } from "@/lib/learning/tjr-store";
import { panel, control } from "../MarketWorkspace";
import { button, muted, Citation, request, type Finding } from "./shared";

type Draft = Pick<Awaited<ReturnType<typeof tjrDraft>>, "rules" | "version"> & {
  available: boolean;
};

export function TjrReview({ findings }: { findings: Finding[] }) {
  const cache = useQueryClient();
  const draft = useQuery({
    queryKey: ["learning", "tjr"],
    queryFn: () => request<Draft>(undefined, "?tjrDraft"),
    retry: false,
  });
  const [selected, select] = useState<string[]>([]);
  const [frames, setFrames] = useState<Record<string, string>>({});
  const [notes, edit] = useState<Record<string, string>>({});
  const save = useMutation({
    mutationFn: (input: object) => request(input),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ["learning"] });
      select([]);
    },
  });
  const data = draft.data;
  if (!data)
    return (
      <p className={panel}>
        {draft.error?.message ?? "Checking TJR evidence…"}
      </p>
    );
  const { rules, version } = data;
  const group = rules.filter((r) => selected.includes(r.id));
  const pending = rules.filter(
    (r) => !r.review || r.review.status === "draft",
  ).length;
  function submit(ids: string[], status: string, note = "") {
    const timeframe =
      frames[ids[0]] ?? rules.find((r) => r.id === ids[0])?.review?.timeframe;
    save.mutate({
      action: "reviewTjr",
      version,
      ids,
      decision: { status, note, timeframe: timeframe || undefined },
    });
  }
  return (
    <section className={panel + " grid gap-3"}>
      <h2 className="font-semibold">{draftName}</h2>
      <p>
        {rules.length} verified citations · {pending} awaiting review ·{" "}
        {rules.filter((r) => r.review?.status === "approved").length} components
        approved
      </p>
      <p className="text-amber-300">
        Backtest blocked · {Object.keys(gaps).length} unresolved decisions
      </p>
      <ul className={muted}>
        {Object.entries(gaps).map(([key, text]) => (
          <li key={key}>
            <strong>{key}</strong> — {text}
          </li>
        ))}
      </ul>
      <details>
        <summary className="cursor-pointer">
          Course evidence for open decisions
        </summary>
        {findings.map((f) => {
          const review = educationalReviewSchema.safeParse(
            f.educationalReview,
          ).data;
          if (review?.status !== "verified" || evidenceStatus(f) !== "verified")
            return null;
          const citation = review.citation ?? f;
          return (
            <article key={f.id} className="my-3">
              <strong>{review.topics.join(" · ")}</strong>
              <blockquote>{citation.quotation}</blockquote>
              <Citation
                {...f.source}
                seconds={citation.seconds}
                locator={citation.locator}
              />
            </article>
          );
        })}
      </details>
      <p className={muted}>
        Each check interprets a lesson example. Timeframe is unspecified. A
        match confirms only that observation, never an entry or exit. Missing
        inputs are unknown. A timeframe or revised description is a reviewer
        assumption. Save edits as draft to reset approval.
      </p>
      {!data.available && <p>Draft unavailable or archived.</p>}
      {save.error && (
        <p role="alert">
          {save.error.message}{" "}
          <button className={button} onClick={() => draft.refetch()}>
            Refresh
          </button>
        </p>
      )}
      <fieldset
        disabled={!data.available || save.isPending}
        className="grid gap-2"
      >
        {rules.map((r) => {
          const finding = findings.find((f) => f.id === r.id);
          const conflicts = findings.filter((f) =>
            [f, finding].some(
              (item) =>
                Array.isArray(item?.relations) &&
                item.relations.some(
                  (link) =>
                    link &&
                    typeof link === "object" &&
                    "kind" in link &&
                    link.kind === "contradiction" &&
                    "findingId" in link &&
                    link.findingId === (item === f ? r.id : f.id),
                ),
            ),
          );
          const note = notes[r.id] ?? r.review?.note ?? "";
          return (
            <div key={r.id} className="rounded border border-slate-700 p-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selected.includes(r.id)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, r.id]
                        : selected.filter((id) => id !== r.id),
                    )
                  }
                />
                {r.group} · {r.name} · {r.review?.status ?? "draft"}
              </label>
              <details open={selected.includes(r.id) || undefined}>
                <summary className="cursor-pointer text-sm text-emerald-300">
                  Review evidence and logic
                </summary>
                <blockquote className="my-2 border-l pl-3">
                  {r.evidence.quotation}
                </blockquote>
                <Citation {...r.evidence} />
                <p>{r.data}</p>
                <code>{r.logic}</code>
                <p className={muted}>
                  Positive and boundary checks {r.passed ? "passed" : "failed"}{" "}
                  · {conflicts.length} flagged conflicts
                </p>
                {conflicts.map((f) => (
                  <p key={f.id}>
                    {f.statement}{" "}
                    <Citation
                      {...f.source}
                      seconds={f.seconds}
                      locator={f.locator}
                    />
                  </p>
                ))}
                <label className="block">
                  Timeframe assumption
                  <select
                    className={control}
                    value={frames[r.id] ?? r.review?.timeframe ?? ""}
                    onChange={(e) =>
                      setFrames({ ...frames, [r.id]: e.target.value })
                    }
                  >
                    <option value="">Unspecified</option>
                    {timeframes.map((frame) => (
                      <option key={frame}>{frame}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Revised description or review notes
                  <textarea
                    className={control + " w-full"}
                    aria-label={"Review notes for " + r.name}
                    value={note}
                    maxLength={800}
                    onChange={(e) => edit({ ...notes, [r.id]: e.target.value })}
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    className={button}
                    onClick={() => submit([r.id], "draft", note)}
                  >
                    Save edit as draft
                  </button>
                  <button
                    className={button}
                    disabled={!r.passed}
                    onClick={() => submit([r.id], "approved", note)}
                  >
                    Approve component
                  </button>
                  <button
                    className={button}
                    onClick={() => submit([r.id], "rejected", note)}
                  >
                    Reject
                  </button>
                </div>
              </details>
            </div>
          );
        })}
        {group.length > 0 && (
          <div>
            <p>Selected for review · {group.map((r) => r.name).join(", ")}</p>
            <button
              className={button}
              disabled={group.some(
                (r) =>
                  !r.passed ||
                  (frames[r.id] ?? r.review?.timeframe ?? "") !==
                    (r.review?.timeframe ?? "") ||
                  (notes[r.id] ?? r.review?.note ?? "") !==
                    (r.review?.note ?? ""),
              )}
              onClick={() => {
                if (
                  window.confirm(
                    "Approve these components only? " +
                      group.map((r) => r.name).join(", "),
                  )
                )
                  submit(selected, "approved", group[0].review?.note);
              }}
            >
              Approve {group.length} selected components
            </button>
          </div>
        )}
      </fieldset>
    </section>
  );
}
