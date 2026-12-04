"use client";

import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

interface StatusCardProps {
  title: string;
  status: "healthy" | "connected" | "disconnected" | "not_configured" | "not_initialized" | "error" | "loading";
  details?: Record<string, string | number | boolean | null | undefined>;
  message?: string;
}

export function StatusCard({ title, status, details, message }: StatusCardProps) {
  const getStatusColor = () => {
    switch (status) {
      case "healthy":
      case "connected":
        return "text-green-500";
      case "disconnected":
      case "not_configured":
      case "not_initialized":
        return "text-yellow-500";
      case "error":
        return "text-red-500";
      case "loading":
        return "text-blue-500";
      default:
        return "text-gray-500";
    }
  };

  const getStatusIcon = () => {
    switch (status) {
      case "healthy":
      case "connected":
        return <CheckCircle2 className="w-5 h-5" />;
      case "loading":
        return <Loader2 className="w-5 h-5 animate-spin" />;
      default:
        return <AlertCircle className="w-5 h-5" />;
    }
  };

  const getStatusLabel = () => {
    switch (status) {
      case "healthy":
        return "Healthy";
      case "connected":
        return "Connected";
      case "disconnected":
        return "Disconnected";
      case "not_configured":
        return "Not Configured";
      case "not_initialized":
        return "Not Initialized";
      case "error":
        return "Error";
      case "loading":
        return "Loading";
      default:
        return "Unknown";
    }
  };

  return (
    <div className="p-4 border border-white/10 rounded-lg bg-black/50 backdrop-blur">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <div className={`flex items-center gap-2 ${getStatusColor()}`}>
          {getStatusIcon()}
          <span className="text-xs font-medium">{getStatusLabel()}</span>
        </div>
      </div>

      {message && (
        <p className="text-xs text-gray-400 mb-2">{message}</p>
      )}

      {details && Object.keys(details).length > 0 && (
        <div className="space-y-1 text-xs text-gray-400">
          {Object.entries(details).map(([key, value]) => {
            if (value === null || value === undefined) return null;
            return (
              <div key={key} className="flex justify-between">
                <span className="text-gray-500">{key}:</span>
                <span className="text-gray-300">
                  {typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
