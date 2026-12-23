import baseline from "@/research-baseline.json";
import { TradingReadiness } from "./TradingReadiness";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Line, LineChart, ResponsiveContainer, Tooltip, YAxis } from "recharts";
import { timeframes, type Stock } from "@/lib/ibkr/market-types";
import type { analyze, runBacktest } from "@/lib/learning/analysis";
import type { backtest } from "@/lib/learning/engine";
import { conditionSchema } from "@/lib/learning/types";
import { panel, control } from "../MarketWorkspace";
import { request, Field, Citation, RuleSelection, button, muted, type Dashboard, type Finding } from "./shared";

type Analysis = Awaited<ReturnType<typeof analyze>>;
type Metrics = NonNullable<ReturnType<typeof backtest>>;
function Results({ metrics, currency }: { metrics: Metrics; currency: string }) {
  const percent = (value: number | null) => value === null ? "—" : `${(value * 100).toFixed(1)}%`;
  const num = (value?: number | null) => value == null ? "—" : value.toFixed(2);
  return <div className="overflow-x-auto">
    <table className="w-full text-left text-sm">
      <thead><tr className="text-slate-400"><th scope="col" className="p-2">Metric</th><th scope="col" className="p-2">Development</th>
        <th scope="col" className="p-2">Out-of-sample segment</th></tr></thead>
      <tbody>{([
        ["First bar", "firstBar", (value: string) => value], ["Last bar", "lastBar", (value: string) => value],
      ] as const).map(([label, key, format]) => <tr key={key} className="border-t border-slate-800">
        <th scope="row" className="p-2 font-medium">{label}</th>
        <td className="p-2">{format(metrics.development[key])}</td><td className="p-2">{format(metrics.outOfSample[key])}</td>
      </tr>)}
      {([
        ["Bars", "bars", String], ["Bars with missing rule data", "skippedBars", String],
        ["Suspected missing execution bars", "missingExecutionBars", (value: number | undefined) => value ?? "—"], ["Trades", "trades", String],
        [`Net P&L (${currency})`, "netPnl", num], ["Win rate", "winRate", percent], ["Profit factor", "profitFactor", num],
        ["Expectancy (USD per trade)", "expectancy", num], ["Mean realized R multiple", "averageR", num],
        [`Max drawdown (${currency})`, "maxDrawdown", num], ["Per-bar Sharpe (unannualized)", "sharpePerBar", num],
      ] as const).map(([label, key, format]) => <tr key={key} className="border-t border-slate-800">
        <th scope="row" className="p-2 font-medium">{label}</th>
        <td className="p-2">{format(metrics.development[key])}</td><td className="p-2">{format(metrics.outOfSample[key])}</td>
      </tr>)}</tbody>
    </table>
    {metrics.walkForward?.map(({ priorDataThrough, stopPercent, fitted, validation }, index) => <p className={muted} key={priorDataThrough ?? validation.firstBar}>
      Forward window {index + 1} · {validation.firstBar} through {validation.lastBar} · {validation.trades} trades · {num(validation.netPnl)} {currency}{stopPercent !== undefined && ` · ${num(stopPercent)}% stop (${fitted ? "selected on prior data" : "base rule"})`}
    </p>)}
    {(["development", "outOfSample"] as const).map((key) => {
      const partition = metrics[key];
      let peak = partition.equityCurve?.[0] ? partition.equityCurve[0].equity - partition.equityCurve[0].unrealized : 0;
      const drawdown = partition.equityCurve?.map(({ equity, time }) => {
        peak = Math.max(peak, equity);
        return { time, drawdown: peak - equity };
      });
      return partition.equityCurve && <details key={key} className="mt-4">
        <summary>{key === "development" ? "Development" : "Out-of-sample"} equity and simulated trades</summary>
        <div className="h-52 min-w-0" aria-label="Equity curve">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={partition.equityCurve}><YAxis /><Tooltip labelFormatter={(index) => partition.equityCurve[index]?.time ?? ""} formatter={(value: number, label) => [num(value), label]}
              /><Line dataKey="equity" stroke="#34d399" dot={false} isAnimationActive={false} />
              <Line dataKey="unrealized" stroke="#38bdf8" dot={false} isAnimationActive={false} /></LineChart>
          </ResponsiveContainer>
        </div>
        <div className="h-40 min-w-0" aria-label="Drawdown chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={drawdown}><YAxis /><Tooltip labelFormatter={(index) => drawdown?.[index]?.time ?? ""}
              formatter={(value: number) => [num(value), `Drawdown (${currency})`]} />
              <Line dataKey="drawdown" stroke="#fb7185" dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <ul className="max-h-80 space-y-2 overflow-auto text-sm">
          {partition.tradeResults.map((trade) => <li key={trade.entryTime}>{trade.entryTime} at {num(trade.entry)} → {trade.exitTime} at {num(trade.exit)}
            {" · "}{trade.quantity} shares · {trade.entryReason} · {trade.exitReason} · Realized {num(trade.pnl)} {currency}
            {trade.entryEvidence && <details><summary>Entry signal and market conditions</summary>
              <p>{trade.entryEvidence.signalBar.time} · Matched rules {trade.entryEvidence.matchedRuleIds.join(", ")}</p>
              <pre className="overflow-auto text-xs">{JSON.stringify(trade.entryEvidence.signalBar, null, 2)}</pre>
            </details>}</li>)}
        </ul>
      </details>;
    })}
  </div>;
}

