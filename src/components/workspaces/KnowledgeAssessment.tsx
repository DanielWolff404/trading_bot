import baseline from "@/research-baseline.json";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { history } from "@/lib/learning/exam";
import type { ExamItem } from "@/lib/learning/exam-bank";
import { videoTime } from "@/lib/learning/timestamps";
import { panel, control } from "../MarketWorkspace";
import { button, muted } from "./shared";

type Data = {
  runs: ReturnType<typeof history>;
  estimate: number;
  batch: number;
};
const key = ["knowledge-assessment"];
async function read(body?: { action: string; id?: string }): Promise<Data> {
  const res = await fetch(
    "/api/learning/assessment",
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  if (!res.ok)
    throw Error(
      "Assessment unavailable or busy. Check provider and safety settings, then retry.",
    );
  return res.json();
}
function Citation({ value }: { value: ExamItem["evidence"] }) {
  return (
    <blockquote className="mt-1 text-slate-400">
      {value.lesson} · {videoTime(value.seconds)} · “{value.excerpt}”
    </blockquote>
  );
}
export function KnowledgeAssessment() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key,
    queryFn: () => read(),
    refetchInterval: 10000,
  });
  const [selected, select] = useState("");
  const [failedOnly, filter] = useState(false);
  const data = query.data;
  const current = data?.runs[0];
  const run = data?.runs.find((r) => r.id === selected) ?? current;
  const { mutate, isPending, error } = useMutation({
    mutationFn: read,
    onSuccess: (next) => {
      client.setQueryData(key, next);
      select(next.runs[0]?.id ?? "");
      filter(false);
    },
    onError: () => void query.refetch(),
  });
  useEffect(() => {
    if (
      baseline.closed ||
      !current ||
      isPending ||
      error ||
      ["Complete", "Stopped"].includes(current.status)
    )
      return;
    const timer = setTimeout(
      () => mutate({ action: "tick", id: current.id }),
      Math.max(800, (current.retryAt ?? 0) - Date.now() + 100),
    );
    return () => clearTimeout(timer);
  }, [current, isPending, error, mutate]);
  if (!data)
    return (
      <section className={panel}>
        {query.isError ? (
          <button onClick={() => void query.refetch()}>
            Retry assessment history
          </button>
        ) : (
          "Loading assessment…"
        )}
      </section>
    );
  const rows =
    run?.items
      .map((i) => ({ ...i, result: run.answers.find((a) => a.id === i.id) }))
      .sort((a, b) => a.id - b.id) ?? [];
  const failed = rows.filter((i) => i.result && !i.result.correct);
  const lessons = Array.from(new Set(rows.map((i) => i.evidence.lesson)));
  function score(items: typeof rows) {
    const n = items.filter((i) => i.result).length;
    const hits = items.filter((i) => i.result?.correct).length;
    return n === items.length && n
      ? hits + "/" + n + " · " + ((100 * hits) / n).toFixed(1) + "%"
      : n + "/" + items.length + " graded";
  }
  const send = (action: string) => mutate({ action, id: current?.id });
  return (
    <section className={panel}>
      <h2 className="font-semibold">Knowledge Assessment</h2>
      <p className={muted}>
        Open book · 100 true/false questions + 20 synthetic decisions. One point
        for the correct answer and keyed timestamped excerpt together. 90% is a
        provisional educational pass only. No profitability or trading readiness
        claim.
      </p>
      <p className="my-2 text-sm">
        Full exam reserve estimate up to ${data.estimate.toFixed(4)} · $0.50
        daily cap. Keep this view open to resume automatically after a pause.
      </p>
      {error && <p role="alert">{error.message}</p>}
      <div className="flex flex-wrap gap-2">
        {current && (
          <select
            aria-label="Assessment history"
            className={control}
            value={run?.id}
            onChange={(e) => select(e.target.value)}
          >
            {data.runs.map((r) => (
              <option key={r.id} value={r.id}>
                {new Date(r.started).toLocaleString()} ·{" "}
                {r.parent
                  ? "Retest"
                  : r.answers.some(
                        (a) =>
                          a.id > 100 && ["TRUE", "FALSE"].includes(a.answer),
                      )
                    ? "Mixed format · invalid practical responses"
                    : "Full exam"}{" "}
                · {r.status}
              </option>
            ))}
          </select>
        )}
        {!current || current.status === "Complete" ? (
          <button
            className={button}
            disabled={baseline.closed || isPending}
            onClick={() => send("start")}
          >
            Start new exam
          </button>
        ) : (
          <button
            className={button}
            disabled={baseline.closed || isPending}
            onClick={() => send("resume")}
          >
            Resume assessment
          </button>
        )}
        {current &&
          current === run &&
          run.status === "Complete" &&
          failed.length > 0 && (
            <button
              className={button}
              disabled={baseline.closed || isPending}
              onClick={() => send("retest")}
            >
              Retest failed topics · up to $
              {(
                (Math.ceil(failed.filter((i) => i.practical).length / 10) +
                  Math.ceil(failed.filter((i) => !i.practical).length / 10)) *
                data.batch
              ).toFixed(4)}
            </button>
          )}
      </div>
      {run && (
        <>
          <p className={muted}>
            {run.model} · {run.status}{" "}
            {run.retryAt && "until " + new Date(run.retryAt).toLocaleString()} ·
            Recorded $
            {run.receipts.reduce((s, r) => s + (r.usd ?? 0), 0).toFixed(6)}{" "}
            {run.receipts.some((r) => !r.billed) &&
              "(includes estimated or unresolved usage)"}
          </p>
          <div className="my-3 grid gap-2 sm:grid-cols-3">
            {[
              rows,
              rows.filter((i) => !i.practical),
              rows.filter((i) => i.practical),
            ].map((items, i) => (
              <div className="rounded-lg bg-slate-950 p-3" key={i}>
                {[run.parent ? "Retest" : "Overall", "Theory", "Practical"][i]}
                <p className="font-semibold">
                  {items.length ? score(items) : "Not tested"}
                </p>
              </div>
            ))}
          </div>
          {run.status === "Complete" && (
            <p>
              {failed.length <= rows.length * 0.1
                ? "Educational threshold met"
                : "Below educational threshold"}{" "}
              · {rows.length - failed.length} correct · {failed.length}{" "}
              incorrect ·{" "}
              {failed.filter((i) => i.result?.answer === i.key).length} missed
              on citation alone
            </p>
          )}
          <details className="my-3">
            <summary className="cursor-pointer">
              Lesson scores and knowledge gaps
            </summary>
            {lessons.map((l) => {
              const group = rows.filter((i) => i.evidence.lesson === l);
              return (
                <p key={l} className="mt-2 text-sm">
                  {l} · {score(group)}{" "}
                  <span className="text-amber-300">
                    {group
                      .filter((i) => i.result && !i.result.correct)
                      .map((i) => "#" + i.id)
                      .join(" ")}
                  </span>
                </p>
              );
            })}
          </details>
          <details>
            <summary className="cursor-pointer">
              Answers and source evidence
            </summary>
            <label>
              <input
                type="checkbox"
                checked={failedOnly}
                onChange={(e) => filter(e.target.checked)}
              />{" "}
              Show only missed items
            </label>
            <div className="max-h-96 overflow-auto text-sm">
              {(failedOnly ? failed : rows).map((i) => (
                <article key={i.id} className="border-t border-slate-800 py-3">
                  <strong>
                    #{i.id} {i.practical ? "Synthetic · " : ""}
                    {i.question}
                  </strong>
                  {i.result ? (
                    <>
                      <p
                        className={
                          i.result.correct
                            ? "text-emerald-300"
                            : "text-amber-300"
                        }
                      >
                        {i.result.correct ? "Correct" : "Incorrect"} · Grok{" "}
                        {i.result.answer} · Key {i.key}
                      </p>
                      {!i.result.correct && (
                        <>
                          {i.result.cited ? (
                            <>
                              <p>Grok cited</p>
                              <Citation value={i.result.cited} />
                            </>
                          ) : (
                            <p>No valid citation</p>
                          )}
                          <p>Required evidence</p>
                        </>
                      )}
                      <Citation value={i.evidence} />
                    </>
                  ) : (
                    " · Pending"
                  )}
                </article>
              ))}
            </div>
          </details>
        </>
      )}
    </section>
  );
}
