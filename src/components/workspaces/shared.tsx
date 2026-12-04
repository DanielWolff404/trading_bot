import type { ReactNode } from "react";
import type { dashboard, learningProgress } from "@/lib/learning/store";
import { videoTime } from "@/lib/learning/timestamps";
import { control } from "../MarketWorkspace";

export type Dashboard = Awaited<ReturnType<typeof dashboard>>;
export type ProgressData = Awaited<ReturnType<typeof learningProgress>> & {
  imports: Awaited<ReturnType<typeof import("@/lib/learning/playlist-jobs").youtubeImports>>;
};
export type Finding = Dashboard["findings"][number];
export const button = `${control} font-medium hover:border-emerald-500 disabled:opacity-40`;
export const muted = "text-sm text-slate-400";
export async function request<T>(body?: FormData | object, query = ""): Promise<T> {
  const response = await fetch("/api/learning" + query, body instanceof FormData ? { method: "POST", body } :
    body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {});
  const data = await response.json();
  if (!response.ok) throw new Error(data.message ?? "The learning request failed.");
  return data;
}

function citationUrl(url: string | null, seconds: number | null) {
  if (!url) return null;
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return null;
  }
  if (target.protocol !== "https:") return null;
  if (seconds !== null && ["www.youtube.com", "youtube.com", "m.youtube.com", "youtu.be"].includes(target.hostname)) {
    target.searchParams.set("t", `${seconds}s`);
  }
  return target.href;
}

export function Citation({ title, url, seconds = null, locator }: {
  title: string; url: string | null; seconds?: number | null; locator?: string;
}) {
  const href = citationUrl(url, null);
  const timed = seconds === null ? null : citationUrl(url, seconds);
  const label = seconds === null ? locator : videoTime(seconds);
  return <span className={muted}>
    {href ? <a href={href} target="_blank" rel="noreferrer" className="text-emerald-300 underline">{title}</a> : title}
    {label && <> · {timed && timed !== href ?
      <a href={timed} target="_blank" rel="noreferrer" className="text-emerald-300 underline">{label}</a> : label}</>}
  </span>;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-1 text-sm">{label}{children}</label>;
}
export function RuleSelection({ findings, selected, onChange }: { findings: Finding[]; selected: string[]; onChange: (ids: string[]) => void }) {
  const rules = findings.filter((rule) => rule.approval === "approved" && rule.provenance === "source" && rule.condition);
  return <fieldset className="grid gap-2">
    <legend className="mb-2 text-sm font-medium">Approved executable rules</legend>
    <p className={muted}>Select rules for one direction, including entries, exits, invalidation and one price stop. All entries must match. Any exit or invalidation blocks entry.</p>
    {!rules.length && <p className={muted}>Approve executable conditions in Strategy Builder.</p>}
    {rules.map((rule) => <label key={rule.id} className="flex gap-2 text-sm">
      <input type="checkbox" checked={selected.includes(rule.id)} disabled={selected.length >= 10 && !selected.includes(rule.id)}
        onChange={(event) => onChange(event.target.checked ? [...selected, rule.id] : selected.filter((id) => id !== rule.id))} />
      {rule.category} · {rule.reviewedText ?? rule.statement}
    </label>)}
  </fieldset>;
}