export function Research({ page, stock, findings, strategies }: {
  page: "AI Analysis" | "Backtesting"; stock: Stock | null;
  findings: Finding[]; strategies: Dashboard["strategies"];
}) {
  const [ids, setIds] = useState<string[]>([]);
  const [strategyId, setStrategyId] = useState("");
  const [share, setShare] = useState(false);
  const client = useQueryClient();
  const analysis = page === "AI Analysis";
  const run = useMutation({
    mutationFn: (payload: object) => request<Analysis | Awaited<ReturnType<typeof runBacktest>>>(payload),
    onSuccess: () => analysis ? undefined : client.invalidateQueries({ queryKey: ["learning"] }),
  });
  const result = run.data;
  const selectionIds = strategyId
    ? (strategies.find(({ id }) => id === strategyId)?.ruleVersions as { id: string }[] | undefined)?.map(({ id }) => id) ?? []
    : ids;
  const ruleFrames = new Set(findings.flatMap((finding) => {
    if (!selectionIds.includes(finding.id)) return [];
    const parsed = conditionSchema.safeParse(finding.condition);
    return parsed.success && parsed.data.kind === "event" ? [parsed.data.timeframe] : [];
  }));
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stock) return;
    const form = new FormData(event.currentTarget);
    const selection = { stock, ruleIds: strategyId ? [] : ids, strategyId: strategyId || undefined };
    run.mutate(analysis ? { action: "analysis", ...selection, shareData: share } :
      { action: "backtest", ...selection, start: utcDate(form.get("start")), end: utcDate(form.get("end")),
        executionTimeframe: form.get("executionTimeframe") || undefined,
        initialEquity: form.get("initialEquity") ? Number(form.get("initialEquity")) : undefined, tuneStop: form.has("tuneStop"), costs: {
        commission: Number(form.get("commission")), spreadBps: Number(form.get("spreadBps")), slippageBps: Number(form.get("slippageBps")),
      } });
  }
  return <>
    {!analysis && <section className={panel}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">GHØST Strategy v2 · 216 comparisons · 2af91e1d</h2>
        <div className="flex flex-wrap gap-4 text-sm text-cyan-300">
          <a href="/api/ghost-report?review=2af91e1d" target="_blank" rel="noopener noreferrer">Full comparison ↗</a>
          <a href="/api/ghost-report?review=2af91e1d&format=csv" download="ghost-v2-ranked.csv">Rankings CSV</a>
          <a href="/api/ghost-report?review=2af91e1d&format=trades" download="ghost-v2-trades.csv">Trades CSV</a>
          <a href="/api/ghost-report?review=2af91e1d&format=json" download="ghost-v2.json">Results JSON</a>
        </div>
      </div>
      <iframe title="GHØST Strategy v2 comparisons" src="/api/ghost-report?review=2af91e1d" className="h-[680px] w-full rounded-xl border-0" />
    </section>}
    {!analysis && <section className={panel}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">Saved offline backtest · SPY · 79f2ab33</h2>
        <div className="flex gap-4 text-sm text-cyan-300">
          <a href="/api/ghost-report" target="_blank" rel="noopener noreferrer">Full report ↗</a>
          <a href="/api/ghost-report?format=json" download="ghost-79f2ab33.json">Download JSON</a>
        </div>
      </div>
      <iframe title="GHØST Strategy v1 historical results" src="/api/ghost-report" className="h-[540px] w-full rounded-xl border-0" />
    </section>}
    {!analysis && <TradingReadiness />}
    <form onSubmit={submit} className={`${panel} grid gap-4`}>
      <h2 className="font-semibold">{stock ? `${stock.symbol} · ${stock.exchange}` : "Select an IBKR stock"}</h2>
      {strategies.length > 0 && <Field label="Strategy"><select className={control} value={strategyId}
        onChange={(event) => { setStrategyId(event.target.value); run.reset(); }}>
        <option value="">Select individual rules</option>
        {strategies.map((strategy) => <option key={strategy.id} value={strategy.id}>{strategy.name}</option>)}
      </select></Field>}
      {!strategyId && <RuleSelection findings={findings} selected={ids} onChange={(next) => { setIds(next); run.reset(); }} />}
      {analysis ? <label className="flex items-start gap-2 text-sm">
        <input className="mt-1" type="checkbox" checked={share} onChange={(event) => { setShare(event.target.checked); run.reset(); }} />
        My market-data license permits sharing this snapshot with xAI. Without this permission, evaluate the rules locally.
      </label> : <>
        <p className={muted}>Chronological 70/30 split. Each segment starts flat and closes at its last bar. Enter starting equity to apply the saved risk limits. Leave it blank for a one-share comparison. Retesting or tuning against the same holdout makes it part of development. Gaps can conceal intrabar fills and materially affect results.</p>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="From (UTC, inclusive)"><input className={control} name="start" type="date" /></Field>
          <Field label="To (UTC, exclusive)"><input className={control} name="end" type="date" /></Field>
        </div>
        <Field label="Simulation execution timeframe"><select key={Array.from(ruleFrames).sort().join(",")} name="executionTimeframe" className={control}>
          <option value="">Shortest strategy timeframe</option>
          {timeframes.filter((frame) => ruleFrames.has(frame)).map((frame) => <option key={frame}>{frame}</option>)}
        </select></Field>
        <label className="text-sm"><input type="checkbox" name="tuneStop" /> Test stop sensitivity in forward windows</label>
        <p className={muted}>When selected, each forward window tests stops at 75%, 100%, and 125% of the approved stop using earlier data.
          It selects the highest historical expectancy among candidates with at least 10 trades.</p>
        <Field label="Starting equity (USD, optional)"><input className={control} name="initialEquity" type="number" min="1" max="100000000" /></Field>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Commission per order side (USD)"><input className={control} required type="number" name="commission" min="0.0001" max="100" step="any" /></Field>
          <Field label="Full spread (basis points)"><input className={control} required type="number" name="spreadBps" min="0.0001" max="500" step="any" /></Field>
          <Field label="Slippage per side (basis points)"><input className={control} required type="number" name="slippageBps" min="0.0001" max="500" step="any" /></Field>
        </div>
      </>}
      <div><button className={button} disabled={!stock || (!strategyId && !ids.length) || run.isPending}>
        {run.isPending ? "Loading IBKR data…" : analysis ? "Analyze selected rules" : "Run backtest"}
      </button></div>
      {run.isError && <p role="alert" className="text-sm text-amber-300">{run.error.message}</p>}
    </form>
    {result && "action" in result && <section className={panel} aria-live="polite">
      <h2 className="mb-2 text-lg font-semibold text-emerald-300">{result.action}</h2>
      <p className="text-sm">{result.explanation}</p>
      <p className={`mt-2 ${muted}`}>{result.riskAssessment}</p>
      {(["matchedConditions", "missingConditions", "invalidationConditions", "sourceReferences"] as const).map((field) => {
        const labels = { matchedConditions: "Matched conditions", missingConditions: "Missing conditions",
          invalidationConditions: "Invalidation conditions", sourceReferences: "Source references" };
        return <div key={field} className="mt-4"><h3 className="text-sm font-semibold">{labels[field]}</h3>
          <ul className="space-y-1 text-sm">{result[field].map((item, index) => {
            if (typeof item === "string") return <li key={index}>{item}</li>;
            const ref = "title" in item ? item : result.sourceReferences.find(({ id }) => id === item.id);
            return <li key={item.id}>{ref && <>
              {field !== "sourceReferences" && <span>{ref.reviewedText ?? ref.statement} · </span>}
              <Citation {...ref} />
            </>}</li>;
          })}</ul>{!result[field].length && <p className={muted}>None recorded</p>}
        </div>;
      })}
      {"context" in result && result.context && <details className="mt-4">
        <summary className="cursor-pointer text-sm">Market snapshot and freshness</summary>
        <pre className="mt-3 max-h-96 overflow-auto text-xs">{JSON.stringify(result.context, null, 2)}</pre>
      </details>}
    </section>}
    {result && "results" in result && <section className={panel} aria-live="polite">
      <h2 className="mb-3 font-semibold">{result.symbol} historical simulation</h2>
      <Results metrics={result.results as Metrics} currency="USD" />
    </section>}
  </>;
}

