import { HistoryError } from "./history-error";
import type { EventEmitter } from "node:events";
import { BarSizeSetting, EventName, IBApi, MarketDataType, SecType, WhatToShow } from "@stoqey/ib";
import { diagnosticStocks, emptyQuote, freshSignal, stockSchema, type Candle, type Feed, type Fill, type HistoricalSchedule, type MarketRequest, type Quote, type Stock } from "./market-types";

const feeds: Record<number, Feed> = { 1: "real-time", 2: "frozen", 3: "delayed", 4: "delayed-frozen" };
const periods = {
  "1D": ["1 D", BarSizeSetting.MINUTES_FIVE],
  "1M": ["1 M", BarSizeSetting.DAYS_ONE],
  "1Y": ["1 Y", BarSizeSetting.DAYS_ONE],
} as const;
const strategyPeriods = {
  "1m": ["1 D", BarSizeSetting.MINUTES_ONE],
  "5m": ["1 W", BarSizeSetting.MINUTES_FIVE],
  "15m": ["1 W", BarSizeSetting.MINUTES_FIFTEEN],
  "1h": ["1 M", BarSizeSetting.HOURS_ONE],
  "4h": ["3 M", BarSizeSetting.HOURS_FOUR],
  "1d": ["1 Y", BarSizeSetting.DAYS_ONE],
} as const;
const asContract = (stock: Stock) => ({
  conId: stock.conId, secType: SecType.STK, exchange: "SMART", currency: stock.currency,
});
const positivePrice = (value: number) => Number.isFinite(value) && value > 0 && value < Number.MAX_VALUE;
const validVolume = (value: number) => Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
const validTime = (value: number) => Number.isSafeInteger(value) && value > 0 && value <= 8.64e15;

interface QuoteSubscription {
  id: number;
  stock: Stock;
  used: number;
  quote: Quote;
  requested: MarketDataType;
}

const delayedFallbackCodes = new Set([354, 10089, 10167, 10186, 2186]);

export class IBKRMarket {
  private id = 100;
  private quotes = new Map<number, QuoteSubscription>();
  private byId = new Map<number, QuoteSubscription>();
  private pending = new Map<number, { fail: (message: string | HistoryError) => void; bar?: (bar: Candle | null) => void; stocks?: (stocks: Stock[]) => void; fill?: (fill: Fill | null) => void; schedule?: (result: HistoricalSchedule) => void }>();
  private cache = new Map<string, { until: number; result: Promise<Candle[] | Stock[] | Fill[] | HistoricalSchedule> }>();
  private nextSearch = 0;
  private nextHistory = 0;
  private sweep = setInterval(() => this.expireQuotes(), 15_000);

