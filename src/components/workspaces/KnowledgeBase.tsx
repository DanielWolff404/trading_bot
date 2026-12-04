import Link from "next/link";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { knowledgeCategories, knowledgeCategory } from "@/lib/learning/course-summary";
import { useFindingSelection } from "./finding-selection";
import { FindingSelectionStatus } from "./FindingSelectionStatus";
import { panel, control } from "../MarketWorkspace";
import { request, Field, Citation, button, muted, type Dashboard, type Finding } from "./shared";

function CourseSummary({ summary, evidence, title = "Consolidated knowledge" }: {
  summary: Dashboard["knowledge"];
  evidence: ReadonlyMap<string, Finding>;
  title?: string;
}) {
  return <details className="rounded border border-slate-800 p-3">
    <summary className="cursor-pointer font-medium">{title}</summary>
    <div className="mt-3 grid gap-3">
      {knowledgeCategories.map((category) => {
        const concepts = summary.concepts.filter((concept) => concept.category === category);
        return <details key={category}>
          <summary className="cursor-pointer">{category} · {concepts.length}</summary>
          {["source", "interpretation"].map((provenance) => {
            const groups = concepts.filter((concept) => concept.provenance === provenance);
            return groups.length > 0 && <div key={provenance} className="my-2">
              <h4 className={muted}>{provenance === "source" ? "Source findings" : "AI interpretations"}</h4>
              <ul className="mt-2 grid gap-3">
                {groups.map(({ findingIds, statements }) => <li key={findingIds[0]}>
                  {statements.map((statement) => <p key={statement} className="text-sm">{statement}</p>)}
                  {findingIds.map((id) => {
                    const finding = evidence.get(id);
                    return finding && <details key={id}><summary className={muted}>
                      <Citation {...finding.source} seconds={finding.seconds} locator={finding.locator} />
                      {" · " + evidenceStatus(finding)}
                    </summary><blockquote className="my-1 border-l border-slate-600 pl-3 text-sm">{finding.quotation}</blockquote></details>;
                  })}
                </li>)}
              </ul>
            </div>;
          })}
        </details>;
      })}
      {summary.links.some(({ kind }) => kind !== "related") && <details>
        <summary className="cursor-pointer">Duplicates and possible contradictions</summary>
        <ul className="mt-2 grid gap-3">
          {summary.links.filter(({ kind }) => kind !== "related").map(({ kind, findingIds }) => <li key={`${kind}:${findingIds.join(":")}`}>
            <p className="text-sm font-medium">{kind === "duplicate" ? "Duplicate concept" : "Possible contradiction"}</p>
            {findingIds.map((id) => {
              const finding = evidence.get(id);
              return finding && <div key={id} className="py-1"><Evidence finding={finding} /></div>;
            })}
          </li>)}
        </ul>
      </details>}
    </div>
  </details>;
}

const topics = [
  ["Liquidity Sweeps", /sweep|swept/i], ["Break of Structure", /break of structure|\bbos\b/i],
  ["Fair Value Gaps", /fair value gap|\bfvg\b/i], ["Inverse Fair Value Gaps", /inverse fair value gap|\bifvg\b/i],
  ["Equilibrium", /equilibrium|midpoint/i], ["SMT Divergence", /\bsmt\b/i],
  ["Daily Bias", /daily bias/i], ["Time Theory", /time theory/i], ["Order Flow", /order flow/i],
] as const;

export function evidenceStatus(finding: Finding) {
  const support = (finding.verification as { support?: string } | null)?.support;
  if (finding.approval === "rejected" || support === "unsupported") return "Rejected";
  if (!support) return "Pending evidence review";
  if (finding.provenance !== "source" || support === "inference") return "AI interpretation";
  return support === "direct" ? "Verified" : "Pending evidence review";
}

function VerifyCitation({ finding, onReview }: { finding: Finding; onReview?: () => void }) {
  const client = useQueryClient();
  const audit = useMutation({
    mutationFn: () => request({ action: "auditSavedFinding", id: finding.id }),
    onSuccess: () => { onReview?.(); return client.invalidateQueries({ queryKey: ["learning"] }); },
  });
  return <>
    <button type="button" className={`${button} mt-2`} disabled={audit.isPending} onClick={() => audit.mutate()}>
      {audit.isPending ? "Checking evidence…" : "Verify citation with Grok"}
    </button>
    {audit.isError && <p role="alert" className={muted}>{audit.error.message}</p>}
  </>;
}

