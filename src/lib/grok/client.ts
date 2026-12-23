/**
 * xAI Grok API Client
 * Server-side integration for trading signal analysis
 */

import baseline from "../../research-baseline.json";
import axios, { type AxiosInstance } from "axios";
import { z } from "zod";
import { logger } from "../logger";
import { cancelUndispatchedRequest, maxBatchReservedInputTokens, maxOutputTokens, maxReservedInputTokens, recordUsage, reserveRequest, UsageSchema, type UsageLimits } from "./usage";

const grokLogger = logger.child({ module: "GrokClient" });

const LanguageModelSchema = z.object({
  id: z.string().min(1),
  aliases: z.array(z.string()).nullish(),
});
const ModelCatalogSchema = z.object({ models: z.array(LanguageModelSchema) });

interface ConnectionStatus {
  connected: boolean;
  authenticated?: boolean;
  availableModels?: string[];
  message?: string;
}

const GrokResponseSchema = z.object({
  choices: z.tuple([z.object({
    message: z.object({ content: z.string().trim().min(1) }),
  })]).rest(z.unknown()),
});

// Grok analysis response schema
export const GrokAnalysisSchema = z.strictObject({
  symbol: z.string().trim().min(1),
  action: z.enum(["BUY", "SELL", "HOLD"]),
  confidenceScore: z.number().min(0).max(100),
  entryPrice: z.number().positive(),
  stopLoss: z.number().positive(),
  takeProfit: z.number().positive(),
  reasoning: z.string().trim().min(1),
  riskAssessment: z.string().trim().min(1),
  dataTimestamp: z.iso.datetime(),
});

export type GrokAnalysis = z.infer<typeof GrokAnalysisSchema>;

export interface GrokClientConfig {
  apiKey: string;
  model: string;
  limits: UsageLimits;
}

interface AnalysisMarketData {
  price: number;
  volume: number;
  rsi?: number;
  macd?: number;
  ema9?: number;
  ema21?: number;
  support?: number;
  resistance?: number;
  volatility?: number;
  timestamp: Date;
}

class GrokClient {
  private client: AxiosInstance;
  private apiConfigured: boolean;
  private model: string;
  private retryAt = 0;
  private connectionCheck?: { expiresAt: number; result: Promise<ConnectionStatus> };

  constructor(private readonly config: GrokClientConfig) {
    this.apiConfigured = Boolean(config.apiKey.trim());
    this.model = config.model;

    this.client = axios.create({
      baseURL: "https://api.x.ai/v1",
      timeout: 15000,
      maxRedirects: 0,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
    });
    this.client.interceptors.request.use((request) => {
      if (Date.now() < this.retryAt) throw new GrokApiError("xAI rate limit cooldown.", 429, this.retryAt);
      return request;
    });
    this.client.interceptors.response.use(undefined, (error: unknown) => {
      if (axios.isAxiosError(error) && error.config?.method === "post") this.connectionCheck = undefined;
      if (axios.isAxiosError(error) && error.response?.status === 429) {
        const header = error.response.headers["retry-after"];
        const seconds = Number(header);
        const delay = Number.isFinite(seconds) && seconds > 0
          ? seconds * 1000
          : Date.parse(String(header)) - Date.now();
        this.retryAt = Math.max(this.retryAt, Date.now() + (delay > 0 ? delay : 60_000));
      }
      return Promise.reject(error);
    });
  }

  async testConnection(): Promise<boolean> {
    return (await this.checkConnection()).connected;
  }

  checkConnection() {
    if (!this.connectionCheck || this.connectionCheck.expiresAt <= Date.now()) {
      this.connectionCheck = { expiresAt: Date.now() + 30_000, result: this.probeConnection() };
    }
    return this.connectionCheck.result;
  }

