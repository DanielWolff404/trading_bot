import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  symbols,
  validateMinutes,
  universe,
} from "../src/lib/research/v2-data";
import {
  portfolio,
  step,
  settleBars,
  type Frame,
} from "../src/lib/shadow/engine";
import type { Candle, HistoricalSession } from "../src/lib/ibkr/market-types";
const dir = ".local/shadow/";
mkdirSync(dir, { recursive: true });
const book = portfolio(),
  log = [];
const load = (key: string) =>
  JSON.parse(readFileSync(".local/ghost-v2/" + key + ".json", "utf8"));
for (const date of [
  "20260406",
  "20260407",
  "20260408",
  "20260409",
  "20260410",
]) {
  const series = symbols.map((symbol) => {
    const packet = load(symbol + "-" + date);
    assert.equal(packet.request.stock.conId, universe[symbol]);
    const session = load(symbol + "-schedule").data.sessions.find(
      (x: HistoricalSession) => x.refDate === date,
    );
    const bars: Candle[] = packet.data;
    validateMinutes(session, bars, Date.now());
    return { symbol, bars };
  });
  for (let i = 0; i < series[0].bars.length; i++) {
    const time = Date.parse(series[0].bars[i].time);
    const frame: Frame = {};
    for (const { symbol, bars } of series) {
      assert.equal(Date.parse(bars[i].time), time);
      frame[symbol] = {
        bars: bars.slice(Math.max(0, i - 21), i),
        price: bars[i].open,
      };
    }
    log.push(...step(book, time, frame, "Historical replay", undefined, true));
    log.push(
      ...settleBars(
        book,
        Object.fromEntries(series.map(({ symbol, bars }) => [symbol, bars[i]])),
        time + 60000,
        process.argv.includes("--flat"),
      ),
    );
    assert(book.cash >= 0 && book.positions.length <= 3);
  }
}
writeFileSync(
  dir + "replay.ndjson",
  log.map((x) => JSON.stringify(x)).join("\n") + "\n",
);
writeFileSync(dir + "replay.json", JSON.stringify(book));
console.log({
  decisions: log.length,
  trades: book.trades.length,
  cash: book.cash,
  equity: book.equity,
  positions: book.positions.length,
  exits: book.trades.filter((x) => x.action === "SELL").map((x) => x.reason),
});
