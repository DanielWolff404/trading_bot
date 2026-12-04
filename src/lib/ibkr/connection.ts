import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ErrorCode, EventName, IBApi } from "@stoqey/ib";
import { z } from "zod";
import { IBKRMarket } from "./market";
import { diagnosticStocks, marketDiagnosticSchema, type MarketRequest } from "./market-types";
import { getLogger } from "../logger";

const logger = getLogger("IBKRConnection");

export interface IBKRConnectionConfig {
  host: string;
  port: number;
  clientId: number;
  paperAccountId?: string;
  tradingMode: "paper" | "live";
  enableOrders: boolean;
}

const accountInfoSchema = z.object({
  accountId: z.string(),
  currency: z.string(),
  totalValue: z.number().finite(),
  cashValue: z.number().finite(),
  buyingPower: z.number().finite(),
  availableFunds: z.number().finite(),
  portfolioValue: z.number().finite(),
});

const positionSchema = z.object({
  contractId: z.number().int().positive(),
  symbol: z.string().min(1),
  currency: z.string(),
  quantity: z.number().finite(),
  averageCost: z.number().finite().nullable(),
});

export type AccountInfo = z.infer<typeof accountInfoSchema>;

export const ibkrStatusSchema = z.object({
  status: z.enum(["healthy", "connected", "disconnected"]),
  connected: z.boolean(),
  healthy: z.boolean(),
  managedAccounts: z.array(z.string()),
  currentAccount: z.string().nullable(),
  accountInfo: accountInfoSchema.nullable(),
  accountUnrealizedPnl: z.number().finite().nullable(),
  accountRealizedPnl: z.number().finite().nullable(),
  accountUpdatedAt: z.iso.datetime().nullable(),
  positions: z.array(positionSchema.extend({ unrealizedPnl: z.number().finite().nullable(), realizedPnl: z.number().finite().nullable() })).nullable(),
  marketData: z.array(marketDiagnosticSchema),
  diagnostics: z.object({
    localPaperEndpoint: z.boolean(),
    paperAccountMatched: z.boolean(),
    ordersEnabled: z.literal(false),
  }),
  message: z.string().optional(),
  lastHeartbeat: z.iso.datetime().nullable(),
  timestamp: z.iso.datetime(),
});

export const workerStatusMaxAgeMs = 20_000;
const projectId = createHash("sha256").update(process.cwd()).digest("hex").slice(0, 16);
export const workerStatusDirectory = process.env.GHOST_IBKR_STATUS_DIR || join(tmpdir(), `ghost-trading-${process.getuid?.() ?? "user"}-${projectId}`);
export const workerStatusPath = join(workerStatusDirectory, "ibkr-status.json");

const summaryRequestId = 1;
const positionsRequestId = 2;
const accountPnlRequestId = 4;
const duplicateClientIdCode = 326;
const summaryTags = {
  NetLiquidation: "totalValue",
  TotalCashValue: "cashValue",
  BuyingPower: "buyingPower",
  AvailableFunds: "availableFunds",
  GrossPositionValue: "portfolioValue",
} as const;

const pnlValue = (value?: number) =>
  typeof value === "number" && Math.abs(value) < Number.MAX_VALUE ? value : null;

const heartbeatIntervalMs = 5_000;
const heartbeatMaxAgeMs = 15_000;

class IBKRConnection {
  private api: IBApi | null = null;
  private market: IBKRMarket | null = null;
  private pendingConnection: Promise<void> | null = null;
  private cancelConnection: (() => void) | null = null;
  private managedAccounts: string[] = [];
  private currentAccount: string | null = null;
  private accountInfo: AccountInfo | null = null;
  private accountValues = new Map<string, Partial<AccountInfo>>();
  private positions = new Map<number, z.infer<typeof positionSchema>>();
  private positionsReady = false;
  private accountUnrealizedPnl: number | null = null;
  private accountRealizedPnl: number | null = null;
  private accountUpdatedAt: string | null = null;
  private positionPnl = new Map<number, { unrealizedPnl: number | null; realizedPnl: number | null }>();
  private managedAccountsReceived = false;
  private lastHeartbeat: Date | null = null;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private upstreamAvailable = true;
  private connectionIssue: string | null = null;