  constructor(private readonly api: IBApi, private readonly verifiedAccount: () => string | null) {
    api.on(EventName.marketDataType, (id, type) => {
      const quote = this.byId.get(id)?.quote;
      const feed = feeds[type] ?? "unavailable";
      if (quote && quote.feed !== feed) {
        const warning = feed === "real-time" && quote.warning !== 10090 ? null : quote.warning;
        Object.assign(quote, emptyQuote(feed, warning));
      }
    });
    api.on(EventName.error, (error, code, id) => {
      const entry = this.byId.get(id);
      if (entry && delayedFallbackCodes.has(code) && entry.requested === MarketDataType.REALTIME) {
        this.byId.delete(id);
        this.api.cancelMktData(id);
        entry.id = this.id++;
        entry.quote = emptyQuote("unavailable", code);
        this.subscribe(entry, MarketDataType.DELAYED);
      } else if (entry && code === 10090) {
        entry.quote.warning = code;
        entry.quote.signal = null;
      } else if (entry && (delayedFallbackCodes.has(code) || [200, 10197].includes(code))) {
        if ([10167, 2186].includes(code)) {
          if (entry.quote.feed === "real-time") entry.quote = emptyQuote();
          entry.quote.warning = code;
        } else {
          Object.assign(entry.quote, emptyQuote("unavailable", code));
        }
      }
      if ([162, 165, 166, 200, 321, 322, 354, 420, 10186, 10197].includes(code)) {
        const pending = this.pending.get(id);
        if (pending) {
          const message = new HistoryError(code, id, error.message);
          pending.fail(pending.bar || pending.schedule ? message : message.message);
        }
      }
    });
    api.on(EventName.tickPrice, (id, tick, price) => {
      const quote = this.byId.get(id)?.quote;
      if (!quote || price === undefined || !positivePrice(price)) return;
      if (tick === 68 && quote.feed === "unavailable") quote.feed = "delayed";
      if (tick === 68 ? !quote.feed.startsWith("delayed") :
        tick !== 4 || !["real-time", "frozen"].includes(quote.feed)) return;
      if (price !== quote.price) quote.marketTime = null;
      quote.price = price;
      quote.receivedAt = Date.now();
    });
    api.on(EventName.tickSize, (id, tick, size) => {
      const quote = this.byId.get(id)?.quote;
      if (!quote || size === undefined || !validVolume(size)) return;
      if (tick === 74 && quote.feed === "unavailable") quote.feed = "delayed";
      if (tick === 74 ? quote.feed.startsWith("delayed") : tick === 8 && ["real-time", "frozen"].includes(quote.feed)) {
        quote.volume = size;
      }
    });
    api.on(EventName.tickString, (id, tick, value) => {
      const quote = this.byId.get(id)?.quote;
      if (!quote) return;
      if ((tick === 88 && quote.feed.startsWith("delayed")) || (tick === 45 && quote.feed === "real-time")) {
        const time = Number(value) * 1000;
        if (validTime(time)) quote.marketTime = time;
      }
      // RT Trade Volume includes price, execution time and cumulative volume in one broker event.
      if (tick === 77 && quote.feed === "real-time" && quote.warning === null) {
        const [price, , time, volume] = value.split(";").map((part) => part.trim() ? Number(part) : NaN);
        if (!positivePrice(price) || !validTime(time) || !validVolume(volume) ||
          time < (quote.signal?.time ?? 0)) return;
        quote.signal = { price, time, volume };
        quote.price = price;
        quote.volume = volume;
        quote.marketTime = time;
        quote.receivedAt = Date.now();
      }
    });
    api.on(EventName.symbolSamples, (id, results) => {
      const stocks: Stock[] = [];
      for (const { contract } of results) {
        if (contract?.secType !== SecType.STK) continue;
        const parsed = stockSchema.safeParse({
          conId: contract.conId, symbol: contract.symbol, currency: contract.currency,
          exchange: contract.primaryExch || contract.exchange || "", name: contract.description || undefined,
        });
        if (parsed.success) stocks.push(parsed.data);
      }
      this.pending.get(id)?.stocks?.(stocks);
    });
    api.on(EventName.execDetails, (id, contract, fill) => {
      const account = this.verifiedAccount();
      if (!account || fill.acctNumber !== account || !fill.execId || !fill.time ||
          fill.price === undefined || !positivePrice(fill.price) ||
          fill.shares === undefined || !validVolume(fill.shares) || fill.shares === 0) return;
      this.pending.get(id)?.fill?.({
        id: fill.execId, time: fill.time, symbol: contract.localSymbol || contract.symbol || "",
        side: fill.side === "BOT" ? "Buy" : fill.side === "SLD" ? "Sell" : fill.side || "—",
        quantity: fill.shares, price: fill.price, currency: contract.currency || "",
      });
    });
    api.on(EventName.execDetailsEnd, (id) => this.pending.get(id)?.fill?.(null));
    // The adapter emits this event, but does not declare its listener overload.
    const scheduleEvents = api as unknown as Pick<EventEmitter, "on">;
    scheduleEvents.on(EventName.historicalSchedule, (id: number, _start: string, _end: string,
      timeZone: string, sessions: HistoricalSchedule["sessions"]) => {
      this.pending.get(id)?.schedule?.({ timeZone, sessions });
    });
    api.on(EventName.historicalData, (id, time, open, high, low, close, volume) => {
      const request = this.pending.get(id);
      if (!request?.bar) return;
      if (time.startsWith("finished")) return request.bar(null);
      if (![open, high, low, close].every(positivePrice) || high < Math.max(open, close) || low > Math.min(open, close)) return;
      const epoch = Number(time) * 1000;
      const date = /^\d{8}$/.test(time) ? `${time.slice(0, 4)}-${time.slice(4, 6)}-${time.slice(6)}` :
        validTime(epoch) ? new Date(epoch).toISOString() : "";
      if (date) request.bar({ time: date, open, high, low, close, volume: validVolume(volume) ? volume : null });
    });
  }

  private subscribe(entry: QuoteSubscription, type: MarketDataType) {
    entry.requested = type;
    this.byId.set(entry.id, entry);
    this.api.reqMarketDataType(type);
    this.api.reqMktData(entry.id, asContract(entry.stock), type === MarketDataType.REALTIME ? "375" : "", false, false);
  }

  private quote(stock: Stock): Quote {
    let entry = this.quotes.get(stock.conId);
    if (!entry) {
      this.expireQuotes();
      if (this.quotes.size >= 24) throw new Error("Quote limit reached. Wait for inactive quotes to expire.");
      entry = { id: this.id++, stock, used: Date.now(), quote: emptyQuote(), requested: MarketDataType.REALTIME };
      this.quotes.set(stock.conId, entry);
      this.subscribe(entry, MarketDataType.REALTIME);
    }
    entry.used = Date.now();
    return { ...entry.quote, signal: freshSignal(entry.quote) };
  }

  diagnostics() {
    return diagnosticStocks.map((stock) => {
      const { feed, marketTime, receivedAt, warning } = this.verifiedAccount() ? this.quote(stock) : emptyQuote();
      return { symbol: stock.symbol, feed, marketTime, receivedAt, warning };
    });
  }

  private expireQuotes() {
    for (const [conId, entry] of this.quotes) {
      if (Date.now() - entry.used < 60_000) continue;
      this.quotes.delete(conId);
      this.byId.delete(entry.id);
      if (this.api.isConnected) this.api.cancelMktData(entry.id);
    }
  }

