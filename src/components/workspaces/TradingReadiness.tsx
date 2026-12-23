import { useQuery } from "@tanstack/react-query";
import type { ReadinessReport } from "../../../scripts/trading-readiness";
import { panel } from "../MarketWorkspace";
import { muted } from "./shared";

export function TradingReadiness() {
  const { data: r, isError } = useQuery({
    queryKey: ["trading-readiness"],
    queryFn: async (): Promise<ReadinessReport> => {
      const res = await fetch("/api/learning/readiness", { cache: "no-store" });
      if (!res.ok) throw Error();
      return res.json();
    },
    retry: false,
  });
  if (!r)
    return (
      <p className={muted}>
        {isError
          ? "Readiness snapshot unavailable"
          : "Loading readiness snapshot…"}
      </p>
    );
  const j = r.journal;
  const money = (n: number) =>
    n.toLocaleString("en-GB", { maximumFractionDigits: 2 }) + " DKK";
  return (
    <section className={panel + " space-y-3"}>
      <h2 className="font-semibold">
        Trading readiness · <span className="text-amber-300">Failed</span>
      </h2>
      <p className={muted}>
        Local snapshot · {new Date(r.at).toLocaleString()} · {r.approved}{" "}
        approved source rules · {r.drafts} drafts · Emergency Kill Switch
        enabled at assessment
      </p>
      <p>
        Simulation blocked. Entry, exit, protective stop and invalidation rules
        need manual approval. No Grok request or order was made.
      </p>
      <div className="grid gap-2 grid-cols-2 md:grid-cols-4">
        {Object.entries({
          "Starting balance": money(j.starting),
          "Current balance": money(j.current),
          "Total P&L": money(j.pnl),
          Trades: j.trades,
          "Wins / losses": j.wins + " / " + j.losses,
          "Rejected trades": j.rejected,
          "Win rate":
            j.winRate === null ? "—" : (100 * j.winRate).toFixed(1) + "%",
          "Profit factor": j.profitFactor?.toFixed(2) ?? "—",
          "Maximum drawdown": j.drawdown === null ? "—" : money(j.drawdown),
          "Average risk to reward":
            j.rewardR === null ? "—" : "1 to " + j.rewardR.toFixed(2),
        }).map(([label, value]) => (
          <div key={label} className="rounded bg-slate-950 p-2">
            <p className={muted}>{label}</p>
            {value}
          </div>
        ))}
      </div>
      <p className={muted}>
        Untouched starting capital. Dashes indicate no sample. The local HOLD
        checks below never proposed a trade.
      </p>
      <details>
        <summary>Decision log and IBKR coverage</summary>
        {r.markets.map((m) => (
          <div key={m.symbol} className="my-3 border-t border-slate-700 py-2">
            <strong>
              {m.symbol} · {m.action}
            </strong>{" "}
            · {m.reason}
            <p className={muted}>
              Last minute close {m.comparison.minuteClose} USD · daily close{" "}
              {m.comparison.dailyClose} USD · {m.comparison.disagreements}{" "}
              mismatches in {m.comparison.overlap} overlapping five-minute
              closes
            </p>
            <p className={muted}>
              Final 30% by time · 20 prior bars · SMT peer {m.peer} · local
              event counts only
            </p>
            {m.series.map((s) => (
              <details key={s.frame}>
                <summary>
                  {s.frame} · {s.bars} bars · {s.invalid} invalid · {s.missing}{" "}
                  missing by schedule · {s.holdout} diagnostic bars
                </summary>
                <p>
                  {s.first} to {s.last} · Diagnostic window from {s.holdoutFrom}{" "}
                  · {s.aligned} aligned peer windows
                </p>
                <p className={muted}>
                  {Object.entries(s.counts)
                    .map(([k, v]) => k + " " + v)
                    .join(" · ")}
                </p>
              </details>
            ))}
          </div>
        ))}
      </details>
      <details>
        <summary>
          Prior comprehension exam · {r.exam?.overall.toFixed(1)}% ·{" "}
          {r.remaining} unseen forms left
        </summary>
        {Object.entries(r.groups).map(([name, g]) => (
          <p key={name}>
            {name} · {g.correct}/{g.total}
          </p>
        ))}
        <p className={muted}>
          Educational performance only. No independent market decisions were
          graded.
        </p>
      </details>
      <details>
        <summary>
          {r.refs.length} verified TJR references · educational only
        </summary>
        {r.refs.map((ref) => (
          <div key={ref.id} className="my-3">
            <p>{ref.statement}</p>
            <p className={muted}>
              {ref.title} · {ref.seconds}s · {ref.topics.join(" · ")} · {ref.id}
            </p>
            <q>{ref.quotation}</q>
          </div>
        ))}
      </details>
    </section>
  );
}
