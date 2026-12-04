import type { IBKRStatus } from "@/hooks/useIBKRStatus";
import { diagnosticStocks, emptyQuote, feedLabels, formatQuoteAge, livePermission, quoteTiming, quoteWarning } from "@/lib/ibkr/market-types";
import { panel } from "./MarketWorkspace";

export function IBKRDiagnostics({ status }: { status?: IBKRStatus }) {
  const diagnostics = status?.diagnostics;
  const quotes = status?.marketData ?? diagnosticStocks.map(({ symbol }) => ({ symbol, ...emptyQuote() }));
  const checks = [
    ["Paper socket", diagnostics?.localPaperEndpoint ? `127.0.0.1:7497 · ${status?.connected ? "Connected" : "Waiting for TWS"}` : "Unverified"],
    ["Last TWS heartbeat", status?.lastHeartbeat ? new Date(status.lastHeartbeat).toLocaleString() : "—"],
    ["Configured paper account", diagnostics?.paperAccountMatched ? "Exact match" : "Unverified"],
    ["Order execution", "Disabled"],
    ["TWS Read-Only API", "Verify in TWS"],
    ["TWS localhost-only access", "Verify in TWS"],
  ];

  return <section className={panel} aria-labelledby="ibkr-diagnostics">
    <h2 id="ibkr-diagnostics" className="mb-3 font-semibold">IBKR Connection Diagnostics</h2>
    <dl className="grid gap-3 text-sm sm:grid-cols-3">
      {checks.map(([label, value]) => <div key={label}>
        <dt className="text-slate-400">{label}</dt>
        <dd>{value}</dd>
      </div>)}
    </dl>
    {status?.message && <p className="mt-3 text-sm text-amber-300">{status.message}</p>}
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-slate-400">
          <tr>{["Symbol", "Feed", "Live permission", "Last update", "Age", "IBKR notice"].map((header) =>
            <th key={header} scope="col" className="px-2 py-2 font-medium">{header}</th>
          )}</tr>
        </thead>
        <tbody>
          {quotes.map((quote) => {
            const { updatedAt, ageMs, stale, feed } = quoteTiming(quote);
            return <tr key={quote.symbol} className="border-t border-slate-800 align-top">
              <th scope="row" className="px-2 py-2">{quote.symbol}</th>
              <td className="whitespace-nowrap px-2 py-2">{feedLabels[feed]}{stale ? " · Stale" : ""}</td>
              <td className="px-2 py-2">{livePermission(quote)}</td>
              <td className="whitespace-nowrap px-2 py-2">
                {updatedAt === null ? "—" : new Date(updatedAt).toLocaleString()}
                {updatedAt !== null && <span className="block text-xs text-slate-400">{quote.marketTime === null ? "Received" : "Trade"}</span>}
              </td>
              <td className="whitespace-nowrap px-2 py-2">{formatQuoteAge(ageMs)}</td>
              <td className="min-w-40 px-2 py-2 text-amber-300">{quote.warning === null ? "—" : quoteWarning(quote.warning)}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </div>
    <p className="mt-4 text-xs text-slate-400">
      In TWS Paper Trading, open File (Mosaic) or Edit (Classic) → Global Configuration → API → Settings.
      Check Enable ActiveX and Socket Clients, Read-Only API, and Allow connections from localhost only.
      Set Socket port to 7497 and remove non-loopback Trusted IPs.
    </p>
  </section>;
}
