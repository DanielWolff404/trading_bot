"use client";
import baseline from "@/research-baseline.json";
import Discovery from "./Discovery";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { QuantData } from "@/app/api/quantitative/route";
import { control, panel } from "../MarketWorkspace";
import { muted } from "./shared";
type Row = NonNullable<QuantData["results"]>["scores"][number];
const percent = (n: number | null) =>
  n === null ? "—" : (n * 100).toFixed(2) + "%";
const bp = (n: number | null) => (n === null ? "—" : n.toFixed(2));
const display: Record<string, string> = {
  geometry: "Geometry only",
  random: "Seeded random",
  intelligence: "Deterministic GHØST",
  majority: "Historical majority",
  momentum: "Momentum",
  reversion: "Mean reversion",
};
const title = (name: string) => display[name] ?? name;
const table =
  "w-full text-right text-sm tabular-nums whitespace-nowrap [&_th]:font-medium [&_th]:text-slate-400 [&_td]:px-2 [&_th]:px-2 [&_tr]:border-b [&_tr]:border-slate-800 [&_td]:py-2 [&_th]:py-2 [&_td:first-child]:text-left [&_th:first-child]:text-left";
function Head({ fields }: { fields: string[] }) {
  return (
    <thead>
      <tr>
        {fields.map((x) => (
          <th key={x}>{x}</th>
        ))}
      </tr>
    </thead>
  );
}
function Reliability({ row, labels }: { row: Row; labels: string[] }) {
  const [label, setLabel] = useState(0);
  const bins = row.reliability.filter((b) => b.label === label);
  return (
    <section className={panel}>
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h2 className="font-semibold">Prediction reliability</h2>
        <select
          className={control}
          aria-label="Reliability class"
          value={label}
          onChange={(e) => setLabel(+e.target.value)}
        >
          {labels.map((v, i) => (
            <option key={v} value={i}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <p className={muted}>
        Mean <span className="text-sky-300">forecast</span> and{" "}
        <span className="text-teal-300">observed frequency</span> by probability
        bin
      </p>
      <div className="mt-4 grid gap-2 text-xs tabular-nums">
        {bins.map((b) => (
          <div key={b.bin} className="flex items-center gap-2">
            <span className="w-16">
              {b.bin * 10}–{b.bin * 10 + 10}%
            </span>
            <div className="flex-1 grid gap-1">
              <div className="h-1.5 rounded bg-slate-800">
                <div
                  className="h-full rounded bg-sky-400"
                  style={{ width: percent(b.forecast) }}
                />
              </div>
              <div className="h-1.5 rounded bg-slate-800">
                <div
                  className="h-full rounded bg-teal-400"
                  style={{ width: percent(b.actual) }}
                />
              </div>
            </div>
            <span className="w-32 text-right">
              <span className="text-sky-300">{percent(b.forecast)}</span> /{" "}
              <span className="text-teal-300">{percent(b.actual)}</span>
            </span>
            <span className="w-12 text-right text-slate-400">{b.n}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
export default function Quantitative() {
  return (
    <div className="grid gap-4 min-w-0">
      {baseline.closed && (
        <aside aria-label="Research decision" className={panel + " border-amber-700"}>
          <h2 className="font-semibold text-amber-300">Systematic strategy discovery · {baseline.status}</h2>
          <p className="mt-1 text-sm">{baseline.conclusion}</p>
          <p className="mt-1 text-xs text-slate-400">Phase 2B closed · All strategies inactive · Independent validation sealed</p>
        </aside>
      )}
      <Discovery />
      <LocalStudy />
    </div>
  );
}

function LocalStudy() {
  const [task, setTask] = useState("regime");
  const [model, setModel] = useState("Logistic regression");
  const [group, setGroup] = useState("Full");
  const q = useQuery<QuantData>({
    queryKey: ["quantitative"],
    queryFn: async () => {
      const r = await fetch("/api/quantitative", { cache: "no-store" });
      if (!r.ok) throw Error();
      return r.json();
    },
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.status.state === "Complete" ? false : 10000,
    refetchOnMount: "always",
  });
  if (!q.data)
    return (
      <section className={panel}>
        {q.isPending
          ? "Loading local study…"
          : "Local study unavailable. Check the research worker output."}
      </section>
    );
  const { status, results } = q.data;
  const rows = results?.scores.filter((r) => r.task === task) ?? [];
  const full = rows.filter((r) => r.group === "Full");
  const baselines = rows.filter((r) => r.group === "Benchmark");
  const selected = rows.find((r) => r.model === model && r.group === group);
  const importance = full.find((r) => r.model === model)?.importance ?? [];
  const labels =
    task === "regime"
      ? ["Bearish", "Range", "Bullish"]
      : ["Other outcome", "Target first"];
  const tests =
    results?.tests.filter((t) => t.task === task && t.model === model) ?? [];
  const peak = Math.max(1e-10, ...importance.map((f) => Math.abs(f.gain)));
  return (
    <div className="grid gap-4 min-w-0">
      <BenchmarkSection data={q.data.benchmark} />
      <section className={panel + " grid gap-3"}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h2 className="font-semibold">Local walk-forward study</h2>
          <span className="text-xs uppercase tracking-widest text-amber-300">
            Research only · No activation
          </span>
        </div>
        <div className="flex items-center gap-4 flex-wrap text-sm">
          <strong>
            {status.state} · {status.completed} / {status.total} fits
          </strong>
          <progress
            className="flex-1 min-w-32 accent-teal-400"
            aria-label="Local fits completed"
            max={status.total}
            value={status.completed}
          />
          <span className={muted}>
            {new Date(status.updated).toLocaleString()}
          </span>
        </div>
        <p className={muted}>
          180 development sessions · Six instruments · 60 initial training days
          · Six 20-day test windows
        </p>
        {(q.isError || status.state !== "Complete") && (
          <p className="text-amber-300 text-sm">
            {q.isError ? "Refresh failed. " : ""}
            {results ? "Showing last saved study." : "Waiting for results."}
          </p>
        )}
      </section>
      {selected && (
        <>
          <div className="flex flex-wrap gap-2">
            {[
              ["regime", "30m market regime"],
              ["first", "30m target before stop"],
            ].map(([key, text]) => (
              <button
                type="button"
                className={
                  control +
                  (task === key ? " border-teal-500 text-teal-200" : "")
                }
                aria-pressed={task === key}
                key={key}
                onClick={() => setTask(key)}
              >
                {text}
              </button>
            ))}
          </div>
          <section className={panel + " min-w-0"}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold">
                Model comparison · {selected.n.toLocaleString()} forecasts
              </h2>
              <select
                aria-label="Feature set"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                className={control}
              >
                {["Statistics", "Statistics + geometry", "Full"].map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </div>
            <p className={muted}>
              Full adds experimental TJR features. Lower Brier and calibration
              error are better.
            </p>
            <div className="overflow-auto mt-3">
              <table className={table}>
                <Head
                  fields={[
                    "Model",
                    "Balanced accuracy",
                    "Brier",
                    "Calibration error",
                    "Positive calls",
                    "Gross bp",
                    "Net bp",
                  ]}
                />
                <tbody>
                  {[...rows.filter((r) => r.group === group), ...baselines].map(
                    (r) => (
                      <tr
                        key={r.model}
                        className={
                          r.model === model
                            ? "bg-teal-500/10 text-teal-200"
                            : ""
                        }
                      >
                        <td>
                          {r.group === "Benchmark" ? (
                            title(r.model)
                          ) : (
                            <button
                              className="underline underline-offset-4"
                              onClick={() => setModel(r.model)}
                            >
                              {r.model}
                            </button>
                          )}
                        </td>
                        <td>{percent(r.balanced_accuracy)}</td>
                        <td>{r.brier.toFixed(5)}</td>
                        <td>{percent(r.ece)}</td>
                        <td>{r.positive}</td>
                        <td>{bp(r.gross)}</td>
                        <td>{bp(r.net)}</td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
            <p className={muted + " mt-3"}>
              Positive calls mean{" "}
              {task === "regime" ? "bullish" : "target first"}. Mean next-open
              to horizon-close return in basis points per isolated long
              observation, with estimated fixed commissions and execution costs.
              Cash earns 0 bp. No portfolio simulation.
            </p>
          </section>
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="font-semibold">Model detail</h2>
            <select
              aria-label="Model detail"
              className={control}
              value={model}
              onChange={(e) => setModel(e.target.value)}
            >
              {full.map((r) => (
                <option key={r.model}>{r.model}</option>
              ))}
            </select>
            <span className={muted}>
              {group} · Training Brier {selected.train?.toFixed(5)} · Test{" "}
              {selected.brier.toFixed(5)}
            </span>
          </div>
          <section className={panel + " overflow-auto"}>
            <table className={table}>
              <Head
                fields={[
                  "Class",
                  "Actual",
                  "Predicted",
                  "Precision",
                  "Recall",
                  "False positives",
                ]}
              />
              <tbody>
                {selected.classes.map((c) => (
                  <tr key={c.label}>
                    <td>{labels[c.label]}</td>
                    <td>{c.support}</td>
                    <td>{c.calls}</td>
                    <td>{percent(c.precision)}</td>
                    <td>{percent(c.recall)}</td>
                    <td>{c.fp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className={muted + " my-3"}>
              Held-out Brier by chronological fold
            </p>
            <div className="grid grid-cols-3 gap-2 xl:grid-cols-6">
              {selected.folds.map((x, i) => (
                <div key={i} className="rounded bg-slate-900 p-2 text-sm">
                  <span className="text-slate-400">Fold {i + 1}</span> ·{" "}
                  {x.toFixed(5)}
                </div>
              ))}
            </div>
          </section>
          <div className="grid gap-4 xl:grid-cols-2">
            <Reliability row={selected} labels={labels} key={task} />
            <section className={panel}>
              <h2 className="font-semibold">Feature importance · Full model</h2>
              <p className={muted}>
                Brier increase after held-out permutation. Correlated inputs can
                mask each other.
              </p>
              <div className="grid gap-2 mt-4">
                {importance.slice(0, 8).map((f) => (
                  <div
                    className="flex gap-2 items-center text-xs"
                    key={f.feature}
                  >
                    <span className="w-32">{f.feature}</span>
                    <div className="flex-1 h-2 rounded bg-slate-800">
                      <div
                        className="h-full rounded bg-sky-400"
                        style={{ width: percent(Math.max(0, f.gain) / peak) }}
                      />
                    </div>
                    <span className="tabular-nums">{f.gain.toFixed(6)}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
          <section className={panel + " overflow-auto"}>
            <h2 className="font-semibold">Incremental value · {model}</h2>
            <p className={muted}>
              Positive Brier gain favors the model on the left. Holm adjustment
              covers all 72 tests.
            </p>
            <table className={table}>
              <Head
                fields={[
                  "Feature set",
                  "Compared with",
                  "Gain",
                  "Holm p",
                  "Evidence",
                ]}
              />
              <tbody>
                {tests.map((t) => (
                  <tr key={t.group + t.base}>
                    <td>{t.group}</td>
                    <td>{title(t.base)}</td>
                    <td>{t.gain.toFixed(6)}</td>
                    <td>{t.holm.toFixed(5)}</td>
                    <td>
                      {t.holm >= 0.05
                        ? "Inconclusive"
                        : t.gain > 0
                          ? "Improved"
                          : "Worse"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </div>
  );
}

function BenchmarkSection({ data }: { data: QuantData["benchmark"] }) {
  const [view, setView] = useState<"gross" | "price" | "stress">("gross");
  const money = (x: number) =>
    x.toLocaleString("en-GB", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  return (
    <section className={panel + " grid min-w-0 gap-4"}>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="font-semibold">Benchmark and Methodology</h2>
        <span className="text-xs text-amber-300">
          Development only · Review pending
        </span>
      </div>
      {!data ? (
        <p role="alert">Benchmark files are missing or failed verification.</p>
      ) : (
        <>
          <p className={muted}>
            10,000 DKK · 15 instruments ·{" "}
            {data.sessions.toLocaleString("en-GB")} sessions · {data.start} to{" "}
            {data.end}
          </p>
          <div className="flex gap-2 flex-wrap">
            {(["gross", "price", "stress"] as const).map((k) => (
              <button
                type="button"
                className={
                  control + (k === view ? " border-teal-500 text-teal-300" : "")
                }
                key={k}
                aria-pressed={view === k}
                onClick={() => setView(k)}
              >
                {
                  {
                    gross: "Gross income",
                    price: "Price only",
                    stress: "Double execution costs",
                  }[k]
                }
              </button>
            ))}
          </div>
          <div className="overflow-auto">
            <table className="w-full text-right text-sm whitespace-nowrap tabular-nums [&_td]:p-2 [&_th]:p-2 [&_tr]:border-b [&_tr]:border-slate-800">
              <thead className="text-slate-400">
                <tr>
                  {[
                    "Portfolio",
                    "Final DKK",
                    "Net return",
                    "CAGR",
                    "Max drawdown",
                    "Costs DKK",
                    "Fills",
                    "Held at end",
                  ].map((x, i) => (
                    <th key={x} className={i ? "" : "text-left"}>
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.results.map((p) => {
                  const r = p[view];
                  return (
                    <tr key={p.name}>
                      <td className="text-left">{p.name}</td>
                      <td>{money(r.final)}</td>
                      <td>{percent(r.net)}</td>
                      <td>{percent(r.cagr)}</td>
                      <td>{percent(r.drawdown)}</td>
                      <td>{money(r.costs)}</td>
                      <td>{r.orders}</td>
                      <td>{r.held}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className={muted}>
            Whole shares · prior close sizing · next open proxy · no terminal
            sale.{" "}
            {view === "price"
              ? "All distributions excluded."
              : "Gross distributions accrue on ex-date before tax. Cash becomes spendable after payment."}{" "}
            {view === "stress"
              ? "Spread and slippage doubled. Fees unchanged."
              : ""}
          </p>
          <p className="text-sm text-amber-300">
            Equal targets funded only six holdings. Annual reference checks
            within 10 bp · {data.checks - data.flags.length}/{data.checks}.
            Review {data.flags.join(" and ")} before total-return approval.
          </p>
          <details className="text-sm">
            <summary className="cursor-pointer">
              Frozen methodology and research gates
            </summary>
            <div className={muted + " mt-3 grid gap-2"}>
              <p>
                The monthly target is 20% each in SPY, EFA, TLT, GLD and DBC.
                USD cash is retained. The model uses IBKR Fixed estimates, 1 bp
                half-spread and 2 bp slippage per side.
              </p>
              <p>
                Initial training through 2020. Expanding evaluation from 2021
                through April 5, 2026 with a holding-horizon gap. Previously
                used dates are diagnostic only. The universe is
                survivor-selected.
              </p>
              <p>
                Require 100 round trips, 50 nonoverlapping exposure periods,
                1,000 sessions, at most 15% drawdown, Sharpe ≥ 0.75, 2
                percentage points of CAGR above monthly and Holm-adjusted
                significance. No strategy has been tested here.
              </p>
              <p>
                {data.events} events · Snapshot {data.version.slice(0, 12)} ·
                Protocol {data.protocol.slice(0, 12)} · Run{" "}
                {data.run.slice(0, 12)}
              </p>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
