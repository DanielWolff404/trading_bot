"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { GrokStatus } from "@/hooks/useGrokStatus";
import type { GrokSettings as Settings, GrokUsage } from "@/lib/grok/usage";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 6 });
const resetTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Copenhagen", dateStyle: "medium", timeStyle: "short",
});
const presets = ["0.25", "0.50", "1.00", "2.00", "5.00"];
const control = "rounded-lg border border-white/10 bg-slate-900 px-3 py-2 disabled:opacity-50";

export function GrokUsageDetails({ usage }: { usage: GrokUsage }) {
  const values = [
    ["Requests used today", usage.requests],
    ["Daily request limit", usage.limits.perDay ?? "Unlimited"],
    ["Requests in the last minute", usage.recentRequests],
    ["Local per-minute limit", usage.limits.perMinute ?? "Unlimited"],
    ["Input / output tokens", `${usage.inputTokens.toLocaleString()} / ${usage.outputTokens.toLocaleString()}`],
    ["Daily spending", usd.format(usage.estimatedUsd)],
    ["Reserved spending", usd.format(usage.reservedUsd)],
    ["Remaining budget", usd.format(Math.max(0, usage.limits.budgetUsd - usage.estimatedUsd - usage.reservedUsd))],
    ["Estimated monthly maximum (31 days)", usd.format(31 * usage.limits.budgetUsd)],
    ["Next reset (Copenhagen)", resetTime.format(new Date(usage.resetsAt))],
  ];
  return <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
    {values.map(([label, value]) => <div key={label}><dt className="text-slate-400">{label}</dt><dd>{value}</dd></div>)}
  </dl>;
}

type Draft = ReturnType<typeof toDraft>;

function toDraft(settings: Settings, limits: GrokUsage["limits"]) {
  const budget = settings.budgetUsd ?? limits.budgetUsd;
  return {
    budget: presets.find((preset) => Number(preset) === budget) ?? String(budget),
    perMinute: settings.perMinute === null ? "" : String(settings.perMinute ?? limits.perMinute ?? ""),
    perDay: String(settings.perDay ?? ""),
    batchSize: settings.batchSize,
  };
}

