"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Book } from "@/lib/shadow/engine";
import { symbols } from "@/lib/research/v2-data";
import { panel } from "./MarketWorkspace";
const cash = (n: number) =>
  n.toLocaleString("en-GB", { style: "currency", currency: "DKK" });
type Snapshot = {
  book: Book;
  ai: { symbol: string; time: string; summary: string }[];
};
export function ShadowTrading() {
  const [mode, setMode] = useState("forward");
  const query = useQuery<Snapshot>({
    queryKey: ["shadow", mode],
    refetchInterval: 10000,
    queryFn: async () => {
      const r = await fetch("/api/shadow?mode=" + mode, { cache: "no-store" });
      if (!r.ok) throw Error("Unavailable");
      return r.json();
    },
  });
  const b = query.data?.book;
  const stale =
    mode === "forward" && (!b || query.isError || Date.now() - b.last > 125000);
  return (
    <div className="space-y-4 text-sm">
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">
            Shadow trading · virtual only
          </h2>
          <select
            className="rounded border border-slate-600 bg-slate-900 p-2"
            aria-label="Simulation"
            value={mode}
            onChange={(e) => setMode(e.target.value)}
          >
            <option value="forward">Forward monitor</option>
            <option value="replay">Archived replay</option>
          </select>
        </div>
        <p className="my-3 text-amber-300">
          Experimental · unverified structure, sweeps, BOS, FVG, IFVG, SMT and
          equilibrium. No order submission.
        </p>
        <p>
          {stale
            ? "HOLD · worker unavailable or stale. Values are last known."
            : b?.status ??
              (query.isError ? "Replay unavailable" : "Loading…")}{" "}
          {b?.last ? new Date(b.last).toLocaleString() : ""}
        </p>
        <p className="mt-2 text-slate-400">
          0.5% planned risk · 1% daily limit · 3 longs maximum · 7 DKK/USD
          assumed · $1 per side + 0.5 bp half-spread and 1 bp slippage.
          {b?.model === "usd"
            ? " USD cash retained after one modeled $2 conversion."
            : mode === "forward" && !b?.trades.length
              ? " USD funding pending a fresh trade."
              : " Original 1 bp FX allowance per side."}
          {b?.wallet && (
            <span className="block">
              Virtual cash · {cash(b.wallet.dkk)} + USD{" "}
              {b.wallet.usd.toFixed(2)} · Conversion fees{" "}
              {cash(b.wallet.fxFeesDKK)}
            </span>
          )}
        </p>
      </section>
      {b && (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Object.entries({
              Equity: b.equity,
              "Available cash": b.cash,
              "Net P&L": b.equity - 10000,
              "Session P&L": b.equity - b.start,
            }).map(([label, n]) => (
              <div key={label} className={panel}>
                {label}
                <div className="mt-2 text-xl font-semibold tabular-nums">
                  {cash(n)}
                </div>
              </div>
            ))}
          </section>
          <section className={panel}>
            <h3 className="font-semibold">
              Signals & risk decisions {b.locked ? "· daily lock active" : ""}
            </h3>
            {symbols.map((symbol) => {
              const row = b.latest.find((x) => x.symbol === symbol);
              return (
                <div
                  key={symbol}
                  className="mt-3 grid gap-2 border-t border-slate-700 pt-3 sm:grid-cols-[5rem_4rem_1fr]"
                >
                  <strong>{symbol}</strong>
                  <span className="text-sky-300">
                    {stale ? "HOLD" : row?.action ?? "HOLD"}
                  </span>
                  <div>
                    {stale ? "No fresh worker update" : row?.reason}
                    <p className="break-words text-slate-400">
                      {!stale && row?.summary}
                    </p>
                  </div>
                </div>
              );
            })}
          </section>
          <section className={panel}>
            <h3 className="font-semibold">
              Open virtual longs · {b.positions.length}/3
            </h3>
            {!b.positions.length && <p>No open positions</p>}
            {b.positions.map((p) => (
              <p key={p.symbol}>
                {p.symbol} × {p.quantity} · entry ${p.entry} · last mark $
                {p.mark} · stop ${p.stop} · target ${p.target.toFixed(2)} ·
                planned risk {cash(p.risk)}
              </p>
            ))}
          </section>
          <section className={panel}>
            <h3 className="font-semibold">
              Trade history · USD reference prices
            </h3>
            <div className="max-h-80 overflow-auto">
              {!b.trades.length && "No virtual fills"}
              {[...b.trades].reverse().map((t) => (
                <p key={t.time + t.symbol} className="mt-2">
                  {new Date(t.time).toLocaleString()} · {t.action} {t.quantity}{" "}
                  {t.symbol} @ ${t.price?.toFixed(2)} · {t.reason} ·{" "}
                  {t.net === undefined
                    ? "Risk " + cash(t.risk ?? 0)
                    : cash(t.net)}
                </p>
              ))}
            </div>
          </section>
          <section className={panel}>
            <h3 className="font-semibold">
              Archived AI reasoning · context only
            </h3>
            {!query.data?.ai.length &&
              "No saved commentary available. No AI requests made by shadow mode."}
            {query.data?.ai.map((a) => (
              <p key={a.symbol}>
                {a.symbol} · {new Date(a.time).toLocaleString()} · {a.summary}
              </p>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
