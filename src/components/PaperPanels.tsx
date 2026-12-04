"use client";

import { useFills, useQuote } from "@/hooks/useMarket";
import { freshSignal, type Stock } from "@/lib/ibkr/market-types";
import { panel } from "./MarketWorkspace";

const decimal = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });
export const money = (value: number | null | undefined, currency?: string) =>
  value == null ? "—" : `${currency ? `${currency} ` : ""}${decimal.format(value)}`;

export function TradeHistory({ ready }: { ready: boolean }) {
  const fills = useFills(ready);
  return (
    <section className={panel}>
      <h2 className="font-semibold">Paper executions</h2>
      <p className="mb-4 mt-1 text-sm text-slate-400">Fills available to this TWS API client in the current session.</p>
      {!ready ? <p className="text-sm text-slate-400">Waiting for the verified paper connection.</p> :
        fills.isError ? <p role="alert" className="text-sm text-amber-300">{fills.error.message}</p> :
        !fills.data ? <p className="text-sm text-slate-400">Requesting fills from TWS…</p> :
        !fills.data.length ? <p className="text-sm text-slate-400">TWS returned no paper fills for this client.</p> :
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-left text-sm">
            <thead className="text-slate-400"><tr>
              {["TWS execution time", "Instrument", "Side", "Quantity", "Price"].map((item) =>
                <th scope="col" className="p-3" key={item}>{item}</th>)}
            </tr></thead>
            <tbody>{fills.data.map((fill) => <tr key={fill.id} className="border-t border-slate-800">
              <td className="p-3">{fill.time}</td><td className="p-3 font-semibold">{fill.symbol}</td>
              <td className="p-3">{fill.side}</td><td className="p-3">{decimal.format(fill.quantity)}</td>
              <td className="p-3 font-mono">{money(fill.price, fill.currency)}</td>
            </tr>)}</tbody>
          </table>
        </div>}
    </section>
  );
}

export function TradingBot({ stock, ready }: { stock: Stock | null; ready: boolean }) {
  const quote = useQuote(stock, ready);
  const signal = ready && !quote.isError && quote.data ? freshSignal(quote.data) : null;
  return (
    <section className={panel}>
      <h2 className="font-semibold">Signal readiness</h2>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
        <div><dt className="text-slate-400">Paper account</dt><dd>{ready ? "Verified" : "Unavailable"}</dd></div>
        <div><dt className="text-slate-400">Selected stock</dt><dd>{stock?.symbol ?? "Select a stock in Markets"}</dd></div>
        <div><dt className="text-slate-400">Real-time trade</dt><dd>{signal ? new Date(signal.time).toLocaleString() : "Fresh trade required"}</dd></div>
      </dl>
      <p className="mt-4 text-sm text-slate-400">Order execution is disabled. Generate signals manually in AI Analysis.</p>
    </section>
  );
}
