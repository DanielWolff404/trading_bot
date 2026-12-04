"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { GrokStatus } from "@/hooks/useGrokStatus";
import type { GrokUsage } from "@/lib/grok/usage";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 6 });

export function GrokUsageDetails({ usage }: { usage: GrokUsage }) {
  return <dl className="grid gap-3 text-sm sm:grid-cols-3">
    <div><dt className="text-slate-400">Grok requests today (UTC)</dt>
      <dd>{usage.requests} used · {usage.remainingRequests === null ? "Unlimited" : `${usage.remainingRequests} remaining · ${usage.limits.perDay} limit`}</dd></div>
    <div><dt className="text-slate-400">Requests in the last minute</dt>
      <dd>{usage.recentRequests} used · {usage.limits.perMinute === null ? "Unlimited" : `${usage.limits.perMinute} limit`}</dd></div>
    <div><dt className="text-slate-400">Input / output tokens</dt>
      <dd>{usage.inputTokens.toLocaleString()} / {usage.outputTokens.toLocaleString()}</dd></div>
    <div><dt className="text-slate-400">Estimated cost / daily budget</dt>
      <dd>{usd.format(usage.estimatedUsd)} / {usd.format(usage.limits.budgetUsd)}</dd>
      <dd>{usd.format(Math.max(0, usage.limits.budgetUsd - usage.estimatedUsd - usage.reservedUsd))} available today</dd>
      {usage.reservedUsd > 0 && <dd>{usd.format(usage.reservedUsd)} reserved pending usage confirmation</dd>}</div>
  </dl>;
}

export function GrokSettings({ settings, usage }: { settings: NonNullable<GrokStatus["settings"]>; usage: GrokUsage }) {
  const [minuteUnlimited, setMinuteUnlimited] = useState(usage.limits.perMinute === null);
  const [perMinute, setPerMinute] = useState(String(usage.limits.perMinute ?? 3));
  const [unlimited, setUnlimited] = useState(settings.perDay === null);
  const [perDay, setPerDay] = useState(String(settings.perDay ?? ""));
  const [budgetUsd, setBudgetUsd] = useState(String(usage.limits.budgetUsd));
  const [batchSize, setBatchSize] = useState(settings.batchSize);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "saveGrokSettings", settings: { perMinute: minuteUnlimited ? null : Number(perMinute), perDay: unlimited ? null : Number(perDay), batchSize, budgetUsd: Number(budgetUsd) } }),
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.message ?? "Could not save Grok settings.");
      }
    },
    onSuccess: () => Promise.all([
      queryClient.invalidateQueries({ queryKey: ["grok-status"] }),
      queryClient.invalidateQueries({ queryKey: ["learning"] }),
    ]),
  });
  const control = "rounded-lg border border-white/10 bg-slate-900 px-3 py-2";
  return <div className="grid gap-4">
    <GrokUsageDetails usage={usage} />
    <p className="text-sm text-slate-400">The daily quota is shared by learning and AI analysis and resets at midnight UTC.</p>
    <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
      event.preventDefault();
      save.mutate();
    }}>
      <label className="grid gap-1 text-sm">Internal minute limit
        <select className={control} value={minuteUnlimited ? "unlimited" : "custom"} disabled={save.isPending}
          onChange={(event) => { setMinuteUnlimited(event.target.value === "unlimited"); save.reset(); }}>
          <option value="custom">Custom</option><option value="unlimited">Unlimited</option>
        </select>
      </label>
      {!minuteUnlimited && <label className="grid gap-1 text-sm">Requests per minute
        <input className={control} type="number" min={1} step={1} required value={perMinute}
          onChange={(event) => { setPerMinute(event.target.value); save.reset(); }} disabled={save.isPending} />
      </label>}
      <label className="grid gap-1 text-sm">Daily request limit
        <select className={control} value={unlimited ? "unlimited" : "custom"} disabled={save.isPending}
          onChange={(event) => { setUnlimited(event.target.value === "unlimited"); save.reset(); }}>
          <option value="unlimited">Unlimited</option><option value="custom">Custom</option>
        </select>
      </label>
      {!unlimited && <label className="grid gap-1 text-sm">Requests per day
        <input className={control} type="number" min={0} step={1} required value={perDay}
          onChange={(event) => { setPerDay(event.target.value); save.reset(); }} disabled={save.isPending} />
      </label>}
      <label className="grid gap-1 text-sm">Daily spending limit (USD)
        <input className={control} type="number" min={0} max={1000} step="any" required value={budgetUsd}
          onChange={(event) => { setBudgetUsd(event.target.value); save.reset(); }} disabled={save.isPending} />
      </label>
      <label className="grid gap-1 text-sm">Sections per request
        <select className={control} value={batchSize} disabled={save.isPending}
          onChange={(event) => {
            const value = event.target.value;
            setBatchSize(value === "5" ? 5 : value === "3" ? 3 : 1);
            save.reset();
          }}>
          <option value="1">1</option><option value="3">3</option><option value="5">5</option>
        </select>
      </label>
      <button type="submit" className={control} disabled={save.isPending}>Save Grok settings</button>
    </form>
    {save.isSuccess && <p role="status" className="text-sm text-emerald-300">Grok settings saved.</p>}
    {save.error && <p role="alert" className="text-sm text-red-300">{save.error.message}</p>}
  </div>;
}
