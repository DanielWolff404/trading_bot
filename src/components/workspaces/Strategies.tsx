import baseline from "@/research-baseline.json";
import { TjrReview } from "./TjrReview";
import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { timeframes } from "@/lib/ibkr/market-types";
import { conditionSchema, events, type Condition } from "@/lib/learning/types";
import { panel, control } from "../MarketWorkspace";
import { useFindingSelection } from "./finding-selection";
import { FindingSelectionStatus } from "./FindingSelectionStatus";
import { Evidence, evidenceStatus } from "./KnowledgeBase";
import { SavedRun } from "./Research";
import { request, Field, Citation, RuleSelection, button, muted, type Dashboard, type Finding } from "./shared";

const eventLabels: Record<typeof events[number], string> = {
  bullishBOS: "Close above prior range high (BOS)", bearishBOS: "Close below prior range low (BOS)",
  bullishFVG: "Bullish three-bar FVG forms", bearishFVG: "Bearish three-bar FVG forms",
  bullishIFVG: "Close above bearish FVG (IFVG)", bearishIFVG: "Close below bullish FVG (IFVG)",
  sweptHigh: "Sweep above prior range high", sweptLow: "Sweep below prior range low",
  aboveEquilibrium: "Close above prior range midpoint", belowEquilibrium: "Close below prior range midpoint",
  bullishSMT: "Only one instrument breaks its prior low (SMT)", bearishSMT: "Only one instrument breaks its prior high (SMT)",
  bullishBias: "Close above previous candle high", bearishBias: "Close below previous candle low",
};
export function StrategyBuilder({ findings, strategies }: Pick<Dashboard, "findings" | "strategies">) {
  const selection = useFindingSelection();
  const [previousId] = useState(() => new URLSearchParams(location.search).get("revisionOf"));
  const previous = strategies.find(({ id }) => id === previousId);
  const revisionIds = new Set((previous?.ruleVersions as { id: string }[] | undefined)?.map(({ id }) => id));
  const candidates = findings.filter((finding) => evidenceStatus(finding) === "Verified" &&
    (selection.ids.has(finding.id) || revisionIds.has(finding.id)));
  const candidateIds = new Set(candidates.map(({ id }) => id));
  const unavailable = [...selection.ids].filter((id) => !candidateIds.has(id));
  const byId = new Map(findings.map((finding) => [finding.id, finding]));
  return <>
    <TjrReview findings={findings} />
    <section className={`${panel} grid gap-2`} aria-label="Selected findings">
      <h2 className="font-semibold">Selected findings{selection.ready && ` (${selection.ids.size})`}</h2>
      <div><button type="button" className={button} disabled={!selection.ready || !selection.ids.size}
        onClick={selection.clearAll}>Clear selection</button></div>
      <FindingSelectionStatus {...selection} />
      {selection.ready && unavailable.length > 0 && <ul className="grid gap-2">
        {unavailable.map((id) => <li key={id} className="flex flex-wrap items-center gap-2">
          <span className={muted}>Unavailable for strategy building · {byId.get(id)?.statement ?? id}</span>
          <button type="button" className={button} onClick={() => selection.update([id], false)}>Remove finding</button>
        </li>)}
      </ul>}
    </section>
    <SaveStrategy key={previous?.id ?? "new"} findings={candidates} previous={previous} />
    <p className={muted}>Map directly supported evidence to measurable conditions. A draft needs one direction, entry, exit, invalidation and one price stop. You can also specify a take-profit target as a multiple of the initial stop distance.</p>
    {selection.ready && !candidates.length && <p className={panel}>Select verified findings in Knowledge Base to start building a strategy.</p>}
    <div className="grid gap-3 xl:grid-cols-2">{candidates.map((finding) =>
      <RuleEditor key={`${finding.id}:${finding.revision}`} finding={finding}
        onRemove={selection.ids.has(finding.id) ? () => selection.update([finding.id], false) : undefined} />)}</div>
  </>;
}