  private async probeConnection(): Promise<ConnectionStatus> {
    if (baseline.closed) return { connected: false, message: "Research closed. Grok is offline." };
    if (!this.hasApiKey()) return { connected: false, message: "Set XAI_API_KEY in .env." };

    try {
      const response = await this.client.get<unknown>("/language-models");
      const catalog = ModelCatalogSchema.safeParse(response.data);
      if (!catalog.success) return { connected: false, message: "xAI returned an invalid model catalog." };
      const availableModels = catalog.data.models.map(({ id }) => id);
      const connected = catalog.data.models.some(({ id, aliases }) => id === this.model || aliases?.includes(this.model));
      return {
        authenticated: true,
        connected,
        availableModels,
        message: connected ? undefined : this.model
          ? "The configured model is absent from the xAI catalog for this key."
          : "Set XAI_MODEL to a model available for this key.",
      };
    } catch (error) {
      this.logError(error, "Grok API connection test failed");
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (status === 429 || Date.now() < this.retryAt) {
        return { connected: false, message: "xAI rate limit reached. Retrying after the cooldown." };
      }
      if (axios.isAxiosError(error) && ["ECONNABORTED", "ETIMEDOUT"].includes(error.code ?? "")) {
        return { connected: false, message: "The xAI request timed out." };
      }
      const message = status === 401 || status === 403
        ? `xAI denied access (HTTP ${status}).`
        : status === 404
          ? "The configured model was not found by xAI."
          : status
            ? `xAI returned HTTP ${status}.`
            : "Could not reach xAI.";
      return { connected: false, message };
    }
  }

  /**
   * Analyze trading signal using Grok
   */
  async analyzeSymbol(symbol: string, marketData: AnalysisMarketData): Promise<GrokAnalysis> {
    const analysis = await this.structured("market_analysis", GrokAnalysisSchema, this.buildAnalysisPrompt(symbol, marketData));
    if (analysis.symbol !== symbol || Date.parse(analysis.dataTimestamp) !== marketData.timestamp.getTime()) {
      throw new GrokApiError("Grok returned an invalid signal for this market snapshot.", 502);
    }
    return analysis;
  }

  async structured<T extends z.ZodType, Result = z.output<T>>(name: string, schema: T, prompt: string, instructions?: string, outputTokens = maxOutputTokens, decode?: (value: unknown) => Result, onAttempt?: () => void,
    onReceipt?: (id: string, usage: z.output<typeof UsageSchema> | undefined) => void): Promise<Result> {
    if (baseline.closed) throw new GrokApiError("Research closed. Paid AI requests are disabled.", 409);
    if (!this.hasApiKey() || !this.model) throw new GrokApiError("Configure Grok in .env.", 503);
    if (Date.now() < this.retryAt) throw new GrokApiError("xAI rate limit cooldown.", 429, this.retryAt);

    const jsonSchema = z.toJSONSchema(schema);
    delete jsonSchema.$schema;
    const body = {
      model: this.model,
      ...(this.model === "grok-4.3" ? { reasoning_effort: "none" } : {}),
      messages: [
        ...(instructions ? [{ role: "system", content: instructions }] : []),
        { role: "user", content: prompt },
      ],
      max_completion_tokens: outputTokens,
      response_format: {
        type: "json_schema",
        json_schema: { name, schema: jsonSchema, strict: true },
      },
    };
    const inputTokens = outputTokens > maxOutputTokens ? maxBatchReservedInputTokens : maxReservedInputTokens;
    if (Buffer.byteLength(JSON.stringify(body)) > inputTokens - 1024) {
      throw new GrokRequestSizeError("The structured request exceeds the request size limit.", 400);
    }

    const id = reserveRequest(this.model, this.config.limits, outputTokens, inputTokens, name === "course_assessment");
    let response: unknown;
    try {
      response = (await this.client.post<unknown>("/chat/completions", body)).data;
    } catch (error) {
      this.logError(error, "Grok analysis request failed");
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      if (error instanceof GrokApiError) {
        cancelUndispatchedRequest(id);
        throw error;
      }
      onAttempt?.();
      recordUsage(id, this.model);
      if (status === 429) throw new GrokApiError("xAI rate limit reached (HTTP 429).", 429, this.retryAt, 429);
      throw new GrokApiError(status ? `xAI declined the request (HTTP ${status}).` : "Could not reach xAI.", 502, undefined, status);
    }

    onAttempt?.();
    const receipt = z.object({ id: z.string().optional(), usage: z.unknown().optional() }).safeParse(response);
    if (receipt.success) {
      const usage = UsageSchema.safeParse(receipt.data.usage);
      recordUsage(id, this.model, usage.data, receipt.data.id);
      onReceipt?.(id, usage.data);
    } else recordUsage(id, this.model);
    const envelope = GrokResponseSchema.safeParse(response);
    if (!envelope.success) {
      throw new GrokStructuredOutputError("xAI returned no usable completion. Retry the section.", 502, "response_schema");
    }
    let decoded: unknown;
    try {
      decoded = JSON.parse(envelope.data.choices[0].message.content);
    } catch {
      throw new GrokStructuredOutputError("xAI returned malformed or truncated JSON. Retry the section.", 502, "invalid_json");
    }
    if (decode) return decode(decoded);
    const result = schema.safeParse(decoded);
    if (!result.success) {
      const field = result.error.issues[0]?.path.filter((part) => typeof part === "number" ||
        (typeof part === "string" && jsonSchema.properties && Object.prototype.hasOwnProperty.call(jsonSchema.properties, part))).join(".");
      throw new GrokStructuredOutputError(
        `xAI output failed schema validation${field ? ` at ${field}` : ""}. Retry the section.`, 502, "response_schema",
      );
    }
    return result.data as Result;
  }

