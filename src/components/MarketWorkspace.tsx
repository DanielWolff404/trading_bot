"use client";

import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, Plus, Search, X } from "lucide-react";
import { fetchMarket, useHistory, useQuote } from "@/hooks/useMarket";
import { feedLabels, formatQuoteAge, quoteTiming, quoteWarning, ranges, type Stock } from "@/lib/ibkr/market-types";
import { CandlestickChart } from "./CandlestickChart";

export const panel = "rounded-xl border border-slate-800 bg-[#101722] p-4 sm:p-5";
export const control = "rounded-lg border border-slate-700 bg-[#0b111c] px-3 py-2 text-sm text-slate-100";
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });

export function StockPicker({ stock, watchlist, ready, onSelect, onToggle, showSaved, limit }: {
  stock: Stock | null; watchlist: Stock[]; ready: boolean;
  onSelect: (stock: Stock) => void; onToggle: (stock: Stock) => void; showSaved: boolean; limit: number;
}) {
  const [input, setInput] = useState("");
  const [term, setTerm] = useState("");
  const results = useQuery({
    queryKey: ["stock-search", term],
    queryFn: ({ signal }) => fetchMarket<Stock[]>({ kind: "search", text: term }, signal),
    enabled: ready && Boolean(term),
    staleTime: 300_000,
    retry: false,
  });
  const filtered = watchlist.filter((item) =>
    [item.symbol, item.name, item.exchange].some((value) => value?.toLowerCase().includes(input.trim().toLowerCase())));

  const shownResults = results.data?.filter((item) =>
    !showSaved || !filtered.some((saved) => item.conId === saved.conId));

  function search(event: FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (text === term) void results.refetch();
    else setTerm(text);
  }

  return (
    <section className={panel} aria-labelledby="stock-picker">
      <h2 id="stock-picker" className="mb-4 font-semibold">{showSaved ? "Saved stocks" : "Find a stock"}</h2>
      <form className="flex gap-2" onSubmit={search}>
        <input aria-label={showSaved ? "Filter watchlist or search IBKR" : "Search IBKR by symbol or company"}
          placeholder="Symbol or company" value={input} onChange={(event) => setInput(event.target.value)}
          maxLength={32} className={`${control} min-w-0 flex-1`} />
        <button type="submit" className={`${control} disabled:opacity-40`} disabled={!ready || !input.trim()} aria-label="Search IBKR">
          <Search size={16} aria-hidden="true" />
        </button>
      </form>
      {showSaved && <div className="mt-3 space-y-1">
        {filtered.map((item) => <StockRow key={item.conId} item={item} selected={stock?.conId === item.conId}
          saved showQuote={ready} onSelect={onSelect} onToggle={onToggle} />)}
        {filtered.length === 0 && <p className="py-2 text-sm text-slate-400">
          {watchlist.length ? "No saved stocks match." : "Search IBKR and add stocks to this browser’s watchlist."}
        </p>}
      </div>}
      {!ready && <p className="mt-3 text-sm text-slate-400">Stock search requires a verified paper connection.</p>}
      {ready && term && (
        <div aria-live="polite" className="mt-4 space-y-1">
          <h3 className="mb-2 text-xs font-medium text-slate-400">IBKR results for {term}</h3>
          {results.isFetching && <p className="text-sm text-slate-400">Searching TWS…</p>}
          {results.isError && <p role="alert" className="text-sm text-amber-300">{results.error.message}</p>}
          {shownResults?.map((item) => <StockRow key={item.conId} item={item} selected={stock?.conId === item.conId}
            saved={watchlist.some((saved) => item.conId === saved.conId)} onSelect={onSelect}
            onToggle={onToggle} full={watchlist.length >= limit} />)}
          {shownResults?.length === 0 && <p className="text-sm text-slate-400">
            {results.data?.length ? "Matching stocks are already saved above." : "No matching stocks."}
          </p>}
        </div>
      )}
    </section>
  );
}