function utcDate(value: FormDataEntryValue | null) {
  return typeof value === "string" && value ? new Date(value).toISOString() : undefined;
}

type SyncResult = Awaited<ReturnType<typeof import("@/lib/research/history").syncHistory>>;
export function HistorySync({ stock }: { stock: Stock | null }) {
  const client = useQueryClient();
  const coverageKey = ["history-coverage", stock?.conId];
  const coverage = useQuery({
    queryKey: coverageKey, enabled: Boolean(stock),
    queryFn: () => request<{ timeframe: string; bars: number; first: string; last: string }[]>(undefined, `?coverage=${stock?.conId}`),
  });
  const sync = useMutation({ mutationFn: (body: object) => request<SyncResult>(body),
    onSuccess: () => client.invalidateQueries({ queryKey: coverageKey }) });
  return <form className={`${panel} grid gap-3`} onSubmit={(event) => {
    event.preventDefault();
    if (!stock) return;
    const form = new FormData(event.currentTarget);
    sync.mutate({ action: "syncHistory", stock, timeframe: form.get("timeframe"), end: utcDate(form.get("end")) });
  }}>
    <h2 className="font-semibold">Historical data{stock ? ` · ${stock.symbol}` : ""}</h2>
    {stock && (coverage.isError ? <p role="alert">{coverage.error.message}</p> :
      coverage.data?.length ? <ul className={muted}>{coverage.data.map(({ timeframe, bars, first, last }) =>
        <li key={timeframe}>{timeframe} · {bars.toLocaleString()} stored candles · {first.slice(0, 10)} through {last.slice(0, 10)} UTC</li>)}</ul> :
        <p className={muted}>{coverage.isPending ? "Reading stored history…" : "No stored candles for this instrument."}</p>)}
    <Field label="Timeframe"><select name="timeframe" className={control}>{timeframes.map((timeframe) =>
      <option key={timeframe}>{timeframe}</option>)}</select></Field>
    <Field label="Backfill before UTC date (optional)"><input name="end" type="date" className={control} /></Field>
    <div><button className={button} disabled={!stock || sync.isPending}>Synchronize IBKR candles</button></div>
    {sync.isError && <p role="alert">{sync.error.message}</p>}
    {sync.data && <p role="status">{sync.data.inserted} new · {sync.data.duplicates} already stored · {sync.data.suspectedMissing} suspected missing candles · {sync.data.missingVolume} without volume
      {sync.data.first && ` · ${sync.data.first} through ${sync.data.last}`}
      {sync.data.sessionsChecked === null ? " · IBKR schedule unavailable" : ` · ${sync.data.sessionsChecked} completed IBKR sessions checked`}</p>}
  </form>;
}