  constructor(private readonly config: IBKRConnectionConfig) {}

  connect(): Promise<void> {
    if (this.pendingConnection) return this.pendingConnection;
    if (this.isConnected()) return Promise.resolve();
    if (this.config.tradingMode !== "paper" || this.config.enableOrders ||
      !this.localPaperEndpoint()) {
      this.connectionIssue = "Use paper TWS at 127.0.0.1:7497 with ENABLE_ORDERS=false.";
      return Promise.reject(new Error(this.connectionIssue));
    }

    const api = new IBApi({ host: this.config.host, port: this.config.port });
    this.api = api;
    this.market = new IBKRMarket(api, () => this.isHealthy() ? this.currentAccount : null);
    this.upstreamAvailable = true;

    this.pendingConnection = new Promise<void>((resolve, reject) => {
      const finish = (error?: Error) => {
        clearTimeout(timeout);
        this.cancelConnection = null;
        if (error) {
          this.connectionIssue = error.message;
          reject(error);
        } else {
          this.connectionIssue = null;
          resolve();
        }
      };
      let phase = "protocol negotiation";
      const timeout = setTimeout(() => finish(new Error(`TWS timed out during ${phase}.`)), 10_000);
      this.cancelConnection = () => finish(new Error("IBKR connection closed"));

      api.on(EventName.error, (error: Error, code: number) => {
        if (this.api !== api) return;
        if (code === 10167) {
          logger.info({ code }, "TWS is falling back to delayed market data");
        } else if (code !== ErrorCode.CONNECT_FAIL || !this.cancelConnection) {
          logger.warn({ code }, "IBKR API error");
        }

        if (code === ErrorCode.CONNECT_FAIL || code === duplicateClientIdCode ||
          ((code === ErrorCode.UPDATE_TWS || code === ErrorCode.UNSUPPORTED_VERSION) && this.cancelConnection)) {
          if (code === duplicateClientIdCode) {
            this.connectionIssue = `TWS client ID ${this.config.clientId} is already in use (326).`;
          } else if (code === ErrorCode.CONNECT_FAIL) {
            this.connectionIssue = error.message.includes("ECONNREFUSED")
              ? `TWS API socket refused the connection on port ${this.config.port} (502).`
              : `TWS API socket connection failed on port ${this.config.port} (502).`;
          } else {
            this.connectionIssue = `TWS API protocol version is unsupported (${code}).`;
          }
          if (this.cancelConnection) finish(new Error(this.connectionIssue));
          this.close();
        } else if (code === ErrorCode.FAIL_CONNECTION_LOST_BETWEEN_SERVER_AND_TWS ||
          code === ErrorCode.FAIL_CONNECTION_LOST_BETWEEN_TWS_AND_SERVER) {
          this.upstreamAvailable = false;
          this.market?.clear();
        } else if (code === ErrorCode.CONNECTIVITY_RESTORED_DATA_LOST ||
          code === ErrorCode.CONNECTIVITY_RESTORED_DATA_MAINTAINED) {
          this.upstreamAvailable = true;
          if (code === ErrorCode.CONNECTIVITY_RESTORED_DATA_LOST) {
            this.close();
          }
        }
      });

      api.on(EventName.disconnected, () => {
        if (this.api !== api) return;
        this.connectionIssue = "TWS closed the API connection.";
        if (this.cancelConnection) finish(new Error(this.connectionIssue));
        this.close();
      });

      api.on(EventName.server, (serverVersion) => {
        if (this.api !== api) return;
        phase = "API startup";
        logger.info({ serverVersion, clientId: this.config.clientId }, "Negotiated TWS API protocol");
      });

      api.on(EventName.nextValidId, () => {
        if (this.api !== api || !this.cancelConnection) return;
        phase = "the initial heartbeat";
        api.reqCurrentTime();
      });

      const completeHandshake = () => {
        if (!this.cancelConnection || !this.lastHeartbeat || !this.managedAccountsReceived) return;
        this.heartbeatInterval = setInterval(() => api.reqCurrentTime(), heartbeatIntervalMs);
        finish();
        this.selectPaperAccount(api);
      };

      api.on(EventName.currentTime, () => {
        if (this.api !== api) return;
        this.lastHeartbeat = new Date();

        if (this.cancelConnection && !this.managedAccountsReceived) {
          phase = "managed account discovery";
          api.reqManagedAccts();
        }
        completeHandshake();
      });

      api.on(EventName.managedAccounts, (accounts) => {
        if (this.api !== api) return;
        this.managedAccounts = accounts.split(",").map((account) => account.trim()).filter(Boolean);
        this.managedAccountsReceived = true;
        if (this.cancelConnection) completeHandshake();
        else this.selectPaperAccount(api);
      });

      api.on(EventName.accountSummary, (id, accountId, tag, value, currency) => {
        if (this.api !== api || id !== summaryRequestId || accountId !== this.currentAccount) return;
        if (!Object.prototype.hasOwnProperty.call(summaryTags, tag) || !currency || !value.trim()) return;
        const amount = Number(value);
        if (!Number.isFinite(amount) || Math.abs(amount) >= Number.MAX_VALUE) return;

        const field = summaryTags[tag as keyof typeof summaryTags];
        const values = { ...this.accountValues.get(currency), accountId, currency, [field]: amount };
        this.accountValues.set(currency, values);
        const result = accountInfoSchema.safeParse(values);
        if (result.success) {
          this.accountInfo = result.data;
          this.accountUpdatedAt = new Date().toISOString();
        }
      });

      api.on(EventName.positionMulti, (id, account, _model, contract, quantity, averageCost) => {
        if (this.api !== api || id !== positionsRequestId || account !== this.currentAccount) return;
        const result = positionSchema.safeParse({
          contractId: contract.conId,
          symbol: contract.localSymbol || contract.symbol,
          currency: contract.currency ?? "",
          quantity,
          averageCost: Number.isFinite(averageCost) && Math.abs(averageCost) < Number.MAX_VALUE
            ? averageCost : null,
        });
        if (!result.success) return;
        if (quantity === 0) this.positions.delete(result.data.contractId);
        else this.positions.set(result.data.contractId, result.data);
      });

      api.on(EventName.positionMultiEnd, (id) => {
        if (this.api === api && id === positionsRequestId && this.currentAccount) {
          this.positionsReady = true;
        }
      });

      api.on(EventName.pnl, (id, _daily, unrealized, realized) => {
        if (this.api !== api || id !== accountPnlRequestId || !this.currentAccount) return;
        this.accountUnrealizedPnl = pnlValue(unrealized);
        this.accountRealizedPnl = pnlValue(realized);
      });

      api.on(EventName.updatePortfolio, (contract, quantity, _price, _value, _cost, pnl, realized, account) => {
        if (this.api !== api || !this.currentAccount || account !== this.currentAccount || !contract.conId) return;
        if (quantity !== 0) this.positionPnl.set(contract.conId, {
          unrealizedPnl: pnlValue(pnl),
          realizedPnl: pnlValue(realized),
        });
        else this.positionPnl.delete(contract.conId);
      });

      api.connect(this.config.clientId);
    }).catch((error: unknown) => {
      if (this.api === api) this.close();
      throw error;
    }).finally(() => {
      this.pendingConnection = null;
    });

    return this.pendingConnection;
  }

