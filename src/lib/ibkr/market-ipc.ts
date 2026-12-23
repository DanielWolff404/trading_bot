import { HistoryError } from "./history-error";
import { request } from "node:http";
import { join } from "node:path";
import { workerStatusDirectory } from "./connection";
import type { Candle, Fill, HistoricalSchedule, MarketRequest, Quote, Stock } from "./market-types";

export const marketSocket = join(workerStatusDirectory, "m.sock");

type MarketResult<T extends MarketRequest> = T extends { kind: "quote" } ? Quote :
  T extends { kind: "history" | "strategyHistory" } ? Candle[] : T extends { kind: "strategySchedule" } ? HistoricalSchedule : T extends { kind: "fills" } ? Fill[] : Stock[];

export function fromMarketWorker<T extends MarketRequest>(input: T): Promise<MarketResult<T>> {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(input);
    const client = request({
      socketPath: marketSocket,
      path: "/",
      method: "POST",
      headers: { "Content-Length": Buffer.byteLength(body) },
    }, (response) => {
      response.setEncoding("utf8");
      let raw = "";
      response.on("data", (chunk: string) => { raw += chunk; });
      response.on("error", reject);
      response.on("end", () => {
        try {
          const result = JSON.parse(raw);
          if (response.statusCode !== 200) {
            const h = result.history;
            reject(h && Number.isInteger(h.code) && Number.isInteger(h.requestId) && typeof h.detail === "string"
              ? new HistoryError(h.code, h.requestId, h.detail)
              : new Error(result.message));
          }
          else resolve(result);
        } catch (error) {
          reject(error);
        }
      });
    });
    client.setTimeout(12_000, () => client.destroy(new Error("IBKR worker request timed out.")));
    client.on("error", (error: NodeJS.ErrnoException) => {
      reject(["ENOENT", "ECONNREFUSED", "ECONNRESET"].includes(error.code ?? "")
        ? new Error("IBKR market worker is unavailable.") : error);
    });
    client.end(body);
  });
}
