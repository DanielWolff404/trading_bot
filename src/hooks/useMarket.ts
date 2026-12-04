"use client";

import { useQuery } from "@tanstack/react-query";
import type { Candle, Fill, MarketRequest, Quote, Stock } from "@/lib/ibkr/market-types";

export async function fetchMarket<T>(input: MarketRequest, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api/market", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? "IBKR market data unavailable.");
  return result;
}

export function useQuote(stock: Stock | null, enabled: boolean) {
  return useQuery({
    queryKey: ["quote", stock?.conId],
    queryFn: ({ signal }) => fetchMarket<Quote>({ kind: "quote", stock: stock! }, signal),
    enabled: Boolean(stock) && enabled,
    refetchInterval: 3_000,
    retry: false,
  });
}

export function useHistory(stock: Stock | null, range: "1D" | "1M" | "1Y", enabled: boolean) {
  return useQuery({
    queryKey: ["candles", stock?.conId, range],
    queryFn: ({ signal }) => fetchMarket<Candle[]>({ kind: "history", stock: stock!, range }, signal),
    enabled: Boolean(stock) && enabled,
    refetchInterval: 60_000,
    staleTime: 45_000,
    retry: (count, error) => count === 0 && /pacing limit/.test(error.message),
    retryDelay: 1_000,
  });
}

export function useFills(enabled: boolean) {
  return useQuery({
    queryKey: ["paper-fills"],
    queryFn: ({ signal }) => fetchMarket<Fill[]>({ kind: "fills" }, signal),
    enabled,
    refetchInterval: 15_000,
    retry: false,
  });
}
