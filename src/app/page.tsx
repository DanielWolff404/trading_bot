"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ShadowTrading } from "@/components/ShadowTrading";
import { Activity } from "lucide-react";
import { DashboardNavigation, readDashboardPage, type DashboardPage } from "@/components/DashboardNavigation";
import { useIBKRStatus } from "@/hooks/useIBKRStatus";
import { useGrokStatus } from "@/hooks/useGrokStatus";
import { IBKRDiagnostics } from "@/components/IBKRDiagnostics";
import { GrokSettings } from "@/components/GrokSettings";
import { StatusCard } from "@/components/StatusCard";
import { LearningWorkspace, learningPages } from "@/components/LearningWorkspace";
import { MarketDetail, StockPicker, panel } from "@/components/MarketWorkspace";
import { money, TradeHistory, TradingBot } from "@/components/PaperPanels";
import { feedLabels, quoteTiming, stockSchema, type Stock } from "@/lib/ibkr/market-types";

const storageKey = "ghost.watchlist.v1";
const watchlistLimit = 16;

export default function Dashboard() {
  const [page, setPage] = useState<DashboardPage>("Overview");
  const [navigationReady, setNavigationReady] = useState(false);
  useEffect(() => {
    const update = () => setPage(readDashboardPage());
    update();
    setNavigationReady(true);
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);

  useEffect(() => {
    if (page === "Settings" && location.hash === "#grok-settings") {
      document.getElementById("grok-settings")?.scrollIntoView();
    }
  }, [page]);

  const [stock, setStock] = useState<Stock | null>(null);
  const [watchlist, setWatchlist] = useState<Stock[]>([]);
  useEffect(() => {
    try {
      const loaded = stockSchema.array().max(watchlistLimit).safeParse(JSON.parse(localStorage.getItem(storageKey) ?? "[]"));
      if (loaded.success) setWatchlist(loaded.data);
    } catch { /* The watchlist also works without browser storage. */ }
  }, []);

  function toggleStock(item: Stock) {
    const exists = watchlist.some((entry) => entry.conId === item.conId);
    if (!exists && watchlist.length >= watchlistLimit) return;
    const updated = exists ? watchlist.filter((entry) => entry.conId !== item.conId) : [...watchlist, item];
    setWatchlist(updated);
    try { localStorage.setItem(storageKey, JSON.stringify(updated)); } catch { /* Keep the current session usable. */ }
  }

  const ibkr = useIBKRStatus();
  const showSystemStatus = navigationReady && (page === "Overview" || page === "Settings");
  const grok = useGrokStatus(showSystemStatus);
  const database = useQuery<{ status: "healthy" | "disconnected" | "not_configured"; message?: string }>({
    queryKey: ["database-status"],
    queryFn: async () => {
      const response = await fetch("/api/status/database");
      if (!response.ok) throw new Error("Failed to fetch MySQL status");
      return response.json();
    },
    enabled: showSystemStatus,
    refetchInterval: 30_000,
  });
  const status = ibkr.isError ? undefined : ibkr.data;
  const spy = status?.marketData?.find((row) => row.symbol === "SPY");
  const ready = Boolean(status?.healthy && status.currentAccount);
  const account = ready ? status?.accountInfo : null;
  const positions = ready ? status?.positions : null;
  const accountStatus = ibkr.isError ? "Unable to load IBKR status." :
    status?.message ?? "Waiting for the paper account snapshot.";
  const cards = [
    ["Net liquidation value", account?.totalValue], ["Cash balance", account?.cashValue],
    ["Available funds", account?.availableFunds], ["Buying power", account?.buyingPower],
    ["Portfolio value", account?.portfolioValue], ["Unrealized P&L", ready ? status?.accountUnrealizedPnl : null],
    ["Realized P&L", ready ? status?.accountRealizedPnl : null], ["Account currency", account?.currency],
  ] as const;
  const learningPage = learningPages.find((name) => name === page);
  const marketPage = page === "Markets" || page === "Watchlist";

  const systems = (
    <section>
      <h2 className="mb-3 text-base font-semibold">System status</h2>
      <div className="grid gap-3 md:grid-cols-3">
        <StatusCard title="Interactive Brokers" status={ibkr.isLoading ? "loading" : ibkr.isError ? "error" : status?.status ?? "disconnected"}
          message={status?.message} details={{
            "Paper account": ready ? "Verified against TWS" : "Unverified",
            "SPY feed": spy ? feedLabels[quoteTiming(spy).feed] : "Unavailable",
          }} />
        <StatusCard title="xAI Grok" status={grok.isLoading ? "loading" : grok.isError ? "error" : grok.data?.status ?? "not_configured"}
          message={grok.data?.message} details={{ Model: grok.data?.model }} />
        <StatusCard title="MySQL" status={database.isLoading ? "loading" : database.isError ? "error" : database.data?.status ?? "disconnected"}
          message={database.data?.message} />
      </div>
    </section>
  );

  return (
    <div className="min-h-screen bg-[#0b111c] text-slate-100 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
      <DashboardNavigation page={page} connected={status?.connected ?? false} onNavigate={setPage} />

      <main className="mx-auto w-full max-w-[96rem] px-4 py-6 sm:px-7 lg:px-9">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{page}</h1>
          <div className="flex items-center gap-2 rounded-full border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200">
            <Activity size={14} className={ready ? "text-emerald-400" : "text-amber-400"} aria-hidden="true" />
            {ready ? "Paper account verified" : status?.connected ? "Paper account pending" : "TWS disconnected"}
          </div>
        </header>

        <div className="space-y-6">
          {page === "Overview" && <>
            <section>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-semibold">Account overview</h2>
                {status?.accountUpdatedAt && <p className="text-xs text-slate-400">Balance update received {new Date(status.accountUpdatedAt).toLocaleString()}</p>}
              </div>
              {!account && <p className="mb-3 text-sm text-slate-400">{accountStatus}</p>}
              <dl className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {cards.map(([label, amount]) => <div key={label} className={panel}>
                  <dt className="text-xs text-slate-400 sm:text-sm">{label}</dt>
                  <dd className="mt-2 font-mono text-base font-semibold tabular-nums sm:text-xl">
                    {typeof amount === "string" ? amount : money(amount, account?.currency)}
                  </dd>
                </div>)}
              </dl>
            </section>
            {systems}
          </>}

          {marketPage && <div className="grid items-start gap-4 xl:grid-cols-[minmax(16rem,1fr)_minmax(0,2.4fr)]">
            <StockPicker key={page} stock={stock} watchlist={watchlist} ready={ready} onSelect={setStock} onToggle={toggleStock}
              showSaved={page === "Watchlist"} limit={watchlistLimit} />
            <MarketDetail stock={stock} ready={ready} />
          </div>}

          {page === "Portfolio" && <section className={panel}>
            <h2 className="mb-4 font-semibold">Open positions</h2>
            {!positions ? <p className="text-sm text-slate-400">{accountStatus}</p> :
              !positions.length ? <p className="text-sm text-slate-400">No open positions in the paper account.</p> :
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-left text-sm">
                  <thead className="text-slate-400"><tr>
                    {["Instrument", "Quantity", "Average cost", "Unrealized P&L", "Realized P&L"].map((label) =>
                      <th scope="col" key={label} className="p-3 font-medium">{label}</th>)}
                  </tr></thead>
                  <tbody>{positions.map((position) => <tr key={position.contractId} className="border-t border-slate-800">
                    <td className="p-3 font-semibold">{position.symbol}</td><td className="p-3 font-mono">{position.quantity}</td>
                    <td className="p-3 font-mono">{money(position.averageCost, position.currency)}</td>
                    <td className="p-3 font-mono">{money(position.unrealizedPnl)}</td>
                    <td className="p-3 font-mono">{money(position.realizedPnl)}</td>
                  </tr>)}</tbody>
                </table>
              </div>}
          </section>}

          {(page === "AI Analysis" || page === "Backtesting") &&
            <StockPicker key={page} stock={stock} watchlist={watchlist} ready={ready} onSelect={setStock} onToggle={toggleStock}
              showSaved limit={watchlistLimit} />}
          {learningPage && <LearningWorkspace key={learningPage} page={learningPage} stock={stock} watchlist={watchlist} />}
          {page === "Shadow Trading" && <ShadowTrading />}
          {page === "Trading Bot" && <TradingBot stock={stock} ready={ready} />}
          {page === "Trade History" && <TradeHistory ready={ready} />}
          {page === "Settings" && <>
            <IBKRDiagnostics status={status} />
            <section className={panel}>
              <h2 className="mb-3 font-semibold">Trading permissions</h2>
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div><dt className="text-slate-400">Trading mode</dt><dd>Paper only</dd></div>
                <div><dt className="text-slate-400">Order execution</dt><dd>Disabled</dd></div>
                <div><dt className="text-slate-400">Application API access</dt><dd>Read-only requests</dd></div>
              </dl>
            </section>
            <section id="grok-settings" className={panel}>
              <h2 className="mb-3 font-semibold">Grok settings</h2>
              {grok.data?.settings && grok.data.defaults && grok.data.usage
                ? <GrokSettings settings={grok.data.settings} defaults={grok.data.defaults} usage={grok.data.usage} />
                : <p className="text-sm text-slate-400">{grok.isError ? "Grok settings are unavailable." : "Loading Grok settings…"}</p>}
            </section>
            {systems}
          </>}
        </div>
      </main>
    </div>
  );
}