function StockRow({ item, selected, saved, full, showQuote, onSelect, onToggle }: {
  item: Stock; selected: boolean; saved: boolean; full?: boolean; showQuote?: boolean;
  onSelect: (stock: Stock) => void; onToggle: (stock: Stock) => void;
}) {
  return (
    <div className={`flex items-center rounded-lg border ${selected ? "border-emerald-400/40 bg-emerald-400/10" : "border-transparent hover:bg-slate-800"}`}>
      <button type="button" aria-pressed={selected} onClick={() => onSelect(item)} className="min-w-0 flex-1 px-2 py-2 text-left">
        <span className="block truncate text-sm font-medium">{item.symbol} <span className="text-xs font-normal text-slate-400">{item.exchange} · {item.currency}</span></span>
        {item.name && <span className="block truncate text-xs text-slate-400">{item.name}</span>}
      </button>
      {showQuote && <SavedQuote stock={item} />}
      <button type="button" disabled={!saved && full} onClick={() => onToggle(item)}
        aria-label={`${saved ? "Remove" : "Save"} ${item.symbol}`} className="p-3 text-slate-300 hover:text-emerald-300 disabled:opacity-40">
        {saved ? <X size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
      </button>
    </div>
  );
}

function SavedQuote({ stock }: { stock: Stock }) {
  const quote = useQuote(stock, true);
  const data = quote.isError ? undefined : quote.data;
  return <div className="text-right font-mono text-xs text-slate-300">
    <p>{data?.price == null ? "—" : number.format(data.price)}</p>
    <p className="font-sans text-slate-400">{data ? feedLabels[quoteTiming(data).feed] : "Unavailable"}</p>
  </div>;
}

export function MarketDetail({ stock, ready }: { stock: Stock | null; ready: boolean }) {
  const [range, setRange] = useState<(typeof ranges)[number]>("1M");
  const quote = useQuote(stock, ready);
  const chart = useHistory(stock, range, ready);
  const data = ready && !quote.isError ? quote.data : undefined;
  const timing = data && quoteTiming(data);
  const amount = (value: number | null | undefined) => value == null ? "—" : number.format(value);
  return (
    <section className={panel}>
      {!stock ? <div className="grid min-h-64 place-content-center justify-items-center gap-3 text-center text-sm text-slate-400">
        <BarChart3 aria-hidden="true" className="text-emerald-400" />
        Select a stock to view its quote and chart.
      </div> : <>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">{stock.symbol} <span className="ml-2 text-sm font-normal text-slate-400">{stock.exchange} · {stock.currency}</span></h2>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums">{amount(data?.price)}</p>
          </div>
          <div className="text-sm text-slate-300">
            <p className={`rounded-md px-2 py-1 text-center font-medium ${timing?.feed === "real-time" ? "bg-emerald-400/15 text-emerald-300" : "bg-slate-800 text-slate-200"}`}>
              {timing ? feedLabels[timing.feed] : "Unavailable"}
            </p>
            <p className="mt-2">Volume {amount(data?.volume)}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-400">
          <span>Last trade {data?.marketTime ? new Date(data.marketTime).toLocaleString() : "—"}</span>
          <span>Last price received {data?.receivedAt ? new Date(data.receivedAt).toLocaleString() : "—"}</span>
        </div>
        {timing?.ageMs != null && <p className="mt-1 text-xs text-slate-400">
          {data?.marketTime ? "Trade age" : "Time since receipt"} {formatQuoteAge(timing.ageMs)}{timing.stale ? " · Stale" : ""}
        </p>}
        {data?.warning != null && <p role="status" className="mt-3 text-xs text-amber-300">{quoteWarning(data.warning)}</p>}
        {quote.isError && ready && <p role="alert" className="mt-3 text-sm text-amber-300">{quote.error.message}</p>}
        <div className="my-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-4">
          <h3 className="text-sm font-medium text-slate-300">IBKR historical trades · Regular session</h3>
          <div className="flex gap-1">
            {ranges.map((item) => <button key={item} type="button" aria-pressed={range === item} onClick={() => setRange(item)}
              className={`rounded px-3 py-1 text-xs ${range === item ? "bg-emerald-400/15 text-emerald-200" : "bg-slate-800 text-slate-300"}`}>{item}</button>)}
          </div>
        </div>
        {!ready ? <p className="text-sm text-slate-400">Waiting for the verified paper connection.</p> :
          chart.isError ? <p role="alert" className="text-sm text-amber-300">{chart.error.message}</p> :
          chart.data ? <CandlestickChart key={`${stock.conId}:${range}`} bars={chart.data} currency={stock.currency} /> :
          <p className="text-sm text-slate-400">Requesting historical data from TWS…</p>}
      </>}
    </section>
  );
}