function RuleEditor({ finding, onRemove }: { finding: Finding; onRemove?: () => void }) {
  const verification = finding.verification as { draft?: unknown; support?: string } | null;
  const parsed = conditionSchema.safeParse(finding.condition ?? (finding.approval === "draft" && !finding.reviewedText ? verification?.draft : null));
  const prior: Condition | null = parsed.success ? parsed.data : null;
  const eligible = finding.provenance === "source" && ["entry", "exit", "invalidation", "risk"].includes(finding.category);
  const [executable, setExecutable] = useState(Boolean(prior));
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: (rule: object) => request({ action: "review", rule }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["learning"] }),
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const condition = !executable ? null : finding.category === "risk" ?
      { kind: "stop", percent: Number(form.get("percent")) } :
      { kind: "event", timeframe: form.get("timeframe"), event: form.get("event"), lookback: Number(form.get("lookback")),
        ...(finding.category === "entry" ? { direction: form.get("direction") } : {}) };
    save.mutate({ id: finding.id, revision: finding.revision, reviewedText: form.get("reviewedText"),
      approval: form.get("approval"), condition });
  }
  return <article className={panel}>
    <Evidence finding={finding} />
    {onRemove && <button type="button" className={`${button} mt-2`} onClick={onRemove}>Remove finding</button>}
    {finding.provenance !== "source" && <p className={muted}>Interpretation · research reference</p>}
    {eligible && <p className={muted}>{prior
      ? "Review the measurable condition before approval. Profitability requires backtesting."
      : "Needs a measurable definition before backtesting."}</p>}
    <form className="mt-4 grid gap-3 border-t border-slate-800 pt-4" onSubmit={submit}>
      <Field label="Reviewed wording"><textarea required rows={2} maxLength={1000} name="reviewedText" className={control}
        defaultValue={finding.reviewedText ?? finding.statement} /></Field>
      {eligible && <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={executable} onChange={(event) => setExecutable(event.target.checked)} />
        Map to a deterministic condition
      </label>}
      {eligible && executable && (finding.category === "risk" ?
        <Field label="Price stop (% from fill)"><input required type="number" step="any" min={0.0001} max={25} name="percent"
          className={control} defaultValue={prior?.kind === "stop" ? prior.percent : undefined} /></Field> :
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Timeframe"><select required className={control} name="timeframe" defaultValue={prior?.kind === "event" ? prior.timeframe : ""}>
            <option value="">Select timeframe</option>{timeframes.map((timeframe) => <option key={timeframe}>{timeframe}</option>)}
          </select></Field>
          <Field label="Condition"><select required className={control} name="event" defaultValue={prior?.kind === "event" ? prior.event : ""}>
            <option value="">Select condition</option>{events.map((event) => <option key={event} value={event}>{eventLabels[event]}</option>)}
          </select></Field>
          <Field label="Prior bars in lookback"><input required type="number" min={3} max={100} name="lookback"
            className={control} defaultValue={prior?.kind === "event" ? prior.lookback : undefined} /></Field>
          {finding.category === "entry" && <Field label="Entry direction"><select required className={control} name="direction"
            defaultValue={prior?.kind === "event" ? prior.direction ?? "" : ""}>
            <option value="">Select direction</option><option>BUY</option><option>SELL</option>
          </select></Field>}
        </div>)}
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Review decision"><select name="approval" className={control} defaultValue={finding.approval}>
          <option value="draft">Draft</option><option value="approved" disabled={!finding.verification || (finding.verification as { support?: string }).support === "unsupported"}>Approved</option><option value="rejected">Rejected</option>
        </select></Field>
        <button className={button} disabled={save.isPending}>Save review</button>
      </div>
      {save.isError && <p role="alert" className="text-sm text-amber-300">{save.error.message}</p>}
    </form>
  </article>;
}

