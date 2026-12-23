"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { DiscoveryData } from "@/app/api/discovery/route";
import { control, panel } from "../MarketWorkspace";
const pct = (x: number) => (x * 100).toFixed(2) + "%";
const table =
  "text-xs tabular-nums text-right whitespace-nowrap w-full [&_th]:text-slate-400 [&_th]:font-medium [&_td]:p-2 [&_th]:p-2 [&_tr]:border-b [&_tr]:border-slate-800 [&_td:first-child]:text-left";
export default function Discovery() {
  const [mode, setMode] = useState("fixed-gross-base"),
    [key, select] = useState("momentum"),
    [bench, setBench] = useState("Monthly mix");
  const { data: d, isPending } = useQuery<DiscoveryData>({
    queryKey: ["discovery-phase2"],
    queryFn: async () => {
      const r = await fetch("/api/discovery");
      if (!r.ok) throw Error();
      return r.json();
    },
    retry: false,
    staleTime: Infinity,
  });
  if (!d)
    return (
      <section className={panel}>
        Systematic Strategy Discovery ·{" "}
        {isPending
          ? "Loading frozen results…"
          : "Results unavailable or integrity check failed."}
      </section>
    );
  const rows = d.results[mode],
    a = rows[key],
    b = rows[bench],
    test = a.tests![bench];
  const values = [...a.curve, ...b.curve],
    lo = Math.min(...values),
    hi = Math.max(...values);
  const points = (v: number[]) =>
    v
      .map((x, i) =>
        [
          (i * 800) / (v.length - 1),
          160 - (150 * (x - lo)) / (hi - lo || 1),
        ].join(","),
      )
      .join(" ");
  return (
    <section className={panel + " grid gap-3 min-w-0 text-sm"}>
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-semibold">Systematic Strategy Discovery</h2>
        <span className="text-teal-300">
          Complete · 112/112 paths · {d.comparisons} comparisons
        </span>
      </div>
      <p>
        Offline development · 10,000 DKK · {d.sessions} sessions · 4 Jan 2021 –
        2 Apr 2026
      </p>
      <div className="flex flex-wrap gap-4">
        {["Accepted", "Rejected", "Inconclusive"].map((v) => (
          <span key={v}>
            {v}{" "}
            <strong>
              {Object.values(d.decisions).filter((x) => x.status === v).length}
            </strong>
          </span>
        ))}
      </div>
      <div className="flex gap-2 flex-wrap">
        {[
          {
            label: "Scenario",
            value: mode,
            options: Object.keys(d.results),
            change: setMode,
          },
          {
            label: "Rule",
            value: key,
            options: Object.keys(d.rules),
            change: select,
          },
          {
            label: "Comparator",
            value: bench,
            options: d.controls,
            change: setBench,
          },
        ].map((x) => (
          <label key={x.label}>
            {x.label}{" "}
            <select
              className={control}
              value={x.value}
              onChange={(e) => x.change(e.target.value)}
            >
              {x.options.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <p>{d.rules[key]}</p>
      <div className="rounded-lg bg-slate-950/60 p-3">
        <div className="flex gap-4 flex-wrap">
          <span className="text-teal-300">
            {key} · {a.curve.at(-1)} DKK
          </span>
          <span className="text-amber-300">
            {bench} · {b.curve.at(-1)} DKK
          </span>
        </div>
        <svg
          viewBox="0 0 800 170"
          className="w-full max-h-56"
          role="img"
          aria-label="Portfolio and benchmark equity in DKK sampled every five sessions"
        >
          {[a, b].map((r, i) => (
            <polyline
              key={i}
              points={points(r.curve)}
              stroke={i ? "#fcd34d" : "#5eead4"}
              fill="none"
              strokeWidth="2"
            />
          ))}
        </svg>
        <div className="flex justify-between text-xs text-slate-400">
          <span>Dec 2020</span>
          <span>
            Range {lo} – {hi} DKK
          </span>
          <span>Apr 2026</span>
        </div>
      </div>
      <p>
        Paired daily excess vs {bench} · Lower 95% bound{" "}
        {(test.lower * 10000).toFixed(2)} bp · p {test.p.toFixed(4)} · Holm{" "}
        {test.holm.toFixed(4)}
      </p>
      <div className="overflow-auto">
        <table className={table}>
          <thead>
            <tr>
              {[
                "Portfolio",
                "Net",
                "CAGR",
                "Max DD",
                "Sharpe",
                "Trips",
                "Episodes",
                "Turnover",
                "Costs DKK",
                "Holm vs selected",
                "Primary decision",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(rows).map(([k, r]) => (
              <tr key={k} className={k === key ? "bg-teal-900/30" : ""}>
                <td>
                  <button
                    className="underline"
                    onClick={() => (d.rules[k] ? select(k) : setBench(k))}
                  >
                    {k}
                  </button>
                </td>
                <td>{pct(r.net)}</td>
                <td>{pct(r.cagr)}</td>
                <td>{pct(r.dd)}</td>
                <td>{r.sharpe.toFixed(2)}</td>
                <td>{r.trips}</td>
                <td>{r.episodes}</td>
                <td>{r.turnover.toFixed(2)}×</td>
                <td>{r.cost.toFixed(2)}</td>
                <td>{r.tests?.[bench].holm.toFixed(4) ?? "—"}</td>
                <td>{d.decisions[k]?.status ?? "Control"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Decisions use Fixed gross base against Monthly mix. Failed gates for{" "}
        {key} · {d.decisions[key].failed.join(", ") || "None"}
      </p>
      <div className="overflow-auto">
        <table className={table}>
          <thead>
            <tr>
              <th>Walk-forward</th>
              {[
                "2021",
                "2022",
                "2023",
                "2024",
                "2025",
                "2026 to Apr 2",
                "Exposed diagnostic",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[key, bench].map((k) => (
              <tr key={k}>
                <td>{k}</td>
                {[...rows[k].annual, rows[k].diagnostic].map((v, i) => (
                  <td key={i}>{pct(v)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-400">
        Gross income is conditional. Pricing is modeled. April 6 – December 18,
        2026 is excluded from all decisions. No strategy activation.
      </p>
    </section>
  );
}
