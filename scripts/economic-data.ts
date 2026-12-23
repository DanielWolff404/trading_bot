import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  symbols,
  universe,
  validateMinutes,
} from "../src/lib/research/v2-data";
import type { Candle, HistoricalSession } from "../src/lib/ibkr/market-types";

const hash = createHash("sha256");
function load(key: string) {
  const data = readFileSync(".local/ghost-v2/" + key + ".json", "utf8");

  hash.update(data);
  return JSON.parse(data);
}
const stocks = symbols.map((symbol) => ({
  symbol,
  conId: universe[symbol],
  currency: "USD",
  exchange: symbol === "SPY" ? "ARCA" : "NASDAQ",
}));
export let sessions: HistoricalSession[] = [];
for (const stock of stocks) {
  const packet = load(stock.symbol + "-schedule");
  assert.deepEqual(packet.request, {
    kind: "strategySchedule",
    stock,
    timeframe: "1d",
  });
  assert(["US/Eastern", "America/New_York"].includes(packet.data.timeZone));
  const days: HistoricalSession[] = packet.data.sessions.filter(
    (s: HistoricalSession) =>
      s.refDate >= "20260406" && s.refDate <= "20261218",
  );
  assert(
    days.length === 180 &&
      days.every(
        (s, i) =>
          /^2026\d{4}$/.test(s.refDate) &&
          (!i || s.refDate > days[i - 1].refDate),
      ),
  );
  if (sessions.length) assert.deepEqual(days, sessions);
  sessions = days;
}

export function archive() {
  const result = sessions.map((session) => {
    const date = session.refDate;
    const series = stocks.map((stock) => {
      const data = load(stock.symbol + "-" + date);
      assert.deepEqual(data.request, {
        kind: "strategyHistory",
        stock,
        timeframe: "1m",
        end:
          date.slice(0, 4) +
          "-" +
          date.slice(4, 6) +
          "-" +
          date.slice(6) +
          "T23:00:00.000Z",
      });
      const bars: Candle[] = data.data;
      validateMinutes(session, bars, Date.UTC(2026, 11, 19));
      return {
        symbol: stock.symbol,
        bars,
      };
    });
    const n = series[0].bars.length;

    for (const item of series)
      assert(
        item.bars.length === n &&
          item.bars.every((v, i) => v.time === series[0].bars[i].time),
      );
    return { date, series, n };
  });
  assert.equal(
    hash.digest("hex"),
    "d0611275446d1673a59e98c060eb095460a09e994822ca8c6f8d92550378e808",
  );
  return result;
}
