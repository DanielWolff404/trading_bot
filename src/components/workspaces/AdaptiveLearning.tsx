import baseline from "@/research-baseline.json";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { dashboard } from "@/lib/learning/adaptive";
import { panel, control } from "../MarketWorkspace";
import { button, muted } from "./shared";
type Data = ReturnType<typeof dashboard>;
const key = ["adaptive-learning"];
async function load(body?: object): Promise<Data> {
  const res = await fetch(
    "/api/learning/adaptive",
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : { cache: "no-store" },
  );
  if (!res.ok)
    throw Error("Check limits, course and assessment history, then retry.");
  return res.json();
}
const pct = (n?: number) =>
  n === undefined ? "—" : Number(n.toFixed(1)) + "%";
export function AdaptiveLearning() {
  const cache = useQueryClient();
  const {
    data: d,
    isError,
    refetch,
  } = useQuery({
    queryKey: key,
    queryFn: () => load(),
    refetchInterval: 3000,
  });
  const [limits, set] = useState({
    auto: false,
    iterations: 2,
    requests: 36,
    usd: 0.5,
  });
  const { mutate, isPending, error } = useMutation({
    mutationFn: (action: string) =>
      load({
        action,
        version: d?.version,
        limits: action === "start" ? limits : undefined,
      }),
    onSuccess: (data) => cache.setQueryData(key, data),
  });
  if (!d)
    return (
      <section className={panel}>
        {isError ? (
          <button onClick={() => void refetch()}>
            Retry Adaptive Learning
          </button>
        ) : (
          "Loading Adaptive Learning…"
        )}
      </section>
    );
  const a = d.audit,
    s = d.scores[0],
    verified = a?.counts.Verified ?? 0;
  const running = [
      "Running",
      "Budget exhausted",
      "Daily requests exhausted",
    ].includes(d.status),
    active = running || d.status === "Paused";
  const settings = active && d.limits ? d.limits : limits;
  return (
    <section className={panel + " space-y-4"}>
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="text-lg font-semibold">Adaptive Learning</h2>
        <span className="text-cyan-300">
          {d.status}
          {active && " · " + d.phase + (d.activity ? " · " + d.activity : "")}
        </span>
      </div>
      <div className={muted}>
        Worker · {isError ? "Status unavailable" : d.worker}{" "}
        {d.inFlight && " · Request reserved"}
        {d.retryAt &&
          active &&
          d.status !== "Paused" &&
          " · Next check " + new Date(d.retryAt).toLocaleString()}
        {d.limits && (
          <p>
            Iteration {d.iteration}/{d.limits.iterations} · {d.pending} study
            targets left · {d.answered}/20 answers · {d.requests}/
            {d.limits.requests} requests · USD cap {d.limits.usd}
          </p>
        )}
      </div>
      {d.reviewed && (
        <details>
          <summary>
            Local screening · {d.reviewed.matched}/{d.reviewed.partial} partial
            citations matched · {d.reviewed.manual} left for manual review
          </summary>
          <p className={muted}>
            {d.reviewed.sections} empty sections screened ·{" "}
            {d.reviewed.possible.length} possible instructions based on nearby
            keywords. These excerpts are unverified.
          </p>
          <div className="max-h-64 overflow-auto">
            {d.reviewed.possible.map((e, i) => (
              <p key={i} className="my-2">
                {e.lesson} · §{e.section} · …{e.excerpt}…
              </p>
            ))}
          </div>
        </details>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {Object.entries({
          "Course completed": a?.total
            ? pct((100 * a.completed) / a.total)
            : "—",
          "Verified findings": a ? verified + " / " + a.findings : "—",
          Theory: pct(s?.theory),
          Practical: pct(s?.practical),
          Overall: pct(s?.overall),
        }).map(([label, value]) => (
          <div key={label} className="rounded-lg bg-slate-950 p-3">
            <p className={muted}>{label}</p>
            <strong className="text-xl">{value}</strong>
          </div>
        ))}
      </div>
      <p className={muted}>
        {s?.heldOut && s.ready
          ? "Educational threshold met"
          : "Educational readiness pending"}{" "}
        · Requires 90% in each score and zero critical errors on a held-out
        test. No trading authorization.
      </p>
      {a && (
        <details>
          <summary>
            Evidence audit · {a.findings - verified} outside the verified set
          </summary>
          <p className={muted}>
            {new Date(a.at).toLocaleString()} ·{" "}
            {Object.entries(a.counts)
              .map(([k, v]) => v + " " + k)
              .join(" · ")}
          </p>
          <p className={muted}>
            {a.matched} quotations matched their timestamps. Partial means the
            citation matches but the claim still needs review.
          </p>
          <p className={muted}>
            {a.missing.length} missing completion logs · {a.empty} sections
            without findings · {a.flagged} keyword matches for review
          </p>
        </details>
      )}
      <div>
        <h3>Weakest concepts · missed questions</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {d.gaps.map((g) => (
            <span
              key={g.concept}
              className="rounded bg-slate-800 px-2 py-1 text-sm"
            >
              {g.concept} · {g.misses}
            </span>
          ))}
        </div>
      </div>
      <details>
        <summary>
          Exam history and educational revisions ({d.revisions.length})
        </summary>
        {d.scores.map((r, i) => (
          <p key={r.at} className={muted}>
            {new Date(r.at).toLocaleString()} ·{" "}
            {r.heldOut ? "Held out" : "Course"} ({r.count}) · Overall{" "}
            {pct(r.overall)} · Theory {pct(r.theory)} · Practical{" "}
            {pct(r.practical)} · {r.critical} critical{" "}
            {d.scores[i + 1] &&
              " · Change " +
                (r.overall - d.scores[i + 1].overall).toFixed(1) +
                " pp"}
          </p>
        ))}
        {d.revisions.map((r) => (
          <div key={r.at} className="mt-2">
            <p>
              {r.verified ? "Evidence checked" : "Unverified"} · {r.concept} ·{" "}
              {r.statement}
            </p>
            <p className={muted}>
              {r.lesson} · {r.seconds}s · “{r.quotation}”
            </p>
          </div>
        ))}
      </details>
      <fieldset
        disabled={baseline.closed || active || isPending}
        className="flex flex-wrap items-end gap-3"
      >
        <label>
          <input
            type="checkbox"
            checked={settings.auto}
            onChange={(e) => set({ ...limits, auto: e.target.checked })}
          />{" "}
          Approve paid background learning within these limits
        </label>
        {(["iterations", "requests", "usd"] as const).map((k) => (
          <label key={k} className={muted}>
            {k === "usd"
              ? "USD limit"
              : k === "requests"
                ? "Requests"
                : "Iterations"}
            <input
              type="number"
              min={k === "usd" ? 0.01 : 1}
              max={k === "usd" ? 100 : k === "iterations" ? 10 : 100}
              step={k === "usd" ? 0.01 : 1}
              className={control + " block w-24"}
              value={settings[k]}
              onChange={(e) => set({ ...limits, [k]: Number(e.target.value) })}
            />
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-2">
        {Object.entries({
          Start:
            !active &&
            limits.auto &&
            !!s &&
            !d.scores.some((r) => r.heldOut && r.ready) &&
            d.remaining > 0,
          Pause: running,
          Resume: d.status === "Paused",
          Stop: active,
        }).map(([label, enabled]) => (
          <button
            key={label}
            className={button}
            disabled={baseline.closed || !enabled || isPending}
            onClick={() => mutate(label.toLowerCase())}
          >
            {label}
          </button>
        ))}
        <span className={muted}>
          {d.requests} requests · Estimated ${d.usd.toFixed(5)} including
          reserves
        </span>
      </div>
      <p className={muted}>
        Runs with the app even when the browser is closed. Daily limits reset
        automatically. Manual pauses persist. {d.remaining} unused 20-question
        forms. Scores across different forms are descriptive only.
      </p>
      {error && (
        <button className={button} onClick={() => void refetch()}>
          {error.message} Refresh status
        </button>
      )}
    </section>
  );
}
