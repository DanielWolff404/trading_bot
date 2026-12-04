"use client";

import { useQuery } from "@tanstack/react-query";
import type { GrokSettings, GrokUsage } from "@/lib/grok/usage";

export interface GrokStatus {
  status: "healthy" | "disconnected" | "not_configured" | "not_initialized" | "error";
  connected: boolean;
  apiConfigured: boolean;
  analysisEnabled?: boolean;
  model?: string;
  timestamp?: string;
  message?: string;
  usage?: GrokUsage;
  settings?: GrokSettings;
  defaults?: GrokSettings;
}

export function useGrokStatus(enabled = true) {
  return useQuery<GrokStatus>({
    queryKey: ["grok-status"],
    queryFn: async () => {
      const response = await fetch("/api/status/grok");
      if (!response.ok) {
        throw new Error("Failed to fetch Grok status");
      }
      return response.json();
    },
    enabled,
    refetchInterval: 30_000,
  });
}