  private selectPaperAccount(api: IBApi): void {
    const account = this.managedAccounts.find((id) => this.verifyPaperAccount(id)) ?? null;
    if (account === this.currentAccount) return;

    if (this.currentAccount) {
      api.cancelAccountSummary(summaryRequestId);
      api.cancelPositionsMulti(positionsRequestId);
      api.reqAccountUpdates(false, this.currentAccount);
      api.cancelPnL(accountPnlRequestId);
    }
    this.currentAccount = account;
    this.clearAccountData();
    if (account) {
      api.reqAccountSummary(summaryRequestId, "All", Object.keys(summaryTags).join(","));
      api.reqPositionsMulti(positionsRequestId, account, "");
      api.reqAccountUpdates(true, account);
      api.reqPnL(accountPnlRequestId, account, "");
    }
  }

  private clearAccountData(): void {
    this.accountInfo = null;
    this.accountValues.clear();
    this.positions.clear();
    this.accountUnrealizedPnl = null;
    this.accountRealizedPnl = null;
    this.accountUpdatedAt = null;
    this.positionPnl.clear();
    this.market?.clear();
    this.positionsReady = false;
  }

  private close(): void {
    const api = this.api;
    this.api = null;
    this.cancelConnection?.();
    if (this.heartbeatInterval) clearInterval(this.heartbeatInterval);
    this.heartbeatInterval = null;
    this.managedAccounts = [];
    this.currentAccount = null;
    this.managedAccountsReceived = false;
    this.market?.close();
    this.market = null;
    this.clearAccountData();
    this.lastHeartbeat = null;
    api?.disconnect();
  }

