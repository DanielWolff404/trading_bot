import { HistoryError } from "../lib/ibkr/history-error";
import { createServer, type Server } from "node:http";
import { marketSocket } from "../lib/ibkr/market-ipc";
import { marketRequest } from "../lib/ibkr/market-types";
import { mkdir, rename, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { loadEnvConfig } from "@next/env";
import { configManager } from "../config";
import {
  initializeIBKRConnection,
  getIBKRConnection,
  resetIBKRConnection,
  workerStatusDirectory,
  workerStatusPath,
} from "../lib/ibkr/connection";
import { getLogger } from "../lib/logger";

const logger = getLogger("IBKRWorker");
const connectionWarningIntervalMs = 60_000;

export class IBKRWorkerProcess {
  private running = false;
  private marketServer: Server | null = null;
  private timer: NodeJS.Timeout | null = null;
  private currentCheck: Promise<void> | null = null;
  private lastConnectionWarning: { message: string; timestamp: number } | null = null;

  async start(): Promise<void> {
    if (this.running) return;
    await mkdir(workerStatusDirectory, { recursive: true, mode: 0o700 });
    await this.startMarketServer();
    initializeIBKRConnection(configManager.getIbkrConfig());
    this.running = true;
    this.checkStatus();
  }

  private async startMarketServer() {
    // The socket lives inside the worker's owner-only status directory.
    const server = createServer({ requestTimeout: 15_000 }, async (request, response) => {
      response.setHeader("Content-Type", "application/json");
      try {
        const size = Number(request.headers["content-length"]);
        if (request.method !== "POST" || !Number.isInteger(size) || size < 1 || size > 2048) {
          response.statusCode = 400;
          response.end(JSON.stringify({ message: "Invalid market request." }));
          return;
        }
        let body = "";
        for await (const chunk of request) body += chunk.toString();
        const parsed = marketRequest.safeParse(JSON.parse(body));
        if (!parsed.success) {
          response.statusCode = 400;
          response.end(JSON.stringify({ message: "Invalid market request." }));
          return;
        }
        const connection = getIBKRConnection();
        if (!connection) throw new Error("IBKR worker is unavailable.");
        response.end(JSON.stringify(await connection.marketRequest(parsed.data)));
      } catch (error) {
        response.statusCode = 503;
        response.end(JSON.stringify({
          message: error instanceof Error ? error.message : "IBKR request failed.",
          history: error instanceof HistoryError
            ? { code: error.code, requestId: error.requestId, detail: error.detail }
            : undefined,
        }));
      }
    });
    // Node unlinks its Unix socket during a clean shutdown.
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(marketSocket, () => {
        server.off("error", reject);
        resolve();
      });
    });
    this.marketServer = server;
  }

  private checkStatus(): void {
    if (!this.running) return;
    this.currentCheck = this.refreshStatus().catch((err: unknown) => {
      logger.error({ err }, "Failed to refresh IBKR status");
    }).finally(() => {
      this.currentCheck = null;
      if (this.running) this.timer = setTimeout(() => this.checkStatus(), 5_000);
    });
  }

  private async refreshStatus(): Promise<void> {
    const connection = getIBKRConnection();
    if (!connection) return;

    if (!connection.isConnected() || !connection.hasFreshHeartbeat()) {
      await connection.disconnect();
      if (!this.running) return;

      await this.publishStatus(connection);
      if (!this.running) return;

      try {
        await connection.connect();
        this.lastConnectionWarning = null;
        logger.info("Connected to the TWS API with order execution disabled");
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown connection error";
        const timestamp = Date.now();
        const previous = this.lastConnectionWarning;
        if (this.running && (previous?.message !== message ||
          timestamp - previous.timestamp >= connectionWarningIntervalMs)) {
          logger.warn({ reason: message }, "IBKR connection unavailable; will retry");
          this.lastConnectionWarning = { message, timestamp };
        }
      }
    }

    if (this.running) await this.publishStatus(connection);
  }

  private async publishStatus(connection: NonNullable<ReturnType<typeof getIBKRConnection>>): Promise<void> {
    const temporaryPath = `${workerStatusPath}.${process.pid}.tmp`;
    try {
      await writeFile(temporaryPath, JSON.stringify(connection.getStatus()), { mode: 0o600 });
      await rename(temporaryPath, workerStatusPath);
    } finally {
      await unlink(temporaryPath).catch(() => undefined);
    }
  }

  async stop(): Promise<void> {
    if (!this.running) return;
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await resetIBKRConnection();
    await this.currentCheck;
    const server = this.marketServer;
    this.marketServer = null;
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    await unlink(workerStatusPath).catch(() => undefined);
  }

  isRunning(): boolean {
    return this.running;
  }
}

if (require.main === module) {
  loadEnvConfig(resolve(__dirname, "../.."), process.env.NODE_ENV !== "production", {
    info: () => undefined,
    error: () => logger.error("Failed to load project environment"),
  });
  const worker = new IBKRWorkerProcess();
  const startup = worker.start();
  startup.catch((err: unknown) => {
    logger.error({ err }, "Failed to start IBKR worker");
    process.exitCode = 1;
  });

  const shutdown = () => {
    void startup.then(() => worker.stop()).catch(() => {
      process.exitCode = 1;
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}
