import { z } from "zod";

export const stockSchema = z.object({
  conId: z.number().int().positive(),
  symbol: z.string().min(1).max(32),
  currency: z.string().regex(/^[A-Z]{3}$/),
  exchange: z.string().max(32),
  name: z.string().max(160).optional(),
});

export const ranges = ["1D", "1M", "1Y"] as const;
export const timeframes = ["1m", "5m", "15m", "1h", "4h", "1d"] as const;
export type Timeframe = typeof timeframes[number];
export const marketRequest = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("fills") }),
  z.object({ kind: z.literal("search"), text: z.string().trim().min(1).max(32).regex(/^[\p{L}\p{N} .&'-]+$/u) }),
  z.object({ kind: z.literal("quote"), stock: stockSchema }),
  z.object({ kind: z.literal("strategySchedule"), stock: stockSchema, timeframe: z.enum(timeframes), end: z.iso.datetime().optional() }),
  z.object({ kind: z.literal("strategyHistory"), stock: stockSchema, timeframe: z.enum(timeframes), end: z.iso.datetime().optional() }),
  z.object({ kind: z.literal("history"), stock: stockSchema, range: z.enum(ranges) }),
]);

export type Stock = z.infer<typeof stockSchema>;
export type MarketRequest = z.infer<typeof marketRequest>;
export type Feed = "real-time" | "delayed" | "frozen" | "delayed-frozen" | "unavailable";
const feedSchema = z.enum(["real-time", "delayed", "frozen", "delayed-frozen", "unavailable"]);
export const quoteSchema = z.object({
  feed: feedSchema,
  price: z.number().nullable(),
  volume: z.number().nullable(),
  marketTime: z.number().nullable(),
  receivedAt: z.number().nullable(),
  warning: z.number().nullable(),
  signal: z.object({ price: z.number(), volume: z.number(), time: z.number() }).nullable(),
});

export type Quote = z.infer<typeof quoteSchema>;
export const quoteMaxAgeMs = 120_000;

export const diagnosticStocks: Stock[] = [
  { symbol: "SPY", conId: 756733, exchange: "ARCA", currency: "USD" },
  { symbol: "QQQ", conId: 320227571, exchange: "NASDAQ", currency: "USD" },
  { symbol: "AAPL", conId: 265598, exchange: "NASDAQ", currency: "USD" },
  { symbol: "NVDA", conId: 4815747, exchange: "NASDAQ", currency: "USD" },
];

export const emptyQuote = (feed: Feed = "unavailable", warning: number | null = null): Quote => ({
  feed, warning, price: null, volume: null, marketTime: null, receivedAt: null, signal: null,
});

export function quoteTiming(quote: Pick<Quote, "marketTime" | "receivedAt" | "feed">, now = Date.now()) {
  const updatedAt = quote.marketTime ?? quote.receivedAt;
  const ageMs = updatedAt === null ? null : now - updatedAt;
  const stale = ageMs !== null && (ageMs < 0 || ageMs > quoteMaxAgeMs);
  return { updatedAt, ageMs, stale, feed: updatedAt === null || (stale && quote.feed === "real-time")
    ? "unavailable" as const : quote.feed };
}

export function formatQuoteAge(ageMs: number | null) {
  if (ageMs === null || ageMs < 0) return "—";
  const seconds = Math.floor(ageMs / 1000);
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor(seconds / 60) % 60}m`;
}

const permissionErrors = new Set([354, 10089, 10090, 10167, 10186, 2186]);

export function livePermission(quote: Pick<Quote, "feed" | "warning">) {
  if (quote.warning !== null && permissionErrors.has(quote.warning)) return quote.warning === 10090 ? "Partial" : "Denied";
  return quote.feed === "real-time" || quote.feed === "frozen" ? "Confirmed" : "Unverified";
}

export function quoteWarning(code: number) {
  const messages: Record<number, string> = {
    200: "IBKR could not identify the contract.",
    354: "The requested market data subscription is missing.",
    10089: "The current subscription lacks API market data access.",
    10090: "Some requested market data fields lack subscription permission.",
    10167: "Live market data permission is missing. IBKR offers delayed data.",
    10186: "Live market data permission is missing and delayed data is disabled or unavailable.",
    10197: "A competing live session is blocking market data for this session.",
    2186: "Live streaming requires an additional API subscription. IBKR offers delayed data.",
  };
  return `IBKR ${code} · ${messages[code] ?? "Market data request failed."}`;
}

export const marketDiagnosticSchema = quoteSchema.pick({
  feed: true, marketTime: true, receivedAt: true, warning: true,
}).extend({ symbol: z.string() });

export interface Fill {
  id: string;
  time: string;
  symbol: string;
  side: string;
  quantity: number;
  price: number;
  currency: string;
}

export type HistoricalSession = { startDateTime: string; endDateTime: string; refDate: string };
export type HistoricalSchedule = { timeZone: string; sessions: HistoricalSession[] };

export interface Candle {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number | null;
}

export const feedLabels: Record<Feed, string> = {
  "real-time": "Live",
  delayed: "Delayed",
  frozen: "Frozen",
  "delayed-frozen": "Frozen (delayed)",
  unavailable: "Unavailable",
};

export function freshSignal(quote: Quote, now = Date.now()) {
  const signal = quote.signal;
  return quote.feed === "real-time" && quote.warning === null && signal &&
    signal.time <= now && now - signal.time <= quoteMaxAgeMs
    ? signal : null;
}