export function GrokSettings({ settings, defaults, usage }: { settings: Settings; defaults: Settings; usage: GrokUsage }) {
  const current = toDraft(settings, usage.limits);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [custom, setCustom] = useState<boolean | null>(null);
  const [confirmation, setConfirmation] = useState<{ settings: Settings; from: number } | null>(null);
  const queryClient = useQueryClient();
  const values = draft ?? current;
  const budget = Number(values.budget);
  const perMinute = values.perMinute === "" ? null : Number(values.perMinute);
  const perDay = values.perDay === "" ? null : Number(values.perDay);
  const savedBudget = settings.budgetUsd ?? usage.limits.budgetUsd;
  const dirty = values.budget.trim() === "" || budget !== savedBudget ||
    perMinute !== (current.perMinute === "" ? null : Number(current.perMinute)) ||
    perDay !== (current.perDay === "" ? null : Number(current.perDay)) || values.batchSize !== current.batchSize;
  const validBudget = values.budget.trim() !== "" && Number.isFinite(budget) && budget >= 0 && budget <= 1000;
  const validRequests = (perMinute === null || (Number.isSafeInteger(perMinute) && perMinute > 0)) &&
    (perDay === null || (Number.isSafeInteger(perDay) && perDay >= 0));

  const save = useMutation({
    mutationFn: async (change: { settings: Settings; confirmedFromBudgetUsd?: number }) => {
      const response = await fetch("/api/learning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "saveGrokSettings", ...change }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Could not save Grok settings.");
      return result as Settings;
    },
    onSuccess: (saved) => {
      queryClient.setQueryData<GrokStatus>(["grok-status"], (previous) => previous && { ...previous, settings: saved });
      setDraft(null);
      setCustom(null);
      return refresh();
    },
    onError: () => queryClient.invalidateQueries({ queryKey: ["grok-status"] }),
  });

  function refresh() {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: ["grok-status"] }),
      queryClient.invalidateQueries({ queryKey: ["learning"] }),
    ]);
  }

  function edit(changes: Partial<Draft>) {
    setDraft({ ...values, ...changes });
    save.reset();
  }

  const customBudget = custom ?? !presets.includes(values.budget);
  return <div className="grid gap-4">
    <GrokUsageDetails usage={usage} />
    <form className="grid gap-4" onSubmit={(event) => {
      event.preventDefault();
      if (!dirty || !validBudget || !validRequests) return;
      const next = { budgetUsd: budget, perMinute, perDay, batchSize: values.batchSize };
      if (budget > savedBudget) setConfirmation({ settings: next, from: savedBudget });
      else save.mutate({ settings: next });
    }}>
      <fieldset disabled={save.isPending} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid gap-1 text-sm">Daily spending limit
          <select className={control} value={customBudget ? "custom" : values.budget} onChange={(event) => {
            const value = event.target.value;
            setCustom(value === "custom");
            if (value !== "custom") edit({ budget: value });
          }}>
            {presets.map((preset) => <option key={preset} value={preset}>{`$${preset}`}</option>)}
            <option value="custom">Custom amount</option>
          </select>
        </label>
        {customBudget && <label className="grid gap-1 text-sm">Custom daily amount (USD)
          <input className={control} type="number" min={0} max={1000} step="any" required value={values.budget}
            aria-invalid={!validBudget} onChange={(event) => edit({ budget: event.target.value })} />
        </label>}
        <label className="grid gap-1 text-sm">Daily request limit
          <input className={control} type="number" min={0} step={1} placeholder="Unlimited" value={values.perDay}
            onChange={(event) => edit({ perDay: event.target.value })} />
          <span className="text-xs text-slate-400">Leave blank for Unlimited.</span>
        </label>
        <label className="grid gap-1 text-sm">Local requests per minute
          <input className={control} type="number" min={1} step={1} placeholder="Unlimited" value={values.perMinute}
            onChange={(event) => edit({ perMinute: event.target.value })} />
          <span className="text-xs text-slate-400">Leave blank for Unlimited. xAI limits still apply.</span>
        </label>
        <label className="grid gap-1 self-start text-sm">Transcript sections per batch
          <select className={control} value={values.batchSize} onChange={(event) => {
            const value = event.target.value;
            edit({ batchSize: value === "5" ? 5 : value === "3" ? 3 : 1 });
          }}>
            <option value="1">1</option><option value="3">3</option><option value="5">5</option>
          </select>
        </label>
      </fieldset>
      {validBudget && <p className="text-sm text-slate-300">Estimated maximum for a 31-day month at this limit <strong>{usd.format(31 * budget)}</strong></p>}
      {!validBudget && <p role="alert" className="text-sm text-red-300">Enter a daily budget from $0 to $1,000.</p>}
      {!validRequests && <p role="alert" className="text-sm text-red-300">Use whole numbers. The minimum is 0 per day and 1 per minute.</p>}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <button type="submit" className={control} disabled={!dirty || !validBudget || !validRequests || save.isPending}>Save Settings</button>
        <button type="button" className={control} disabled={save.isPending} onClick={() => {
          edit(toDraft(defaults, usage.limits));
          setCustom(null);
        }}>Reset to Defaults</button>
        {dirty && <span role="status" className="text-amber-300">Unsaved changes</span>}
        {save.isSuccess && !dirty && <span role="status" className="text-emerald-300">Grok settings saved.</span>}
      </div>
    </form>
    {save.error && <p role="alert" className="text-sm text-red-300">{save.error.message}</p>}
    <Dialog.Root open={confirmation !== null} onOpenChange={(open) => { if (!open) setConfirmation(null); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 grid w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-lg border border-slate-700 bg-slate-950 p-5 text-slate-100">
          <Dialog.Title className="font-semibold">Increase daily Grok budget?</Dialog.Title>
          {confirmation && <Dialog.Description className="text-sm text-slate-300">
            Increase the daily limit from {usd.format(confirmation.from)} to {usd.format(confirmation.settings.budgetUsd ?? 0)}.
            The estimated maximum cost for a 31-day month is {usd.format(31 * (confirmation.settings.budgetUsd ?? 0))}.
          </Dialog.Description>}
          <div className="flex flex-wrap gap-3 text-sm">
            <Dialog.Close asChild><button type="button" className={control}>Cancel</button></Dialog.Close>
            <button type="button" className={control} onClick={() => {
              if (!confirmation) return;
              save.mutate({ settings: confirmation.settings, confirmedFromBudgetUsd: confirmation.from });
              setConfirmation(null);
            }}>Confirm Increase</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </div>;
}