export function KnowledgeBase({ data }: { data: Pick<Dashboard, "findings" | "knowledge"> }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [topic, setTopic] = useState("");
  const [relation, setRelation] = useState("");
  const [selectedOnly, setSelectedOnly] = useState(false);
  const selection = useFindingSelection();
  const { findings, knowledge } = data;
  const byId = new Map(findings.map((finding) => [finding.id, finding]));
  const statuses = ["Verified", "Pending evidence review", "Rejected", "AI interpretation"];
  const linked = new Set(knowledge.links.filter(({ kind }) => kind === relation).flatMap(({ findingIds }) => findingIds));
  const matching = findings.filter((finding) => {
    const text = `${finding.statement} ${finding.reviewedText ?? ""} ${finding.quotation} ${finding.source.title}`;
    return (!selectedOnly || selection.ids.has(finding.id)) && (!category || knowledgeCategory(finding.category) === category) &&
      (!status || evidenceStatus(finding) === status) && (!relation || linked.has(finding.id)) &&
      (!topic || topics.find(([label]) => label === topic)?.[1].test(text)) &&
      text.toLowerCase().includes(query.trim().toLowerCase());
  });
  const visibleVerified = matching.filter((finding) => evidenceStatus(finding) === "Verified");
  function viewSelected() {
    setQuery("");
    setCategory("");
    setStatus("");
    setTopic("");
    setRelation("");
    setSelectedOnly(true);
  }
  return <>
    <section className={`${panel} grid gap-3`}>
      <h2 className="font-semibold">Evidence review</h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {statuses.map((label) => <div key={label}><dt className={muted}>{label}</dt>
          <dd className="font-mono text-lg">{findings.filter((finding) => evidenceStatus(finding) === label).length}</dd></div>)}
      </dl>
      <p className={muted}>{findings.filter(({ verification }) => verification).length} of {findings.length} findings have a semantic evidence verdict</p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="Search knowledge"><input type="search" className={control} value={query} onChange={(event) => setQuery(event.target.value)} /></Field>
        <Field label="Category"><select className={control} value={category} onChange={(event) => setCategory(event.target.value)}>
          <option value="">All categories</option>{knowledgeCategories.map((label) => <option key={label}>{label}</option>)}
        </select></Field>
        <Field label="Subcategory"><select className={control} value={topic} onChange={(event) => setTopic(event.target.value)}>
          <option value="">All subcategories</option>{topics.map(([label]) => <option key={label}>{label}</option>)}
        </select></Field>
        <Field label="Evidence status"><select className={control} value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">All statuses</option>{statuses.map((label) => <option key={label}>{label}</option>)}
        </select></Field>
        <Field label="Relationships"><select className={control} value={relation} onChange={(event) => setRelation(event.target.value)}>
          <option value="">All findings</option><option value="duplicate">Duplicates</option><option value="contradiction">Possible contradictions</option>
        </select></Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={selectedOnly} onChange={(event) => setSelectedOnly(event.target.checked)} />
        Selected findings only
      </label>
      <div role="group" aria-label="Strategy Builder selection" className="grid gap-2 border-t border-slate-800 pt-3">
        <p className="text-sm font-medium">{selection.ready ? selection.ids.size + " selected" : "Selection"}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={!selection.ready} onClick={viewSelected}>View selected findings</button>
          <button type="button" className={button}
            disabled={!selection.ready || visibleVerified.every(({ id }) => selection.ids.has(id))}
            onClick={() => selection.update(visibleVerified.map(({ id }) => id), true)}>Select all visible verified findings</button>
          <button type="button" className={button} disabled={!selection.ready || !selection.ids.size}
            onClick={selection.clearAll}>Clear selection</button>
          <Link className={button} href="/?page=strategy-builder" onClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
            event.preventDefault();
            window.history.pushState(null, "", event.currentTarget.href);
            window.dispatchEvent(new PopStateEvent("popstate"));
          }}>Open Strategy Builder</Link>
        </div>
        <FindingSelectionStatus {...selection} />
      </div>
    </section>
    <CourseSummary title="Consolidated knowledge" summary={knowledge} evidence={byId} />
    <p role="status" className={muted}>{matching.length} findings</p>
    <div className="grid gap-3 xl:grid-cols-2">
      {matching.map((finding) => <article key={finding.id} className={panel}>
        <Evidence finding={finding} related={byId} />
        {evidenceStatus(finding) === "Pending evidence review" && !finding.verification && <VerifyCitation finding={finding} />}
        {(evidenceStatus(finding) === "Verified" || selection.ids.has(finding.id)) && <label className="mt-3 flex gap-2 text-sm">
          <input type="checkbox" disabled={!selection.ready} checked={selection.ids.has(finding.id)}
            onChange={(event) => selection.update([finding.id], event.target.checked)} />
          Select for Strategy Builder
        </label>}
      </article>)}
    </div>
  </>;
}

export function Evidence({ finding, related }: { finding: Finding; related?: ReadonlyMap<string, Finding> }) {
  const relations = (finding.verification ? finding.relations : null) as { findingId: string; kind: string }[] | null;
  return <>
    <p className="text-xs font-medium uppercase tracking-wide text-emerald-300">{finding.category} · {
      finding.provenance === "source" ? "Source-derived" : "AI interpretation"
    } · {evidenceStatus(finding)} · {finding.approval}</p>
    <p className="my-2 text-sm">{finding.statement}</p>
    <blockquote className="mb-2 border-l border-slate-600 pl-3 text-sm text-slate-300">{finding.quotation}</blockquote>
    <Citation {...finding.source} seconds={finding.seconds} locator={finding.locator} />
    {related && relations?.map(({ findingId, kind }) => {
      const match = related.get(findingId);
      return match && <p key={`${findingId}:${kind}`} className={muted}>
        {kind === "contradiction" ? "Possible contradiction" : kind === "duplicate" ? "Duplicate concept" : "Related lesson"} · <Citation {...match.source} seconds={match.seconds} locator={match.locator} />
      </p>;
    })}
  </>;
}