  private logError(error: unknown, message: string): void {
    // Axios errors can contain the full Authorization header.
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    grokLogger.warn({ status }, message);
  }

  /**
   * Build analysis prompt for Grok
   */
  private buildAnalysisPrompt(
    symbol: string,
    marketData: AnalysisMarketData
  ): string {
    return `You are a professional trading analyst. Analyze the following market data for ${symbol} and provide a trading signal in JSON format.

Market Data:
- Current Price: ${marketData.price}
- Volume: ${marketData.volume}
${marketData.rsi !== undefined ? `- RSI: ${marketData.rsi}` : ""}
${marketData.macd !== undefined ? `- MACD: ${marketData.macd}` : ""}
${marketData.ema9 !== undefined ? `- EMA(9): ${marketData.ema9}` : ""}
${marketData.ema21 !== undefined ? `- EMA(21): ${marketData.ema21}` : ""}
${marketData.support !== undefined ? `- Support Level: ${marketData.support}` : ""}
${marketData.resistance !== undefined ? `- Resistance Level: ${marketData.resistance}` : ""}
${marketData.volatility !== undefined ? `- Volatility: ${marketData.volatility}` : ""}
- Timestamp: ${marketData.timestamp.toISOString()}

Respond with ONLY a valid JSON object (no markdown, no code blocks) with this structure:
{
  "symbol": "${symbol}",
  "action": "BUY" | "SELL" | "HOLD",
  "confidenceScore": <0-100>,
  "entryPrice": <number>,
  "stopLoss": <number>,
  "takeProfit": <number>,
  "reasoning": "<brief reasoning>",
  "riskAssessment": "<risk analysis>",
  "dataTimestamp": "${marketData.timestamp.toISOString()}"
}

Important:
- Confidence score is NOT a probability of success, just a measure of signal strength.
- Provide realistic entry, stop-loss and take-profit prices.
- Use the same currency as the snapshot. Keep each reasoning field to one short sentence.`;
  }

  /**
   * Check if API key is configured
   */
  hasApiKey(): boolean {
    return this.apiConfigured;
  }
}

// Singleton instance
// Keep the cached client with its module so a reload also picks up request and validation changes.
let client: GrokClient | undefined;
const apiErrorBrand = Symbol.for("ghost.grok.api-error");
const requestSizeErrorBrand = Symbol.for("ghost.grok.request-size-error");
const outputErrorBrand = Symbol.for("ghost.grok.output-error");

export class GrokApiError extends Error {
  readonly [apiErrorBrand] = true;

  static [Symbol.hasInstance](error: unknown) {
    return error instanceof Error && (error as GrokApiError)[apiErrorBrand] === true;
  }

  constructor(message: string, readonly status: number, readonly retryAt?: number, readonly upstreamStatus?: number) {
    super(message);
  }
}

export class GrokRequestSizeError extends GrokApiError {
  readonly [requestSizeErrorBrand] = true;

  static [Symbol.hasInstance](error: unknown) {
    return error instanceof Error && (error as GrokRequestSizeError)[requestSizeErrorBrand] === true;
  }
}

export class GrokStructuredOutputError extends GrokApiError {
  readonly [outputErrorBrand] = true;

  static [Symbol.hasInstance](error: unknown) {
    return error instanceof Error && (error as GrokStructuredOutputError)[outputErrorBrand] === true;
  }

  constructor(message: string, status: number, readonly kind: "invalid_json" | "response_schema" = "response_schema") {
    super(message, status);
  }
}

export function initializeGrokClient(config: GrokClientConfig): GrokClient {
  return client ??= new GrokClient(config);
}

export function getGrokClient(): GrokClient | null {
  return client ?? null;
}

export function resetGrokClient(): void {
  client = undefined;
}
