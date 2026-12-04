"use client";

import { useEffect, useSyncExternalStore } from "react";
import { z } from "zod";
import { selectionBatchSize } from "@/lib/learning/types";
import { request } from "./shared";

const storageKey = "ghost.finding-selection-pending.v1";
const journalSchema = z.object({
  clear: z.boolean(),
  changes: z.array(z.tuple([z.string().cuid(), z.boolean()])),
});
type Snapshot = {
  ids: ReadonlySet<string>;
  status: "loading" | "saving" | "saved" | "error";
  ready: boolean;
  error?: string;
};

const initial: Snapshot = { ids: new Set(), status: "loading", ready: false };
let snapshot = initial;
let saved: Set<string> | undefined;
let clear: object | undefined;
let changes = new Map<string, { selected: boolean }>();
let running: Promise<void> | undefined;
const listeners = new Set<() => void>();

function publish(status: Snapshot["status"], error?: string) {
  const ids = new Set(clear ? [] : saved);
  for (const [id, { selected }] of changes) {
    if (selected) ids.add(id);
    else ids.delete(id);
  }
  snapshot = { ids, status, ready: Boolean(saved), error };
  for (const listener of listeners) listener();
}

function rememberPending() {
  try {
    if (clear || changes.size) {
      sessionStorage.setItem(storageKey, JSON.stringify({
        clear: Boolean(clear), changes: [...changes].map(([id, { selected }]) => [id, selected]),
      }));
    } else sessionStorage.removeItem(storageKey);
  } catch { /* The in-memory queue still supports retry and navigation. */ }
}

function restorePending() {
  try {
    const journal = journalSchema.parse(JSON.parse(sessionStorage.getItem(storageKey) ?? "null"));
    clear = journal.clear ? {} : undefined;
    changes = new Map(journal.changes.map(([id, selected]) => [id, { selected }]));
  } catch { /* There is no usable pending journal. Load the saved selection. */ }
}

async function sync() {
  try {
    if (!saved) {
      publish("loading");
      const { ids } = await request<{ ids: string[] }>(undefined, "?view=selection");
      saved = new Set(ids);
    }
    while (clear || changes.size) {
      publish("saving");
      const clearing = clear;
      const batch = [...changes].slice(0, selectionBatchSize);
      const add = batch.filter(([, value]) => value.selected).map(([id]) => id);
      const remove = batch.filter(([, value]) => !value.selected).map(([id]) => id);
      await request({ action: "saveFindingSelection", clear: Boolean(clearing), add, remove });
      if (clearing) saved.clear();
      if (clearing === clear) clear = undefined;
      for (const id of add) saved.add(id);
      for (const id of remove) saved.delete(id);
      for (const [id, value] of batch) {
        if (changes.get(id) === value) changes.delete(id);
      }
      rememberPending();
    }
    publish("saved");
  } catch (error) {
    publish("error", error instanceof Error ? error.message : "The selection request failed.");
  }
}

function retry() {
  running ??= Promise.resolve().then(sync).finally(() => { running = undefined; });
}

function update(ids: string[], selected: boolean) {
  const changed = ids.filter((id) => snapshot.ids.has(id) !== selected);
  if (!changed.length) return;
  for (const id of changed) changes.set(id, { selected });
  rememberPending();
  retry();
  publish("saving");
}

function clearAll() {
  if (!window.confirm("Clear all selected findings?")) return;
  clear = {};
  changes.clear();
  rememberPending();
  retry();
  publish("saving");
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useFindingSelection() {
  const state = useSyncExternalStore(subscribe, () => snapshot, () => initial);
  useEffect(() => {
    if (snapshot === initial) {
      restorePending();
      publish("loading");
      retry();
    }
  }, []);
  return { ...state, update, clearAll, retry };
}
