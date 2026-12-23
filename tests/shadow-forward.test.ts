import { collect } from "../src/workers/shadow";
import { fromMarketWorker } from "../src/lib/ibkr/market-ipc";
import { emptyQuote, type MarketRequest } from "../src/lib/ibkr/market-types";
import { portfolio, step } from "../src/lib/shadow/engine";
jest.mock("../src/lib/ibkr/market-ipc", () => ({
  fromMarketWorker: jest.fn(),
}));
jest.mock("node:timers/promises", () => ({
  setTimeout: async () => undefined,
}));
afterEach(() => jest.restoreAllMocks());
test("mock IPC verifies session, paired history, real-time feed and delayed rejection", async () => {
  const now = Date.parse("2026-04-06T15:00:15Z");
  jest.spyOn(Date, "now").mockReturnValue(now);
  const read = fromMarketWorker as jest.Mock;
  read.mockImplementation(async (req: MarketRequest) => {
    if (req.kind === "strategySchedule")
      return {
        timeZone: "US/Eastern",
        sessions: [
          {
            refDate: "20260406",
            startDateTime: "20260406-09:30:00",
            endDateTime: "20260406-13:00:00",
          },
        ],
      };
    if (req.kind === "quote")
      return {
        ...emptyQuote(req.stock.symbol === "MSFT" ? "delayed" : "real-time"),
        signal: { time: now - 500, price: 103, volume: 50 },
      };
    if (req.kind === "strategyHistory")
      return Array.from({ length: 21 }, (_, i) => ({
        time: new Date(now - 15000 - (21 - i) * 60000).toISOString(),
        volume: 20,
        ...(i === 20
          ? { open: 102, high: 104, low: 102, close: 103 }
          : { open: 100, high: 101, low: 99, close: 100 }),
      }));
    throw Error("Unexpected request");
  });
  const { frame, blocked } = await collect();
  expect(blocked).toBeUndefined();
  const rows = step(portfolio(), now, frame, "test");
  expect(rows.find((x) => x.symbol === "SPY")?.action).toBe("BUY");
  expect(rows.find((x) => x.symbol === "MSFT")).toMatchObject({
    action: "HOLD",
    reason: "delayed feed",
  });
  expect(
    read.mock.calls.every(([req]) =>
      ["strategySchedule", "strategyHistory", "quote"].includes(req.kind),
    ),
  ).toBe(true);
  jest.spyOn(Date, "now").mockReturnValue(Date.parse("2026-04-06T17:01:00Z"));
  expect((await collect()).blocked).toMatch(/closed/);
});
test("short session final minute uses verified closing history without new entries", async () => {
  const end = Date.parse("2026-04-06T17:00:00Z");
  jest.spyOn(Date, "now").mockReturnValue(end + 15000);
  const read = fromMarketWorker as jest.Mock;
  const last = {
    time: new Date(end - 60000).toISOString(),
    open: 100,
    high: 101,
    low: 98,
    close: 99,
    volume: 22,
  };
  read.mockImplementation(async (req: MarketRequest) => {
    if (req.kind === "strategySchedule")
      return {
        timeZone: "US/Eastern",
        sessions: [
          {
            refDate: "20260406",
            startDateTime: "20260406-09:30:00",
            endDateTime: "20260406-13:00:00",
          },
        ],
      };
    if (req.kind === "quote")
      return {
        ...emptyQuote(req.stock.symbol === "SPY" ? "real-time" : "delayed"),
        signal: { time: end - 200, price: 99, volume: 22 },
      };
    if (req.kind === "strategyHistory") return [last];
    throw Error("Unexpected request");
  });
  const result = await collect(["SPY", "QQQ"]);
  expect(result.frame).toEqual({});
  expect(result.blocked).toMatch(/unavailable/);
  expect(result).toHaveProperty("final", { SPY: last });
});