type Decision = { id: string; symbol: string; createdAt: string; details: { accepted: boolean; direction: string;
  hypotheticalQuantity: number; entry: number | null; stop: number | null; takeProfit: number | null; reasons: string[]; invalidation: string[]; timeframes?: string[]; targetR?: number; entryConditions?: { text: string; matched: boolean | null }[] } };
type ResearchState = { risk: { killed: boolean; riskPerTrade: number; dailyLoss: number; drawdown: number; maxOpen: number };
  decisions: Decision[] };

function Decisions({ decisions }: { decisions: Decision[] }) {
  return <ul className="space-y-3">{decisions.map(({ id, symbol, createdAt, details }) => <li key={id} className="rounded border border-slate-800 p-3">
    <strong>{symbol} · {details.accepted ? "Setup matched" : "Rejected"} · {new Date(createdAt).toLocaleString()}</strong>
    {!!details.timeframes?.length && <p className={muted}>Timeframes · {details.timeframes.join(", ")}</p>}
    <p>{details.reasons.join(" · ")}</p>
    {details.entry !== null && <p>{details.direction} · Entry {details.entry.toFixed(2)} · Stop {details.stop?.toFixed(2)}
      {" · "}Illustrative target ({details.targetR ?? 2}R) {details.takeProfit?.toFixed(2)} · {details.hypotheticalQuantity} shares at hypothetical $10,000 equity</p>}
    {!!details.entryConditions?.length && <ul className={muted}>{details.entryConditions.map(({ text, matched }, index) =>
      <li key={index}>{matched === null ? "Unavailable" : matched ? "Matched" : "Unmet"} · {text}</li>)}</ul>}
    <p className={muted}>Invalidation · {details.invalidation.join(" · ")}</p>
  </li>)}</ul>;
}