function SaveStrategy({ findings, previous }: { findings: Finding[]; previous?: Dashboard["strategies"][number] }) {
  const [selected, setSelected] = useState<string[]>(() => previous
    ? (previous.ruleVersions as { id: string }[]).map(({ id }) => id) : []);
  const eligible = selected.filter((id) => findings.some((rule) =>
    rule.id === id && rule.approval === "approved" && rule.condition));
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: ({ name, targetR }: { name: string; targetR?: number }) =>
      request({ action: "saveStrategy", name, ruleIds: eligible, previousVersionId: previous?.id, targetR }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["learning"] }),
  });
  return <form className={`${panel} grid gap-3`} onSubmit={(event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const target = form.get("targetR");
    save.mutate({ name: String(form.get("name")), targetR: target ? Number(target) : undefined });
  }}>
    <h2 className="font-semibold">Save a strategy draft</h2>
    <Field label="Strategy name"><input className={control} name="name" required maxLength={100} defaultValue={previous?.name} /></Field>
    <Field label="Take-profit target (R multiple, optional)"><input className={control} name="targetR" type="number" step="any"
      min="0.01" max="20" defaultValue={(previous?.ruleSnapshot as { strategy?: { targetR?: number } } | null)?.strategy?.targetR} /></Field>
    <RuleSelection findings={findings} selected={eligible} onChange={(ids) => { setSelected(ids); save.reset(); }} />
    <div><button className={button} disabled={eligible.length < 4 || save.isPending}>Save draft</button></div>
    {save.isError && <p role="alert" className="text-sm text-amber-300">{save.error.message}</p>}
    {save.isSuccess && <p role="status" className="text-sm text-emerald-300">Draft saved in Strategy Library for manual approval.</p>}
  </form>;
}

