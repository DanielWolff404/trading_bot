"use client";

import { useQuery } from "@tanstack/react-query";

import type { getIBKRConnection } from "@/lib/ibkr/connection";

type ConnectionStatus = ReturnType<NonNullable<ReturnType<typeof getIBKRConnection>>["getStatus"]>;
export type IBKRStatus = ConnectionStatus | {
  status: "not_initialized" | "error";
  connected: false;
  healthy: false;
  accountInfo?: never;
  accountUnrealizedPnl?: never;
  accountRealizedPnl?: never;
  accountUpdatedAt?: never;
  positions?: never;
  marketData?: never;
  diagnostics?: never;
  lastHeartbeat?: never;
  currentAccount?: never;
  managedAccounts?: never;
  timestamp?: string;
  message?: string;
};

export function useIBKRStatus() {
  return useQuery<IBKRStatus>({
    queryKey: ["ibkr-status"],
    queryFn: async () => {
      const response = await fetch("/api/status/ibkr");
      if (!response.ok) {
        throw new Error("Failed to fetch IBKR status");
      }
      return response.json();
    },
    refetchInterval: 5_000,
  });
}