export function Scanner({ strategies, watchlist }: { strategies: Dashboard["strategies"]; watchlist: Stock[] }) {
  const client = useQueryClient();
  const scan = useMutation({ mutationFn: (id: string) => request<Decision[]>({ action: "scanWatchlist", id, stocks: watchlist }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["research"] }) });
  const active = strategies.filter(({ activatedAt }) => activatedAt);
  return <>
    <form className={`${panel} grid gap-3`} onSubmit={(event) => {
      event.preventDefault();
      scan.mutate(String(new FormData(event.currentTarget).get("id")));
    }}>
      <h2 className="font-semibold">Watchlist scanner · Observation only</h2>
      <p className={muted}>{watchlist.map(({ symbol }) => symbol).join(", ") || "Add instruments in Watchlist."}</p>
      <Field label="Approved strategy"><select required name="id" className={control}><option value="">Select a strategy</option>
        {active.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}</select></Field>
      <div><button className={button} disabled={scan.isPending || !active.length || !watchlist.length}>Scan watchlist</button></div>
      {scan.isError && <p role="alert">{scan.error.message}</p>}
      {scan.data && <Decisions decisions={scan.data} />}
    </form>
  </>;
}

export function RiskManagement() {
  const client = useQueryClient();
  const config = useQuery({ queryKey: ["research", "risk"], queryFn: () => request<Pick<ResearchState, "risk">>(undefined, "?risk") });
  const risk = useMutation({ mutationFn: (settings: ResearchState["risk"]) => request({ action: "saveRisk", settings }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["research"] }) });
  return <>
    {config.isPending && <p role="status" className={muted}>Loading risk limits…</p>}
    {config.isError && <p role="alert">{config.error.message}</p>}
    {config.data && <form key={JSON.stringify(config.data.risk)} className={`${panel} grid gap-3`} onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      risk.mutate({ killed: baseline.closed || form.has("killed"), riskPerTrade: Number(form.get("riskPerTrade")) / 100,
        dailyLoss: Number(form.get("dailyLoss")) / 100, drawdown: Number(form.get("drawdown")) / 100, maxOpen: Number(form.get("maxOpen")) });
    }}>
      <h2 className="font-semibold">Risk limits</h2>
      <label><input name="killed" type="checkbox" disabled={baseline.closed} defaultChecked={config.data.risk.killed} /> Emergency kill switch</label>
      {([["riskPerTrade", "Risk per trade (%)", 5], ["dailyLoss", "Daily loss (%)", 20], ["drawdown", "Drawdown (%)", 50]] as const)
        .map(([key, label, max]) => <Field label={label} key={key}><input className={control} type="number" name={key}
          defaultValue={config.data.risk[key] * 100} min="0.01" max={max} step="any" required /></Field>)}
      <Field label="Maximum open positions"><input className={control} name="maxOpen" type="number" min="1" max="50"
        defaultValue={config.data.risk.maxOpen} required /></Field>
      <div><button className={button} disabled={risk.isPending}>Save risk limits</button></div>
      {risk.isError && <p role="alert">{risk.error.message}</p>}
      {risk.isSuccess && <p role="status">Risk limits saved.</p>}
    </form>}
  </>;
}

