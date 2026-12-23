"use client";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Database, Clock3, Layers, AlertTriangle } from "lucide-react";
import type { ArchiveStatus } from "@/lib/archive/status";
import { control, panel } from "../MarketWorkspace";
import { muted } from "./shared";

const number = (n: number) => n.toLocaleString();
const time = (n: number) => new Date(n).toLocaleString();
const periods = ["1d", "4h", "1h", "15m"];
const names: Record<string, string> = {
  "1d": "Daily",
  "4h": "Four-hour",
  "1h": "Hourly",
  "15m": "15-minute",
  cal: "Calendar",
};
const table =
  "w-full whitespace-nowrap text-right text-sm tabular-nums [&_th]:font-medium [&_th]:text-slate-400 [&_th]:px-2 [&_td]:px-2 [&_td]:py-3 [&_th]:py-3 [&_tr]:border-b [&_tr]:border-slate-800 [&_td:first-child]:text-left [&_th:first-child]:text-left";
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
export default function HistoricalDataCenter() {
  const [frame, setFrame] = useState("1d");
  const q = useQuery<ArchiveStatus>({
    queryKey: ["history-center"],
    queryFn: async () => {
      const r = await fetch("/api/history-center", { cache: "no-store" });
      if (!r.ok) throw Error();
      return r.json();
    },
    refetchInterval: 10000,
    retry: false,
  });
  if (!q.data)
    return (
      <section className={panel} role="status">
        {q.isPending
          ? "Reading MySQL archive…"
          : "Historical data unavailable. Check the local database and collector."}
      </section>
    );
  const { streams, meta, failed, quality: a, bytes, cap, floor } = q.data;
  const minute = q.data.minute.filter((x) => x.frame === frame);
  const pages = streams.reduce((n, x) => n + x.pages, 0);
  const candles = streams.filter((x) => x.frame !== "cal");
  const count = candles.reduce((n, x) => n + x.rows, 0);
  const stale =
    meta &&
    Date.now() - meta.updated > 150000 &&
    !meta.state.startsWith("Finished") &&
    !meta.state.startsWith("Queue exhausted") &&
    meta.state !== "Paused";
  const selected = streams.filter((s) => s.frame === frame);
  const total = (
    field:
      | "unverified"
      | "missing"
      | "offGrid"
      | "duplicates"
      | "missingVolume",
  ) => (a ? number(a.streams.reduce((n, s) => n + s[field], 0)) : "Pending");
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={muted}>
          Development only · {floor} through {cap} · IBKR TRADES · Regular hours
        </p>
        <span className="rounded-full border border-amber-700/60 px-3 py-1 text-xs text-amber-300">
          Review pending · No validation access
        </span>
      </div>
      {q.isError && (
        <p role="alert" className="text-amber-300">
          Refresh failed. Showing the last snapshot.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            title: "Native candles",
            value: number(count),
            note: pages + " committed batches incl. calendars",
            Icon: Layers,
          },
          {
            title: "MySQL data and indexes",
            value: bytes ? (bytes / 1048576).toFixed(2) + " MiB" : "Pending",
            note: "Estimated allocation · may lag writes",
            Icon: Database,
          },
          {
            title: "Missing bars",
            value: total("missing"),
            note: total("unverified") + " bars awaiting calendar checks",
            Icon: AlertTriangle,
          },
          {
            title: "Worker",
            value: stale ? "Heartbeat overdue" : meta?.state ?? "Not started",
            note:
              meta?.wake && meta.wake > Date.now()
                ? "Retry " + time(meta.wake)
                : meta
                  ? "Updated " + time(meta.updated)
                  : "Awaiting checkpoint",
            Icon: Clock3,
          },
        ].map(({ title, value, note, Icon }) => (
          <section className={panel} key={title}>
            <div className="flex items-center justify-between text-sm text-slate-400">
              {title}
              <Icon size={16} />
            </div>
            <div className="my-2 text-xl font-semibold">{value}</div>
            <p className="text-xs text-slate-400">{note}</p>
          </section>
        ))}
      </div>
      <section className={panel}>
        <h2 className="font-semibold text-amber-300">
          Research blocked · price returns only
        </h2>
        <p className={muted}>
          Estimated active queue finish{" "}
          {q.data.eta && !stale ? time(q.data.eta) : "unavailable"} · about{" "}
          {number(q.data.pending)} pages left at 54 per 10 minutes with
          uninterrupted access. Retries and partial responses extend this
          estimate.
          {!!q.data.excluded && (
            <span className="text-amber-300">
              {" "}
              Incomplete streams excluded from estimate · {q.data.excluded}
            </span>
          )}
        </p>
        <p className={muted}>
          Official closes, auction prints and complete corporate actions are
          unverified. No total returns.
        </p>
        {q.data.version && (
          <p className={muted}>
            Snapshot {q.data.version.version.slice(0, 12)} ·{" "}
            {q.data.version.pages} of {pages} stored pages · prior ECB valuation
            covers {q.data.version.days - q.data.version.missing} of{" "}
            {q.data.version.days} dates including {q.data.version.bridged}{" "}
            without same-day observations.
          </p>
        )}
      </section>
      <section className={panel + " min-w-0"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Historical coverage</h2>
          <span className={muted}>{meta?.job?.replace(/_/g, " ")}</span>
        </div>
        <div className="my-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {periods.map((f) => {
            const rows = candles.filter((r) => r.frame === f),
              v = rows.reduce((n, r) => n + r.progress, 0) / rows.length;
            return (
              <button
                type="button"
                aria-pressed={frame === f}
                key={f}
                onClick={() => setFrame(f)}
                className={
                  control +
                  " text-left " +
                  (frame === f ? "border-teal-500 bg-teal-500/10" : "")
                }
              >
                <span className="flex justify-between gap-2">
                  {names[f]}
                  <span className="text-teal-300">
                    {(v < 1 ? Math.min(99.9, 100 * v) : 100).toFixed(1)}%
                  </span>
                </span>
                <progress
                  aria-label={names[f] + " date span"}
                  max={1}
                  value={v}
                  className="my-1 block h-2 w-full accent-teal-400"
                />
                <span className="text-xs text-slate-400">
                  {number(rows.reduce((n, r) => n + r.rows, 0))} candles
                </span>
              </button>
            );
          })}
        </div>
        <div className="overflow-auto">
          <table className={table}>
            <Head
              fields={[
                "Instrument",
                "First date",
                "Last date",
                "Candles",
                "Checked slots",
                "Missing",
                "Off grid",
                "Daily close Δ",
              ]}
            />
            <tbody>
              {selected.map((r) => {
                const x = a?.streams.find(
                  (t) => t.symbol === r.symbol && t.frame === frame,
                );
                const problem = failed.find(
                  (t) => t.symbol === r.symbol && t.frame === frame,
                );
                return (
                  <tr key={r.symbol}>
                    <td className="font-semibold">
                      {r.symbol}
                      {problem && (
                        <span className="ml-2 text-xs text-amber-300">
                          Incomplete · {problem.state}
                        </span>
                      )}
                    </td>
                    <td>{r.from ?? "Queued"}</td>
                    <td>{r.to ?? "—"}</td>
                    <td>{number(r.rows)}</td>
                    <td>{x ? number(x.expected) : "—"}</td>
                    <td>{x?.expected ? x.missing : "—"}</td>
                    <td>{x?.offGrid ?? "—"}</td>
                    <td className={x?.differ ? "text-amber-300" : ""}>
                      {x?.compared ? x.differ + " / " + x.compared : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={muted + " mt-3"}>
          Progress is mean date span across eligible instruments. Gaps count
          only scheduled slots in checked spans. Daily close Δ counts unequal
          final closes on overlapping sessions.
        </p>
        <p className={muted}>
          {a
            ? "Audit " +
              time(a.at) +
              " · " +
              a.stored +
              " of " +
              pages +
              " batches checked"
            : "Integrity audit pending"}
        </p>
      </section>
      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <section className={panel + " overflow-auto"}>
          <h2 className="font-semibold">Calendar and currency coverage</h2>
          {a && (
            <>
              <table className={table}>
                <Head fields={["Symbol", "Sessions", "Short", "Missing FX"]} />
                <tbody>
                  {a.calendars.map((c) => (
                    <tr key={c.symbol}>
                      <td>{c.symbol}</td>
                      <td>{number(c.count)}</td>
                      <td>{c.short}</td>
                      <td>{c.fxMissing}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className={muted + " mt-3"}>
                ECB · {number(a.fx.count)} reference rates, DKK per USD ·{" "}
                {a.fx.from} to {a.fx.to}. Raw same-day gaps shown above.
                Snapshot valuations use the previous available observation
                within seven days. Session dates follow New York time.
              </p>
            </>
          )}
        </section>
        <section className={panel + " grid content-start gap-3"}>
          <h2 className="font-semibold">Quality and collection notices</h2>
          <p className={muted}>
            {a ? a.corrupt : "—"} batch integrity failures ·{" "}
            {total("duplicates")} stored duplicates · {total("offGrid")}{" "}
            off-grid timestamps · {total("missingVolume")} missing volumes ·{" "}
            {a?.fx.errors ?? "—"} FX errors
          </p>
          {failed.map((x) => (
            <p
              className="text-sm text-amber-300"
              key={x.symbol + x.frame + x.through}
            >
              {x.symbol} · {names[x.frame]} through {x.through} · {x.state} ·{" "}
              {x.issue} · attempt {x.attempts}
              {x.state !== "retry" &&
                " · awaiting review, other streams remain eligible"}
            </p>
          ))}
          <p className="text-sm text-amber-300">
            Native daily prices and intraday closes differ. Both series are
            retained separately.
          </p>
          <p className={muted}>
            Dividend adjustments, corporate-action coverage and point-in-time
            index membership remain unverified. The selected universe has
            survivorship bias.
          </p>
          {minute.length > 0 && (
            <p className={muted}>
              {names[frame]} vs archived last minute ·{" "}
              {minute.reduce((n, x) => n + x.differ, 0)} close differences
              across {minute.reduce((n, x) => n + x.matchedDates, 0)}{" "}
              overlapping instrument-days in the 180-session audit. Maximum
              absolute difference $
              {Math.max(...minute.map((x) => x.max ?? 0)).toFixed(2)}.
            </p>
          )}
          <details className="text-sm">
            <summary className="cursor-pointer">
              Known split checks · native price continuity
            </summary>
            {a?.splits.map((s) => (
              <p key={s.date + s.symbol} className="mt-2">
                {s.symbol} · {s.date} · {s.ratio}:1 ·{" "}
                {s.openToPrevious === null
                  ? "Awaiting coverage"
                  : "open / prior close " + s.openToPrevious.toFixed(4)}
              </p>
            ))}
          </details>
        </section>
      </div>
      {q.data.candidates.length > 0 && (
        <section className={panel}>
          <h2 className="font-semibold">Daily expansion</h2>
          <p className={muted + " my-2"}>
            USD contract matches. Returned history establishes access for those
            pages only. Private use only.
          </p>
          <div className="flex flex-wrap gap-2">
            {q.data.candidates.map((s) => (
              <span
                className="rounded border border-slate-700 px-3 py-1 text-sm"
                key={s}
              >
                {s} ·{" "}
                {streams.find((x) => x.frame === "1d" && x.symbol === s)?.rows
                  ? "History received"
                  : "Awaiting history"}
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
