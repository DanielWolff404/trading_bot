import { EventEmitter } from "node:events";
import { EventName, MarketDataType, type IBApi } from "@stoqey/ib";
import { IBKRMarket } from "../src/lib/ibkr/market";
import { diagnosticStocks, emptyQuote, freshSignal, livePermission, quoteTiming, type Quote } from "../src/lib/ibkr/market-types";

const stock = diagnosticStocks[0];
const request = { kind: "quote", stock } as const;

function setup() {
  const api = Object.assign(new EventEmitter(), {
    isConnected: true,
    reqMarketDataType: jest.fn(),
    reqHistoricalData: jest.fn(),
    cancelHistoricalData: jest.fn(),
    reqMktData: jest.fn(),
    cancelMktData: jest.fn(),
  });
  const market = new IBKRMarket(api as unknown as IBApi, () => "paper-test");
  return { api, market };
}

test("requests live streaming before retrying once with delayed data on entitlement errors", async () => {
  const { api, market } = setup();
  try {
    await market.request(request);
    expect(api.reqMarketDataType).toHaveBeenLastCalledWith(MarketDataType.REALTIME);
    expect(api.reqMktData).toHaveBeenLastCalledWith(100, expect.objectContaining({ conId: stock.conId }), "375", false, false);

    api.emit(EventName.error, new Error("Missing API subscription"), 2186, 100);
    expect(api.cancelMktData).toHaveBeenCalledWith(100);
    expect(api.reqMarketDataType).toHaveBeenLastCalledWith(MarketDataType.DELAYED);
    expect(api.reqMktData).toHaveBeenLastCalledWith(101, expect.objectContaining({ conId: stock.conId }), "", false, false);
    api.emit(EventName.error, new Error("Delayed available"), 10167, 101);
    api.emit(EventName.marketDataType, 101, MarketDataType.DELAYED);
    api.emit(EventName.tickPrice, 101, 68, 123);
    api.emit(EventName.tickString, 101, 88, "1700000000");

    const quote = await market.request(request);
    expect(quote).toMatchObject({ feed: "delayed", price: 123, warning: 10167, marketTime: 1700000000000, signal: null });
    expect(livePermission(quote as Quote)).toBe("Denied");
    expect(api.reqMktData).toHaveBeenCalledTimes(2);
  } finally {
    market.close();
  }
});

test("clears a live trade when TWS changes the feed to frozen", async () => {
  const { api, market } = setup();
  try {
    await market.request(request);
    api.emit(EventName.marketDataType, 100, MarketDataType.REALTIME);
    api.emit(EventName.tickString, 100, 77, `123;1;${Date.now()};20`);
    expect(await market.request(request)).toMatchObject({ feed: "real-time", signal: { price: 123, volume: 20 } });
    api.emit(EventName.marketDataType, 100, MarketDataType.FROZEN);
    api.emit(EventName.tickPrice, 100, 4, 123);
    expect(await market.request(request)).toMatchObject({ feed: "frozen", price: 123, signal: null });
  } finally {
    market.close();
  }
});

test("only an unexpired live trade with full permission can drive a signal", () => {
  const now = 1700000000000;
  const quote = { ...emptyQuote("real-time"), signal: { time: now, price: 123, volume: 20 }, marketTime: now, receivedAt: now };
  expect(freshSignal(quote, now)).toEqual(quote.signal);
  expect(freshSignal(quote, now + 120001)).toBeNull();
  expect(freshSignal({ ...quote, warning: 10090 }, now)).toBeNull();
  expect(freshSignal({ ...quote, feed: "delayed" }, now)).toBeNull();
  expect(quoteTiming(quote, now + 120001)).toMatchObject({ stale: true, feed: "unavailable", ageMs: 120001 });
});

test("requests bounded UTC historical pages and rejects immediate retries after entitlement errors", async () => {
  const { api, market } = setup();
  try {
    const input = { kind: "strategyHistory", stock, timeframe: "1m", end: "2026-01-05T21:15:00.000Z" } as const;
    const history = market.request(input);
    expect(api.reqHistoricalData).toHaveBeenCalledWith(
      100, expect.objectContaining({ conId: stock.conId }), "20260105-21:15:00", "1 D", "1 min", "TRADES", true, 2, false,
    );
    api.emit(EventName.error, new Error("Historical market data permission denied"), 162, 100);
    await expect(history).rejects.toMatchObject({code:162,requestId:100,detail:"Historical market data permission denied"});
    await expect(history).rejects.toThrow("162");
    await expect(market.request(input)).rejects.toThrow("pacing");
    expect(api.reqHistoricalData).toHaveBeenCalledTimes(1);
  } finally {
    market.close();
  }
});

test("late 300 for a rejected live ticker leaves its delayed replacement intact", async () => {
  const { api, market } = setup();
  try {
    await market.request(request);
    api.emit(EventName.error, new Error("Not subscribed"), 354, 100);
    api.emit(EventName.marketDataType, 101, MarketDataType.DELAYED);
    api.emit(EventName.tickPrice, 101, 68, 123);
    api.emit(EventName.error, new Error("Unknown cancelled ticker"), 300, 100);
    expect(await market.request(request)).toMatchObject({
      feed: "delayed", price: 123, warning: 354, signal: null,
    });
    expect(api.reqMktData).toHaveBeenCalledTimes(2);
    expect(api.cancelMktData).toHaveBeenCalledTimes(1);
  } finally {
    market.close();
  }
});