  clear() {
    for (const { id } of this.quotes.values()) {
      if (this.api.isConnected) this.api.cancelMktData(id);
    }
    this.quotes.clear();
    this.byId.clear();
    for (const request of this.pending.values()) request.fail("The TWS connection or account verification changed.");
    this.cache.clear();
  }

  close() {
    clearInterval(this.sweep);
    this.clear();
  }

  private historicalRequests: number[] = [];
  private historicalRetryAt = new Map<string, number>();

  async request(request: MarketRequest) {
    const account = this.verifiedAccount();
    if (!account) throw new Error("Market data requires a healthy TWS connection and a verified paper account.");
    if (request.kind === "quote") return this.quote(request.stock);

    const searching = request.kind === "search";
    const historical = request.kind === "history" || request.kind === "strategyHistory" || request.kind === "strategySchedule";
    const definition = historical ? (() => {
      const [duration, size] = request.kind === "history" ? periods[request.range] : strategyPeriods[request.timeframe];
      const end = request.kind !== "history" && request.end
        ? request.end.replace(/-/g, "").replace("T", "-").slice(0, 17) : undefined;
      const schedule = request.kind === "strategySchedule";
      return { duration, end, size: schedule ? BarSizeSetting.DAYS_ONE : size,
        data: schedule ? WhatToShow.SCHEDULE : WhatToShow.TRADES };
    })() : null;
    const key = searching ? `search:${request.text.toUpperCase()}` : request.kind === "fills" ? "fills" :
      `history:${request.stock.conId}:${request.stock.currency}:${JSON.stringify(definition)}`;
    const now = Date.now();
    const cached = this.cache.get(key);
    if (cached && cached.until > now) return cached.result;
    if (this.pending.size >= 8 || now < (searching ? this.nextSearch : this.nextHistory)) {
      throw new Error("IBKR request pacing limit. Try again shortly.");
    }
    if (historical) {
      this.historicalRequests = this.historicalRequests.filter((time) => now - time < 600_000);
      for (const [requestKey, retryAt] of this.historicalRetryAt) {
        if (retryAt <= now) this.historicalRetryAt.delete(requestKey);
      }
      if (this.historicalRequests.length >= 60 || this.historicalRetryAt.has(key)) {
        throw new Error("IBKR historical pacing limit reached. Retry after the pacing window.");
      }
      this.historicalRequests.push(now);
      this.historicalRetryAt.set(key, now + 15_000);
    }
    if (searching) this.nextSearch = now + 1000;
    else this.nextHistory = now + 600;

    const id = this.id++;
    const result = new Promise<Candle[] | Stock[] | Fill[] | HistoricalSchedule>((resolve, reject) => {
      const bars = new Map<string, Candle>();
      const fills = new Map<string, Fill>();
      const finish = (data?: Candle[] | Stock[] | Fill[] | HistoricalSchedule, message?: string | HistoryError) => {
        clearTimeout(timeout);
        this.pending.delete(id);
        if (data) resolve(data);
        else reject(message instanceof HistoryError ? message : new Error(message));
      };
      const timeout = setTimeout(() => {
        if (historical && this.api.isConnected) this.api.cancelHistoricalData(id);
        finish(undefined, "IBKR did not return data before the request timed out.");
      }, 10_000);
      this.pending.set(id, {
        fail: (message) => finish(undefined, message),
        stocks: searching ? (stocks) => finish(stocks) : undefined,
        fill: request.kind === "fills" ? (fill) => {
          if (!fill) {
            finish([...fills.values()].sort((a, b) => b.time.localeCompare(a.time)));
            return;
          }
          // TWS increments the suffix when it corrects a fill.
          const key = fill.id.replace(/\.\d+$/, "");
          const existing = fills.get(key);
          if (!existing || fill.id.localeCompare(existing.id, undefined, { numeric: true }) > 0) fills.set(key, fill);
        } : undefined,
        schedule: request.kind === "strategySchedule" ? (schedule) => finish(schedule) : undefined,
        bar: request.kind === "strategySchedule" ? undefined : (bar) => {
          if (bar) bars.set(bar.time, bar);
          else finish([...bars.values()].sort((a, b) => a.time.localeCompare(b.time)));
        },
      });
      if (searching) this.api.reqMatchingSymbols(id, request.text);
      else if (request.kind === "fills") this.api.reqExecutions(id, { acctCode: account });
      else if (definition) {
        const { duration, end, size, data } = definition;
        this.api.reqHistoricalData(id, asContract(request.stock), end, duration, size, data, true, 2, false);
      }
    });
    if (this.cache.size >= 80) {
      const oldest = this.cache.keys().next().value;
      if (oldest) this.cache.delete(oldest);
    }
    this.cache.set(key, { until: now + (searching ? 300_000 : request.kind === "fills" ? 15_000 : request.kind === "strategyHistory" ? 15_000 : 60_000), result });
    void result.catch(() => {
      if (this.cache.get(key)?.result === result) this.cache.delete(key);
    });
    return result;
  }
}
