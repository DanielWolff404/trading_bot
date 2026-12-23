import type { contextStatus } from "@/lib/learning/context-status";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { report } from "@/lib/learning/market-assessment";
import { panel, control } from "../MarketWorkspace";
type Data = ReturnType<typeof report> & {
  today: number;
  dayHeld: number;
  context: ReturnType<typeof contextStatus>;
};
const rate = (n: number, d: number) =>
  d ? Math.round((n * 1000) / d) / 10 + "% · " + n + "/" + d : "Pending";
const labels: Record<string, string> = {
  high: "Prior high",
  low: "Prior low",
  mid: "Range midpoint",
  rangeBreak: "Range break",
  sweptHigh: "High sweep",
  sweptLow: "Low sweep",
  bullSMT: "Bullish divergence",
  bearSMT: "Bearish divergence",
  fvg: "FVG formation",
  ifvg: "IFVG crossing",
};
export function MarketAssessment() {
  const [group, setGroup] = useState("all");
  const q = useQuery<Data>({
    queryKey: ["market-assessment"],
    queryFn: async () => {
      const r = await fetch("/api/market-assessment", { cache: "no-store" });
      if (!r.ok) throw Error("Unavailable");
      return r.json();
    },
    refetchInterval: 15000,
    retry: false,
  });
  const d = q.data;
  if (!d || q.isError)
    return (
      <section className={panel}>
        Market assessment ·{" "}
        {q.isError
          ? "Status unavailable. Check the local archive."
          : "Loading…"}
      </section>
    );
  const selected = d.results.filter(
    (r) => group === "all" || r.group === group,
  );
  const completed = selected.filter((r) => r.checks);
  const judgments = completed.flatMap((r) => (r.human ? [r.human] : []));
  const citations = completed.flatMap((r) => r.citations ?? []);
  const semantic = judgments.flatMap((r) => r.citations);
  const issues = judgments.flatMap((r) =>
    r.findings.map((f) => ({ ...f, id: r.id })),
  );
  const disagreements = completed.flatMap(
    (r) =>
      r.checks
        ?.filter((f) => !f.pass)
        .map((f) => r.id + " · " + labels[f.field]) ?? [],
  );
  const total = d.results.filter((r) => r.checks).length;
  return (
    <>
      {d.context && <ContextPanel data={d.context} today={d.today} />}
      <section className={panel + " grid gap-4 text-sm"}>
        <header className="flex flex-wrap justify-between gap-2">
          <h2 className="font-semibold text-base">
            Grok 4.3 · Market understanding
          </h2>
          <span className="text-amber-300">
            {d.state} · {d.review.slice(0, 8)}
          </span>
        </header>
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            Responses <strong>{total} / 100</strong>
            <progress
              className="w-full accent-teal-400"
              value={total}
              max={100}
            />
            <p>{d.count - total} unresolved or in flight</p>
          </div>
          <div>
            Assessment <strong>${d.spent.toFixed(5)} / $1.80</strong>
            <p className="text-slate-400">
              ${d.held.toFixed(5)} held · {d.estimated} estimated receipts
            </p>
          </div>
          <div>
            Shared UTC day <strong>${d.today.toFixed(5)} / $0.50</strong>
            <p className="text-slate-400">
              ${d.dayHeld.toFixed(5)} held · 6 requests/min max
            </p>
          </div>
        </div>
        {d.wake && (
          <p>Next budget or rate check at {new Date(d.wake).toISOString()}</p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <label>
            Scenario group{" "}
            <select
              className={control}
              value={group}
              onChange={(e) => setGroup(e.target.value)}
            >
              {["all", "bullish", "bearish", "ranging", "ambiguous"].map(
                (g) => (
                  <option key={g} value={g}>
                    {g} (
                    {
                      d.results.filter((r) => g === "all" || r.group === g)
                        .length
                    }
                    )
                  </option>
                ),
              )}
            </select>
          </label>
          <span>
            {completed.length} responses · {judgments.length} independently
            reviewed
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <p>
            Exact citation text ·{" "}
            {rate(citations.filter(Boolean).length, citations.length)}
          </p>
          <p>
            Supported citations ·{" "}
            {rate(semantic.filter((c) => c.supported).length, semantic.length)}
          </p>
          <p>
            Missing citations ·{" "}
            {completed.length
              ? completed.filter((r) => !r.citations?.length).length
              : "Pending"}
          </p>
          <p>
            Critical risk errors ·{" "}
            {judgments.length
              ? issues.filter((f) => f.category === "Critical risk").length
              : "Pending"}
          </p>
        </div>
        <details>
          <summary className="cursor-pointer">
            Accuracy by concept · completed candle checks
          </summary>
          <div className="overflow-auto">
            <table className="w-full text-left">
              <thead>
                <tr>
                  {[
                    "Observation",
                    "Accuracy",
                    "Positive recall",
                    "Misses",
                    "False positives",
                  ].map((h) => (
                    <th key={h} className="py-2">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Object.entries(labels).map(([field, label]) => {
                  const checks = completed.flatMap(
                    (r) => r.checks?.filter((f) => f.field === field) ?? [],
                  );
                  const pos = checks.filter((f) => f.positive);
                  const event =
                    !["high", "low", "mid"].includes(field) &&
                    checks.length > 0;
                  return (
                    <tr className="border-t border-slate-800" key={field}>
                      <td className="py-2">{label}</td>
                      <td>
                        {rate(
                          checks.filter((f) => f.pass).length,
                          checks.length,
                        )}
                      </td>
                      <td>
                        {event && pos.length
                          ? rate(pos.filter((f) => f.pass).length, pos.length)
                          : "—"}
                      </td>
                      <td>{event ? pos.filter((f) => !f.pass).length : "—"}</td>
                      <td>
                        {event
                          ? checks.filter((f) => f.falsePositive).length
                          : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
        <details>
          <summary className="cursor-pointer">
            Independent interpretation scores · supported / scorable
          </summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {d.concepts.map((c) => {
              const scores = judgments
                .map((r) => r.scores[c].score)
                .filter((s) => s !== null);
              return (
                <p key={c}>
                  {c} ·{" "}
                  {rate(scores.filter((s) => s === 2).length, scores.length)}
                </p>
              );
            })}
          </div>
        </details>
        <details>
          <summary className="cursor-pointer">
            AI versus algorithm ·{" "}
            {completed.length
              ? disagreements.length + " observation differences"
              : "Pending"}
          </summary>
          <p className="my-2 text-slate-400">
            A calculation difference is separate from an independently verified
            interpretation error. SELL is educational only.
          </p>
          {disagreements.map((x) => (
            <p key={x}>{x}</p>
          ))}
          {issues.map((f, i) => (
            <p key={i}>
              {f.id} · {f.category} · {f.reason}
            </p>
          ))}
        </details>
      </section>
    </>
  );
}
function ContextPanel({
  data: p,
  today,
}: {
  data: NonNullable<Data["context"]>;
  today: number;
}) {
  const when = (ms: number) => new Date(ms).toLocaleString();
  const pct = (x: number | null) =>
    x === null ? "—" : (x * 100).toFixed(2) + "%";
  return (
    <section className={panel + " grid gap-3 text-sm"}>
      <header className="flex flex-wrap justify-between gap-2">
        <h2 className="font-semibold text-base">
          Grok 4.3 · Contextual prediction
        </h2>
        <strong className="text-teal-300">{p.state}</strong>
      </header>
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <strong>{p.count} / 120</strong> responses · {p.remaining} remaining
          <progress
            aria-label="Prediction responses"
            className="w-full accent-teal-400"
            max={120}
            value={p.count}
          />
        </div>
        <div>
          Assessment ${p.spent.toFixed(5)} / $1.40
          <br />
          Reserved ${p.held.toFixed(5)} · UTC day shared ${today.toFixed(5)} /
          $0.50
        </div>
        <div>
          {p.eta ? (
            <>
              Estimated finish {when(p.eta)}
              <br />
            </>
          ) : null}
          {p.wake && p.eta ? (
            <>
              Resume {when(p.wake)}
              <br />
            </>
          ) : null}
          Updated {when(p.updated)}
        </div>
      </div>
      {p.result ? (
        <>
          <p>
            30-minute regime · Paired Brier improvement over each benchmark.
            Positive gains with Holm p below 0.05 favor Grok.
          </p>
          <div className="overflow-auto">
            <table className="w-full text-left">
              <thead>
                <tr>
                  {[
                    "Model",
                    "Balanced accuracy",
                    "Brier",
                    "Calibration error",
                    "Gain",
                    "Holm p",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {p.result.map((r) => (
                  <tr key={r.model}>
                    <td>{r.model}</td>
                    <td>{pct(r.balanced_accuracy)}</td>
                    <td>{r.brier.toFixed(5)}</td>
                    <td>{pct(r.ece)}</td>
                    <td>{r.gain?.toFixed(5) ?? "—"}</td>
                    <td>{r.holm?.toFixed(5) ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details>
            <summary>Class precision / recall / false positives</summary>
            {p.result.map((r) => (
              <div key={r.model}>
                {r.model} ·{" "}
                {r.classes
                  .map(
                    (c, i) =>
                      ["Bearish", "Range", "Bullish"][i] +
                      " " +
                      pct(c.precision) +
                      " / " +
                      pct(c.recall) +
                      " / " +
                      c.fp,
                  )
                  .join(" · ")}
              </div>
            ))}
          </details>
        </>
      ) : (
        <p className="text-slate-400">
          Blinded research · Results remain sealed until all 120 responses are
          verified. Timing depends on shared budget and worker availability.
        </p>
      )}
    </section>
  );
}
