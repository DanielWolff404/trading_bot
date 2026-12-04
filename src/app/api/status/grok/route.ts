import { NextResponse } from "next/server";
import { configManager } from "@/config";
import { getGrokClient, initializeGrokClient } from "@/lib/grok/client";
import { defaultDailyBudgetUsd, getGrokSettings, getPricing, getUsage } from "@/lib/grok/usage";
import { getLogger } from "@/lib/logger";

const logger = getLogger("api/status/grok");

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { apiKey, model, ...limits } = configManager.getGrokConfig();
    const usage = getUsage(limits);
    const settings = getGrokSettings(limits.perDay);
    const defaults = { perMinute: limits.perMinute || 3, perDay: limits.perDay, batchSize: 5, budgetUsd: defaultDailyBudgetUsd };
    const timestamp = new Date().toISOString();

    if (!apiKey) {
      return NextResponse.json({
        status: "not_configured",
        connected: false,
        apiConfigured: false,
        model,
        message: "Set XAI_API_KEY in .env.",
        timestamp,
        usage,
        settings,
        defaults,
      });
    }

    const client = getGrokClient() ?? initializeGrokClient({ apiKey, model, limits });
    const { connected, authenticated, availableModels, message } = await client.checkConnection();

    return NextResponse.json({
      status: connected ? "healthy" : authenticated && !model ? "not_configured" : "disconnected",
      connected,
      authenticated,
      availableModels,
      analysisEnabled: connected && Boolean(getPricing(model)),
      message: message ?? (!getPricing(model) ? "Analysis requires a model with known pricing." : undefined),
      apiConfigured: true,
      model,
      timestamp,
      usage,
      settings,
      defaults,
    });
  } catch {
    logger.error("Failed to get Grok status");
    return NextResponse.json(
      { status: "error", message: "Failed to get Grok status" },
      { status: 500 }
    );
  }
}