  async disconnect(): Promise<void> {
    this.close();
    await this.pendingConnection?.catch(() => undefined);
  }

  isConnected(): boolean {
    return Boolean(this.api?.isConnected && this.lastHeartbeat && this.managedAccountsReceived && !this.cancelConnection);
  }

  verifyPaperAccount(accountId: string): boolean {
    return this.config.tradingMode === "paper" &&
      /^DU[A-Z]?\d+$/.test(accountId) &&
      accountId === this.config.paperAccountId;
  }

  isHealthy(): boolean {
    return this.isConnected() && this.upstreamAvailable && this.hasFreshHeartbeat();
  }

  hasFreshHeartbeat(): boolean {
    return this.lastHeartbeat !== null &&
      Date.now() - this.lastHeartbeat.getTime() <= heartbeatMaxAgeMs;
  }

  async marketRequest(request: MarketRequest) {
    if (!this.market) throw new Error("The TWS connection is unavailable.");
    return this.market.request(request);
  }

  private localPaperEndpoint(): boolean {
    return this.config.host === "127.0.0.1" && this.config.port === 7497;
  }

  ordersEnabled(): boolean {
    return false;
  }

  getStatus(): z.infer<typeof ibkrStatusSchema> {
    const connected = this.isConnected();
    const healthy = this.isHealthy();
    let message: string | undefined;
    if (!connected) message = this.connectionIssue
      ? `${this.connectionIssue} Retrying.`
      : "Waiting for the TWS API handshake.";
    else if (!healthy) message = "TWS connection is degraded.";
    else if (this.config.tradingMode !== "paper") message = "Set TRADING_MODE=paper to load account data.";
    else if (!this.config.paperAccountId) message = "Confirm the exact paper account ID to load account data.";
    else if (!this.currentAccount) message = "Configured paper account was not found among managed accounts.";
    else if (!this.accountInfo || !this.positionsReady) message = "Waiting for account data from TWS.";
    return {
      message,
      status: healthy ? "healthy" : connected ? "connected" : "disconnected",
      connected,
      healthy,
      managedAccounts: this.managedAccounts,
      currentAccount: this.currentAccount,
      accountInfo: healthy ? this.accountInfo : null,
      accountUnrealizedPnl: healthy ? this.accountUnrealizedPnl : null,
      accountRealizedPnl: healthy ? this.accountRealizedPnl : null,
      accountUpdatedAt: healthy ? this.accountUpdatedAt : null,
      positions: healthy && this.positionsReady ? [...this.positions.values()].map((position) => ({
        ...position,
        unrealizedPnl: this.positionPnl.get(position.contractId)?.unrealizedPnl ?? null,
        realizedPnl: this.positionPnl.get(position.contractId)?.realizedPnl ?? null,
      })) : null,
      marketData: this.market?.diagnostics() ?? diagnosticStocks.map(({ symbol }) => ({
        symbol, feed: "unavailable", marketTime: null, receivedAt: null, warning: null,
      })),
      diagnostics: {
        localPaperEndpoint: this.localPaperEndpoint(),
        paperAccountMatched: Boolean(connected && this.currentAccount),
        ordersEnabled: false,
      },
      lastHeartbeat: this.lastHeartbeat?.toISOString() ?? null,
      timestamp: new Date().toISOString(),
    };
  }
}

let instance: IBKRConnection | null = null;

export function initializeIBKRConnection(config: IBKRConnectionConfig): IBKRConnection {
  instance ??= new IBKRConnection(config);
  return instance;
}

export function getIBKRConnection(): IBKRConnection | null {
  return instance;
}

export async function resetIBKRConnection(): Promise<void> {
  const connection = instance;
  instance = null;
  await connection?.disconnect();
}