export function SavedRun({ run }: { run: Dashboard["runs"][number] }) {
  const [open, setOpen] = useState(false);
  const details = useQuery({ queryKey: ["backtestRun", run.id], enabled: open,
    queryFn: () => request<Awaited<ReturnType<typeof runBacktest>>>(undefined, `?backtestRun=${run.id}`) });
  return <details className="mb-2 rounded-lg border border-slate-800 p-3" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer text-sm">{run.symbol} · {new Date(run.createdAt).toLocaleString()}</summary>
    {open && details.isPending && <p role="status" className={muted}>Loading simulation…</p>}
    {details.isError && <p role="alert">{details.error.message}</p>}
    {open && details.data && <>
      <Results metrics={details.data.results as Metrics} currency="USD" />
      <details><summary className="cursor-pointer text-sm text-slate-400">Rule revisions and costs</summary>
        <pre className="mt-3 max-h-72 overflow-auto text-xs">{JSON.stringify(details.data.snapshot, null, 2)}</pre>
      </details>
    </>}
  </details>;
}

export function Journal({ runs }: { runs: Dashboard["runs"] }) {
  const config = useQuery({ queryKey: ["research"], queryFn: () => request<ResearchState>(undefined, "?research") });
  const review = useMutation({ mutationFn: (id: string) =>
    request<Awaited<ReturnType<typeof import("@/lib/learning/analysis").reviewBacktest>>>({
      action: "reviewBacktest", id, shareAggregates: true,
    }) });
  return <>
    <section className={panel}>
      <h2 className="font-semibold">Scanner decision history</h2>
      {config.isError && <p role="alert">{config.error.message}</p>}
      {config.data && <Decisions decisions={config.data.decisions} />}
    </section>
    <form className={`${panel} grid gap-3`} onSubmit={(event) => {
      event.preventDefault();
      review.mutate(String(new FormData(event.currentTarget).get("id")));
    }}>
      <h2 className="font-semibold">Review a simulation with Grok</h2>
      <Field label="Saved run"><select name="id" className={control} required><option value="">Select a run</option>
        {runs.map(({ id, symbol, createdAt }) => <option key={id} value={id}>{symbol} · {new Date(createdAt).toLocaleString()}</option>)}
      </select></Field>
      <label><input type="checkbox" required /> Share aggregate simulation metrics with xAI</label>
      <div><button className={button} disabled={review.isPending || !runs.length}>Request research review</button></div>
      {review.isError && <p role="alert">{review.error.message}</p>}
      {review.data && <ul className="list-disc pl-5">{[...review.data.limitations, ...review.data.proposedResearch].map((item, index) =>
        <li key={index}>{item}</li>)}</ul>}
    </form>
  </>;
}