export function StrategyLibrary({ strategies, findings, runs }: Pick<Dashboard, "strategies" | "findings" | "runs">) {
  const client = useQueryClient();
  const [comparison, setComparison] = useState<string[]>([]);
  const lifecycle = useMutation({ mutationFn: (command: object) => request(command),
    onSuccess: () => client.invalidateQueries({ queryKey: ["learning"] }) });
  const related = new Map(findings.map((finding) => [finding.id, finding]));
  const labels = ["Draft", "Approved", "Archived"];
  const status = (strategy: Dashboard["strategies"][number]) =>
    strategy.archivedAt ? "Archived" : strategy.activatedAt ? "Approved" : "Draft";
  return <section className={`${panel} grid gap-4`}>
    <h2 className="font-semibold">Saved strategies</h2>
    {!strategies.length && <p className={muted}>Save a draft in Strategy Builder.</p>}
    {lifecycle.isError && <p role="alert">{lifecycle.error.message}</p>}
    {labels.map((label) => <section key={label} className="grid gap-2">
      <h3 className="text-sm font-semibold">{label}</h3>
      {strategies.filter((strategy) => status(strategy) === label).map((strategy) => {
        const versions = strategy.ruleVersions as { id: string; revision: number }[];
        const current = versions.every((version) => {
          const finding = related.get(version.id);
          return finding && finding.approval === "approved" && evidenceStatus(finding) === "Verified" && finding.revision === version.revision;
        });
        const previous = strategies.find(({ id }) => id === strategy.previousVersionId);
        const associated = runs.filter(({ strategyId }) => strategyId === strategy.id);
        const snapshot = strategy.ruleSnapshot as { strategy?: { targetR?: number }; rules?: { id: string; condition: unknown }[];
          references?: (Parameters<typeof Citation>[0] & { id: string; statement: string; reviewedText: string | null })[] } | null;
        return <details key={strategy.id} className="rounded border border-slate-800 p-3">
          <summary id={`strategy-${strategy.id}`} className="cursor-pointer text-sm">{strategy.name} · {new Date(strategy.createdAt).toLocaleString()}</summary>
          <div className="mt-3 grid gap-3">
            {previous && <a className="text-sm text-emerald-300 underline" href={`#strategy-${previous.id}`}>Previous version · {previous.name}</a>}
            {snapshot?.strategy?.targetR !== undefined && <p className={muted}>Take-profit target · {snapshot.strategy.targetR}R</p>}
            <ul className="space-y-2 text-sm">
              {versions.map(({ id, revision }) => {
                const finding = related.get(id);
                const reference = snapshot?.references?.find((item) => item.id === id);
                const condition = conditionSchema.safeParse(snapshot?.rules?.find((rule) => rule.id === id)?.condition ??
                  (finding?.revision === revision ? finding.condition : null));
                return <li key={id}>
                  <span className={muted}>Rule revision {revision} · </span>
                  {reference ? <>{reference.reviewedText ?? reference.statement} · <Citation {...reference} /></> :
                    finding?.revision === revision ? <>{finding.reviewedText ?? finding.statement} · <Citation {...finding.source} seconds={finding.seconds} locator={finding.locator} /></> : "Pinned rule details unavailable"}
                  {condition.success && <p className={muted}>{condition.data.kind === "stop"
                    ? `Price stop · ${condition.data.percent}% from fill`
                    : `${eventLabels[condition.data.event]} · ${condition.data.timeframe} · ${condition.data.lookback} prior bars${condition.data.direction ? ` · ${condition.data.direction}` : ""}`}</p>}
                </li>;
              })}
            </ul>
            {!current && <p className={muted}>The saved rule revisions require an updated draft before they can be used.</p>}
            {!strategy.archivedAt && <div className="flex flex-wrap gap-2">
              {!strategy.draftSourceId && <button className={button} disabled={(baseline.closed && !strategy.activatedAt) || lifecycle.isPending || (!current && !strategy.activatedAt)}
                onClick={() => lifecycle.mutate({ action: "activateStrategy", id: strategy.id, active: !strategy.activatedAt })}>
                {strategy.activatedAt ? "Return to draft" : "Approve for observation"}
              </button>}
              <button className={button} disabled={lifecycle.isPending}
                onClick={() => lifecycle.mutate({ action: "archiveStrategy", id: strategy.id })}>Archive</button>
            </div>}
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <a className="text-emerald-300 underline"
                href={`/?page=strategy-builder&revisionOf=${strategy.id}`}>Create revision</a>
              <label className="flex gap-2"><input type="checkbox" checked={comparison.includes(strategy.id)}
                onChange={(event) => setComparison(event.target.checked ? [...comparison, strategy.id] : comparison.filter((id) => id !== strategy.id))} /> Compare strategy</label>
            </div>
            <p className={muted}>{associated.length} recent saved simulations</p>
            {associated.map((run) => <SavedRun key={run.id} run={run} />)}
          </div>
        </details>;
      })}
    </section>)}
    {comparison.length > 1 && <div className="overflow-auto">
      <table className="w-full text-left text-sm">
        <caption className="pb-2 text-left font-semibold">Strategy comparison · latest out-of-sample simulation</caption>
        <thead><tr>{["Strategy", "Status", "Rules", "Trades", "Net P&L (USD)", "Win rate"].map((label) =>
          <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
        <tbody>{strategies.filter(({ id }) => comparison.includes(id)).map((strategy) => {
          const validation = runs.find(({ strategyId }) => strategyId === strategy.id)?.validation;
          return <tr key={strategy.id} className="border-t border-slate-800">
            <th scope="row" className="p-2">{strategy.name}</th><td className="p-2">{status(strategy)}</td>
            <td className="p-2">{Array.isArray(strategy.ruleVersions) ? strategy.ruleVersions.length : "—"}</td>
            <td className="p-2">{validation?.trades ?? "—"}</td><td className="p-2">{validation?.netPnl?.toFixed(2) ?? "—"}</td>
            <td className="p-2">{validation?.winRate == null ? "—" : `${(validation.winRate * 100).toFixed(1)}%`}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
  </section>;
}

