import { mkdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";

export const defaultDailyBudgetUsd = 0.50;

export interface UsageLimits {
  perMinute: number;
  perDay: number | null;
  budgetUsd: number;
}

// USD per million tokens, short-context global endpoint.
const pricing = {
  "grok-4.3": { input: 1.25, cached: 0.20, output: 2.50 },
  "grok-4.20-0309-non-reasoning": { input: 1.25, cached: 0.20, output: 2.50 },
} as const;

export const maxOutputTokens = 512;
export const maxReservedInputTokens = 8192;
export const maxBatchReservedInputTokens = 12288;

export const UsageSchema = z.object({
  prompt_tokens: z.number().int().nonnegative(),
  completion_tokens: z.number().int().nonnegative(),
  cost_in_usd_ticks: z.union([z.number(), z.string().regex(/^\d+$/).transform(Number)]).pipe(z.number().int().nonnegative()).optional(),
  prompt_tokens_details: z.object({ cached_tokens: z.number().int().nonnegative().optional() }).nullish(),
});

export function getPricing(model: string) {
  return Object.prototype.hasOwnProperty.call(pricing, model) ? pricing[model as keyof typeof pricing] : undefined;
}

export function estimateUsd(model: string, input: number, output: number, cached = 0): number {
  const rates = getPricing(model);
  if (!rates) throw new Error("Unpriced model");
  return ((input - cached) * rates.input + cached * rates.cached + output * rates.output) / 1_000_000;
}

const entrySchema = z.object({
  id: z.string(),
  at: z.number(),
  reservedUsd: z.number().nonnegative(),
  model: z.string().optional(),
  providerId: z.string().optional(),
  unconfirmed: z.literal(true).optional(),
  usage: z.object({ input: z.number(), output: z.number(), usd: z.number(), billed: z.boolean().optional() }).optional(),
});

type Entry = z.infer<typeof entrySchema>;
const directory = join(process.cwd(), ".grok-usage");
const lock = join(directory, "lock");
const ledger = join(directory, "requests.json");
const settingsFile = join(directory, "settings.json");
const assessmentFile = join(directory, "assessment-priority.json");

export function assessmentPriorityUntil() {
  try {
    return z.number().int().parse(JSON.parse(readFileSync(assessmentFile, "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return 0;
    throw error;
  }
}

export function prioritizeAssessment(until: number) {
  updateEntries(() => {
    const temporary = join(directory, "assessment-priority.tmp");
    writeFileSync(temporary, JSON.stringify(until), { mode: 0o600 });
    renameSync(temporary, assessmentFile);
  });
}
export const assessmentPriorityMessage = "Grok requests are reserved for the course assessment.";
export const minuteLimitMessage = "Grok requests per minute limit reached.";
export const dailyLimitMessage = "Grok daily request limit reached.";
export const dailyBudgetMessage = "The remaining Grok daily budget cannot cover this request.";
export const isDailyBudgetReason = (reason: string | null | undefined) => Boolean(reason?.startsWith(dailyBudgetMessage));
export const requiredBudgetUsd = (reason: string) => {
  const match = /Required reserve \$([0-9]+\.[0-9]{6})\./.exec(reason);
  return match ? Number(match[1]) : undefined;
};
export const grokSettingsSchema = z.strictObject({
  perMinute: z.number().int().positive().nullable().optional(),
  perDay: z.number().int().nonnegative().nullable(),
  budgetUsd: z.number().min(0).max(1000).optional(),
  batchSize: z.union([z.literal(1), z.literal(3), z.literal(5)]),
});

export type GrokSettings = z.infer<typeof grokSettingsSchema>;

const storedSettingsSchema = grokSettingsSchema.extend({ budgetConfirmed: z.literal(true).optional() });

export function getGrokSettings(defaultPerDay: number | null): GrokSettings {
  try {
    const { budgetConfirmed, ...settings } = storedSettingsSchema.parse(JSON.parse(readFileSync(settingsFile, "utf8")));
    if (!budgetConfirmed && settings.budgetUsd !== undefined) {
      settings.budgetUsd = Math.min(settings.budgetUsd, defaultDailyBudgetUsd);
    }
    return settings;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { perDay: defaultPerDay, batchSize: 5 };
    throw error;
  }
}

export function saveGrokSettings(settings: GrokSettings, limits: UsageLimits, confirmedFromBudgetUsd?: number) {
  return withUsageLock(() => {
    const validated = grokSettingsSchema.parse(settings);
    const current = getGrokSettings(limits.perDay);
    const currentBudget = current.budgetUsd ?? defaultBudget(limits);
    const budgetUsd = validated.budgetUsd ?? currentBudget;
    if (budgetUsd > currentBudget && confirmedFromBudgetUsd !== currentBudget) return null;
    const saved = { ...validated, budgetUsd };
    const temporary = join(directory, `settings-${randomUUID()}.tmp`);
    writeFileSync(temporary, JSON.stringify({ ...saved, budgetConfirmed: true }), { mode: 0o600 });
    renameSync(temporary, settingsFile);
    return saved;
  });
}

const defaultBudget = (limits: UsageLimits) => Math.min(limits.budgetUsd, defaultDailyBudgetUsd);

const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);

function readEntries(): Entry[] {
  try {
    return z.array(entrySchema).parse(JSON.parse(readFileSync(ledger, "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

function withUsageLock<T>(update: () => T): T {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const wait = new Int32Array(new SharedArrayBuffer(4));
  for (let attempt = 0; ; attempt++) {
    try {
      mkdirSync(lock, { mode: 0o700 });
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST" || attempt >= 100) throw error;
      Atomics.wait(wait, 0, 0, 5);
    }
  }
  try {
    return update();
  } finally {
    rmdirSync(lock);
  }
}

function updateEntries<T>(update: (entries: Entry[]) => T): T {
  return withUsageLock(() => {
    const entries = readEntries();
    const result = update(entries);
    const temporary = join(directory, "requests.tmp");
    writeFileSync(temporary, JSON.stringify(entries), { mode: 0o600 });
    renameSync(temporary, ledger);
    return result;
  });
}

function summarize(entries: Entry[], now: number, limits: UsageLimits) {
  const settings = getGrokSettings(limits.perDay);
  const publicLimits = {
    perMinute: settings.perMinute === undefined ? limits.perMinute : settings.perMinute,
    perDay: settings.perDay,
    budgetUsd: settings.budgetUsd ?? defaultBudget(limits),
  };
  const day = utcDay(now);
  const today = entries.filter((entry) => utcDay(entry.at) === day);
  return {
    day,
    requests: today.length,
    remainingRequests: publicLimits.perDay === null ? null : Math.max(0, publicLimits.perDay - today.length),
    resetsAt: new Date(Date.parse(day) + 86_400_000).toISOString(),
    recentRequests: entries.filter((entry) => entry.at > now - 60_000).length,
    inputTokens: today.reduce((sum, entry) => sum + (entry.usage?.input ?? 0), 0),
    outputTokens: today.reduce((sum, entry) => sum + (entry.usage?.output ?? 0), 0),
    estimatedUsd: today.reduce((sum, entry) => sum + (entry.usage?.usd ?? 0), 0),
    historicalUnconfirmedUsd: entries.reduce((sum, entry) =>
      sum + (!entry.usage && utcDay(entry.at) !== day ? entry.reservedUsd : 0), 0),
    reservedUsd: today.reduce((sum, entry) => sum + (entry.usage ? 0 : entry.reservedUsd), 0),
    limits: publicLimits,
  };
}

export type GrokUsage = ReturnType<typeof summarize>;

export function getUsage(limits: UsageLimits): GrokUsage {
  return summarize(readEntries(), Date.now(), limits);
}

export function availableBudgetUsd(usage: GrokUsage) {
  return usage.limits.budgetUsd - usage.estimatedUsd - usage.reservedUsd;
}

export function canReserveBudget(usage: GrokUsage, requiredUsd: number) {
  return availableBudgetUsd(usage) + Number.EPSILON >= requiredUsd;
}

const limitErrorBrand = Symbol.for("ghost.grok.limit-error");

export class GrokLimitError extends Error {
  readonly [limitErrorBrand] = true;

  constructor(message: string, readonly retryAt?: number, readonly kind: "local_rate_limit" | "daily_request_limit" | "budget" = "local_rate_limit") { super(message); }

  static [Symbol.hasInstance](error: unknown) {
    return error instanceof Error && (error as GrokLimitError)[limitErrorBrand] === true;
  }
}

export function reserveRequest(model: string, limits: UsageLimits, outputTokens = maxOutputTokens, inputTokens = maxReservedInputTokens, assessment = false): string {
  return updateEntries((entries) => {
    const now = Date.now();
    const usage = summarize(entries, now, limits);
    if (assessment) usage.limits.budgetUsd = Math.min(usage.limits.budgetUsd, defaultDailyBudgetUsd);
    const reservedUsd = estimateUsd(model, inputTokens, outputTokens);
    const priorityUntil = assessmentPriorityUntil();
    if (!assessment && priorityUntil > now) {
      throw new GrokLimitError(assessmentPriorityMessage, priorityUntil);
    }
    const perMinute = usage.limits.perMinute;
    if (perMinute !== null && usage.recentRequests >= perMinute) {
      const recent = entries.filter(({ at }) => at > now - 60_000).sort((a, b) => a.at - b.at);
      throw new GrokLimitError(minuteLimitMessage, perMinute ? recent[recent.length - perMinute].at + 60_000 : now + 60_000);
    }
    const reset = Date.parse(usage.resetsAt);
    if (usage.remainingRequests === 0) throw new GrokLimitError(dailyLimitMessage, reset, "daily_request_limit");
    if (!canReserveBudget(usage, reservedUsd)) {
      throw new GrokLimitError(
        `${dailyBudgetMessage} Required reserve $${reservedUsd.toFixed(6)}. Available $${Math.max(0, availableBudgetUsd(usage)).toFixed(6)} of $${usage.limits.budgetUsd.toFixed(6)} today, with $${usage.reservedUsd.toFixed(6)} held for unresolved requests.`,
        reset, "budget",
      );
    }
    const id = randomUUID();
    entries.push({ id, at: now, reservedUsd, model });
    return id;
  });
}

// Only use this when the transport confirms that the request was never sent.
export function cancelUndispatchedRequest(id: string) {
  updateEntries((entries) => {
    const index = entries.findIndex((entry) => entry.id === id && !entry.usage && !entry.providerId);
    if (index >= 0) entries.splice(index, 1);
  });
}

// Preserve unresolved charges and request history until a matching receipt is available.
export function markUnconfirmedReservations(ids: readonly string[]) {
  return updateEntries((entries) => {
    const pending = entries.filter((entry) => ids.includes(entry.id) && !entry.usage);
    for (const entry of pending) entry.unconfirmed = true;
    return { count: pending.length, reservedUsd: pending.reduce((total, entry) => total + entry.reservedUsd, 0) };
  });
}

export function recordUsage(id: string, model: string, usage?: z.infer<typeof UsageSchema>, providerId?: string) {
  updateEntries((entries) => {
    const entry = entries.find((candidate) => candidate.id === id);
    if (!entry || (entry.model && entry.model !== model)) throw new Error("Missing Grok reservation");
    if (providerId && (entry.providerId && entry.providerId !== providerId ||
        entries.some((other) => other.id !== id && other.providerId === providerId))) {
      throw new Error("Grok provider receipt does not match the reservation");
    }
    entry.providerId ??= providerId;
    if (!usage) {
      if (!entry.usage) entry.unconfirmed = true;
      return;
    }
    if (entry.usage?.billed) return;
    delete entry.unconfirmed;
    const input = usage.prompt_tokens;
    const output = usage.completion_tokens;
    const cached = Math.min(input, usage.prompt_tokens_details?.cached_tokens ?? 0);
    const ticks = usage.cost_in_usd_ticks;
    entry.usage = { input, output, usd: ticks === undefined ? estimateUsd(model, input, output, cached) : ticks / 1e10,
      billed: ticks !== undefined };
  });
}
