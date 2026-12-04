import { z } from "zod";

const EnvSchema = z.object({
  // IBKR Configuration
  IBKR_HOST: z.string().trim().min(1).default("127.0.0.1"),
  IBKR_PORT: z.coerce.number().int().min(1).max(65535).default(7497),
  IBKR_CLIENT_ID: z.coerce.number().int().min(0).max(2147483647).default(1),
  IBKR_PAPER_ACCOUNT_ID: z.string().trim().optional(),
  TRADING_MODE: z.enum(["paper", "live"]).default("paper"),
  ENABLE_ORDERS: z.unknown().transform(() => false as const),

  // Grok AI Configuration
  XAI_API_KEY: z.string().trim().optional(),
  XAI_MODEL: z.string().trim().default(""),

  XAI_MAX_REQUESTS_PER_MINUTE: z.coerce.number().int().min(0).default(3),
  XAI_MAX_REQUESTS_PER_DAY: z.preprocess((value) => value === undefined || value === "unlimited" ? null : value,
    z.coerce.number().int().min(0).nullable()),
  XAI_DAILY_BUDGET_USD: z.coerce.number().min(0).max(1000).default(0.25),

  // Database
  DATABASE_URL: z.string().optional(),

  // Trading Configuration
  STARTING_CAPITAL: z.coerce.number().default(10000),
  BASE_CURRENCY: z.string().default("DKK"),
  MAX_RISK_PERCENT: z.coerce.number().default(0.5),
  MAX_DAILY_LOSS_PERCENT: z.coerce.number().default(1),

  // Node environment
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});

export type Env = z.infer<typeof EnvSchema>;

class ConfigManager {
  private config: Env | null = null;

  load(): Env {
    if (this.config) return this.config;

    const result = EnvSchema.safeParse(process.env);

    if (!result.success) {
      const errors = result.error.issues
        .map((e) => `${e.path.join(".")}: ${e.message}`)
        .join("\n");
      throw new Error(`Environment validation failed:\n${errors}`);
    }

    this.config = result.data;
    return this.config;
  }

  get(): Env {
    if (!this.config) {
      return this.load();
    }
    return this.config;
  }

  getIbkrConfig() {
    const env = this.get();
    return {
      host: env.IBKR_HOST,
      port: env.IBKR_PORT,
      clientId: env.IBKR_CLIENT_ID,
      paperAccountId: env.IBKR_PAPER_ACCOUNT_ID,
      tradingMode: env.TRADING_MODE,
      enableOrders: env.ENABLE_ORDERS,
    };
  }

  getGrokConfig() {
    const env = this.get();
    return {
      apiKey: env.XAI_API_KEY,
      model: env.XAI_MODEL,
      perMinute: env.XAI_MAX_REQUESTS_PER_MINUTE,
      perDay: env.XAI_MAX_REQUESTS_PER_DAY,
      budgetUsd: env.XAI_DAILY_BUDGET_USD,
    };
  }

  getTradingConfig() {
    const env = this.get();
    return {
      startingCapital: env.STARTING_CAPITAL,
      baseCurrency: env.BASE_CURRENCY,
      maxRiskPercent: env.MAX_RISK_PERCENT,
      maxDailyLossPercent: env.MAX_DAILY_LOSS_PERCENT,
    };
  }
}

export const configManager = new ConfigManager();
