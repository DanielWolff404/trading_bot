import { loadEnvConfig } from "@next/env";
import { setTimeout as delay } from "node:timers/promises";
import { symbols, universe } from "../lib/research/v2-data";
import {
  step,
  liveSample,
  settleBars,
  type ClosedBars,
  type Frame,
  type SymbolName,
} from "../lib/shadow/engine";
import { restore, commit } from "../lib/shadow/store";
import {
  freshSignal,
  type HistoricalSchedule,
  type Candle,
} from "../lib/ibkr/market-types";
loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
const ny = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/New_York",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
const stocks = symbols.map((symbol) => ({
  symbol,
  conId: universe[symbol],
  currency: "USD",
  exchange: symbol === "SPY" ? "ARCA" : "NASDAQ",
}));
let schedule: HistoricalSchedule | undefined;
export async function collect(held: SymbolName[] = []) {
  const frame: Frame = {};
  const start = Date.now(),
    clock = ny.format(start),
    date = new Date(start).toISOString().slice(0, 10).replace(/-/g, "");
  if (
    [0, 6].includes(new Date(start).getUTCDay()) ||
    clock < "09:30:00" ||
    clock >= "16:01:00"
  )
    return { frame, blocked: "US regular session closed" };
  const { fromMarketWorker: read } = await import("../lib/ibkr/market-ipc");
  if (!schedule?.sessions.some((s) => s.refDate === date))
    schedule = await read({
      kind: "strategySchedule",
      stock: stocks[0],
      timeframe: "1m",
    });
  const session = schedule.sessions.find((s) => s.refDate === date);
  if (
    !session ||
    !["US/Eastern", "America/New_York", "EST5EDT"].includes(
      schedule.timeZone,
    ) ||
    session.startDateTime !== date + "-09:30:00" ||
    ![date + "-13:00:00", date + "-16:00:00"].includes(session.endDateTime)
  )
    return { frame, blocked: "Regular session unverified" };
  const close = session.endDateTime.slice(-8);
  if (clock.slice(0, 5) === close.slice(0, 5) && held.length) {
    // Read only the completed regular-session candle. Never create an after-hours signal.
    const end = Math.floor(start / 60000) * 60000;
    const final: ClosedBars = {};
    for (const stock of stocks.filter((x) => held.includes(x.symbol))) {
      try {
        const bars = await read({
          kind: "strategyHistory",
          stock,
          timeframe: "1m",
        });
        await delay(650);
        const quote = await read({ kind: "quote", stock });
        const signal = freshSignal(quote, Date.now());
        const bar = bars.find((x) => Date.parse(x.time) === end - 60000);
        if (bar && signal && signal.time >= end - 60000 && signal.time < end)
          final[stock.symbol] = bar;
      } catch {
        /* An unverified close cannot generate a fill. */
      }
    }
    const blocked =
      Object.keys(final).length === held.length
        ? "US regular session closed"
        : "Final bar or fresh closing trade unavailable";
    return { frame, blocked, final };
  }
  if (clock >= close) return { frame, blocked: "US regular session closed" };
  const histories = new Map<string, Candle[]>();
  for (const stock of stocks) {
    try {
      const quote = await read({ kind: "quote", stock });
      if (quote.feed === "real-time" && quote.warning === null) {
        histories.set(
          stock.symbol,
          await read({ kind: "strategyHistory", stock, timeframe: "1m" }),
        );
        await delay(650);
      }
    } catch {
      /* Missing history is rejected by the engine. */
    }
  }
  const quotes = await Promise.all(
    stocks.map((stock) => read({ kind: "quote", stock }).catch(() => null)),
  );
  const now = Date.now();
  if (
    ny.format(now) >= close ||
    Math.floor(now / 60000) !== Math.floor(start / 60000)
  )
    return { frame, blocked: "Session or minute changed during collection" };
  stocks.forEach(({ symbol }, i) => {
    const quote = quotes[i];
    if (quote)
      frame[symbol] = liveSample(histories.get(symbol) ?? [], quote, now);
  });
  return { frame, blocked: undefined };
}
async function tick() {
  const state = restore();
  let final: ClosedBars | undefined;
  let frame: Frame = {},
    blocked: string | undefined;
  try {
    const { db } = await import("../lib/learning/db");
    const risk = await db.researchRisk.findUniqueOrThrow({ where: { id: 1 } });
    if (
      process.env.TRADING_MODE !== "paper" ||
      process.env.ENABLE_ORDERS !== "false" ||
      (risk.settings as { killed?: boolean }).killed !== true
    )
      blocked = "Paper safety settings unverified";
    else {
      const result = await collect(state.book.positions.map((p) => p.symbol));
      frame = result.frame;
      blocked = result.blocked;
      if ("final" in result) final = result.final;
    }
  } catch {
    blocked = "IBKR, session schedule or safety check unavailable";
  }
  const now = Date.now();
  if (state.book.day !== new Date(now).toISOString().slice(0, 10))
    state.log = [];
  const rows = step(
    state.book,
    now,
    frame,
    blocked ?? "US session open · IBKR",
    blocked,
    false,
    true,
  );
  if (rows.length) {
    if (final) {
      for (const exit of settleBars(state.book, final, now)) {
        const index = rows.findIndex((x) => x.symbol === exit.symbol);
        rows[index] = exit;
      }
    }
    state.log.push(...rows);
    commit(state);
  }
}
async function run() {
  do {
    // A monitor attached to an already-running launcher retires with it.
    if (process.env.SHADOW_LAUNCHER_PID) {
      try {
        process.kill(Number(process.env.SHADOW_LAUNCHER_PID), 0);
      } catch {
        break;
      }
    }
    await tick();
    if (process.argv.includes("--once")) break;
    await delay((15000 - (Date.now() % 60000) + 60000) % 60000 || 60000);
  } while (true);
}
if (require.main === module)
  run().catch(() => {
    console.error("Shadow ledger unavailable. Simulation stopped.");
    process.exitCode = 1;
  });
