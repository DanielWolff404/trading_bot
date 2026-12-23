import { evaluate, marketStructure, through } from "../learning/engine";
import { freshSignal, type Candle, type Quote } from "../ibkr/market-types";
import { funding, settlement, rate, type Model } from "./costs";
import { symbols } from "../research/v2-data";

export type SymbolName = (typeof symbols)[number];
export type Sample = { bars: Candle[]; price: number; reason?: string };
export type Frame = Partial<Record<SymbolName, Sample>>;
type Position = {
  symbol: SymbolName;
  quantity: number;
  entry: number;
  cost: number;
  stop: number;
  target: number;
  mark: number;
  risk: number;
  opened: number;
  managedThrough?: number;
};
export type Decision = {
  symbol: SymbolName;
  time: number;
  action: "BUY" | "SELL" | "HOLD";
  reason: string;
  summary: string;
  price?: number;
  quantity?: number;
  net?: number;
  gap?: boolean;
  ambiguous?: boolean;
  risk?: number;
};
export function portfolio(
  model: Model = "original",
  capital = 10000,
  executionScale: 0.5 | 1 | 2 = 1,
) {
  const wallet = funding(model, capital);
  const initial = wallet.dkk + wallet.usd * rate;
  return {
    model,
    wallet,
    cash: initial,
    equity: initial,
    executionScale,
    peak: capital,
    start: capital,
    day: "",
    locked: false,
    last: 0,
    positions: [] as Position[],
    trades: [] as Decision[],
    latest: [] as Decision[],
    status: "Waiting",
  };
}
export type Book = ReturnType<typeof portfolio>;
function credit(b: Book, price: number, n: number) {
  return settlement(b.model, price, n, false, b.executionScale);
}
function post(b: Book, delta: number) {
  if (b.model === "original") b.wallet.dkk += delta;
  else b.wallet.usd += delta / rate;
  b.cash = b.wallet.dkk + b.wallet.usd * rate;
  if (b.wallet.usd < -1e-7 || b.wallet.dkk < -1e-7)
    throw Error("Unfunded virtual settlement");
}
function mark(b: Book) {
  b.equity =
    b.cash +
    b.positions.reduce((sum, p) => sum + credit(b, p.mark, p.quantity), 0);
  b.peak = Math.max(b.peak, b.equity);
  b.locked ||= b.equity <= b.start * 0.99;
}
export function liveSample(bars: Candle[], quote: Quote, now: number): Sample {
  const signal = freshSignal(quote, now);
  const reason =
    quote.feed !== "real-time"
      ? quote.feed + " feed"
      : quote.warning !== null
        ? "IBKR warning " + quote.warning
        : !signal ||
            !Number.isFinite(signal.price) ||
            signal.price <= 0 ||
            signal.time < Math.floor(now / 60000) * 60000
          ? "Stale or unavailable real-time trade"
          : undefined;
  return { bars, price: signal?.price ?? 0, reason };
}
function valid(bars: Candle[], cut: number) {
  return (
    bars.length === 21 &&
    bars.every(
      (v, i) =>
        Date.parse(v.time) === cut - (21 - i) * 60000 &&
        v.time.slice(0, 10) === new Date(cut).toISOString().slice(0, 10) &&
        [v.low, v.high, v.open, v.close].every(
          (n) => Number.isFinite(n) && n > 0,
        ) &&
        v.volume !== null &&
        Number.isFinite(v.volume) &&
        v.volume >= 0 &&
        v.low <= Math.min(v.open, v.close) &&
        v.high >= Math.max(v.open, v.close),
    )
  );
}

type Boundary = {
  price: number;
  reason: string;
  gap?: boolean;
  ambiguous?: boolean;
};
function atOpen(p: Position, price: number): Boundary | undefined {
  if (price <= p.stop)
    return { price, reason: "Protective stop", gap: price < p.stop };
  if (price >= p.target)
    return { price, reason: "Profit target", gap: price > p.target };
}
function sell(
  b: Book,
  p: Position,
  time: number,
  exit: Boundary,
  summary = "",
): Decision {
  const proceeds = credit(b, exit.price, p.quantity);
  post(b, proceeds);
  b.positions = b.positions.filter((x) => x !== p);
  return {
    symbol: p.symbol,
    time,
    action: "SELL",
    summary,
    ...exit,
    quantity: p.quantity,
    net: proceeds - p.cost,
    risk: p.risk,
  };
}
export type ClosedBars = Partial<Record<SymbolName, Candle>>;
// Called only after the observation period. Never feed these extremes to entry logic.
export function settleBars(
  b: Book,
  bars: ClosedBars,
  asOf: number,
  closeSession = false,
) {
  const exits: Decision[] = [];
  for (const p of [...b.positions]) {
    const bar = bars[p.symbol];
    if (!bar) continue;
    const start = Date.parse(bar.time),
      end = start + 60000;
    if (
      !Number.isFinite(start) ||
      end <= p.opened ||
      end > asOf ||
      end <= (p.managedThrough ?? 0) ||
      ![bar.open, bar.low, bar.high, bar.close].every(
        (n) => Number.isFinite(n) && n > 0,
      ) ||
      bar.low > Math.min(bar.open, bar.close) ||
      bar.high < Math.max(bar.open, bar.close)
    )
      continue;
    p.managedThrough = end;
    // A real-time sample may enter partway through a bar. Its earlier high
    // and low are unknowable at entry. Only the subsequent close is usable.
    const partial = start < p.opened;
    const opening = partial ? undefined : atOpen(p, bar.open);
    const exit =
      opening ??
      ((partial ? bar.close : bar.low) <= p.stop
        ? {
            price: partial ? bar.close : p.stop,
            reason: "Protective stop",
            ambiguous: !partial && bar.high >= p.target,
          }
        : (partial ? bar.close : bar.high) >= p.target
          ? { price: p.target, reason: "Profit target" }
          : closeSession
            ? { price: bar.close, reason: "Scheduled session close" }
            : undefined);
    if (exit) exits.push(sell(b, p, opening ? start : end, exit));
    else p.mark = bar.close;
  }
  mark(b);
  b.trades.push(...exits);
  return exits;
}
function size(b: Book, price: number, stop: number, target: number) {
  if (b.positions.length >= 3) return "Maximum open positions reached";
  const reserved = b.positions.reduce(
    (sum, p) =>
      sum +
      Math.max(
        0,
        credit(b, p.mark, p.quantity) - credit(b, p.stop, p.quantity),
      ),
    0,
  );
  const available = b.model === "original" ? b.wallet.dkk : b.wallet.usd * rate;
  const budget = Math.min(
    b.equity * 0.005,
    b.equity - b.start * 0.99 - reserved,
  );
  // Search whole shares with exact two-sided fees, including ticket minima.
  for (
    let quantity = Math.floor(available / (price * rate));
    quantity > 0;
    quantity--
  ) {
    const cost = settlement(b.model, price, quantity, true, b.executionScale);
    const risk = cost - credit(b, stop, quantity);
    if (cost > available + 1e-8 || risk > budget + 1e-8) continue;
    if (credit(b, target, quantity) <= cost) return "Target cannot cover costs";
    return { quantity, cost, risk };
  }
  return "Insufficient cash or remaining daily risk";
}
export function step(
  b: Book,
  time: number,
  frame: Frame,
  status: string,
  blocked?: string,
  completedExternally = false,
  fundForward = false,
) {
  return processFrame(
    b,
    time,
    frame,
    status,
    blocked,
    completedExternally,
    fundForward,
  );
}

// Historical research only. This entry point has no broker or AI dependencies.
// Research signals replace only the trigger; settlement, sizing and exits are shared.
export type HistoricalSignals = Partial<
  Record<
    SymbolName,
    { level: number; stop: number; minimum: number; target?: number }
  >
>;
export function historicalStep(
  b: Book,
  time: number,
  frame: Frame,
  signals: HistoricalSignals,
) {
  return processFrame(
    b,
    time,
    frame,
    "Offline development",
    undefined,
    true,
    false,
    signals,
  );
}
function processFrame(
  b: Book,
  time: number,
  frame: Frame,
  status: string,
  blocked?: string,
  completedExternally = false,
  fundForward = false,
  signals?: HistoricalSignals,
) {
  const cut = Math.floor(time / 60000) * 60000;
  if (cut <= b.last) return [];
  b.last = cut;
  // Older persisted forward books held only DKK.
  b.model ??= "original";
  b.wallet ??= { dkk: b.cash, usd: 0, fxFeesDKK: 0 };
  if (b.model === "original") b.wallet.dkk = b.cash;
  b.status = status;
  const day = new Date(time).toISOString().slice(0, 10);
  if (day !== b.day) {
    // Include initial conversion fees in the first session.
    if (b.day) b.start = b.equity;
    b.day = day;
    b.locked = false;
  }
  // Only an untouched virtual account can switch currency models.
  if (
    fundForward &&
    !blocked &&
    b.model === "original" &&
    !b.trades.length &&
    !b.positions.length &&
    b.cash === 10000 &&
    Object.values(frame).some(
      (x) => !x.reason && x.price > 0 && Number.isFinite(x.price),
    )
  ) {
    b.model = "usd";
    b.wallet = funding(b.model);
    b.cash = b.wallet.usd * rate + b.wallet.dkk;
  }
  // Catch up completed minutes in chronological batches before the current trade.
  const closed = new Map<number, ClosedBars>();
  if (!blocked && !completedExternally)
    for (const p of b.positions) {
      const sample = frame[p.symbol];
      if (!sample || sample.reason) continue;
      for (const bar of sample.bars) {
        const start = Date.parse(bar.time);
        if (
          start + 60000 <= p.opened ||
          start + 60000 > cut ||
          start + 60000 <= (p.managedThrough ?? 0)
        )
          continue;
        const batch = closed.get(start) ?? {};
        batch[p.symbol] = bar;
        closed.set(start, batch);
      }
    }
  const prior = new Map<SymbolName, Decision>();
  for (const t of [...closed.keys()].sort((a, c) => a - c))
    for (const r of settleBars(b, closed.get(t)!, cut)) prior.set(r.symbol, r);
  const inputs = symbols.map((symbol) => {
    const sample = frame[symbol],
      bars = through(sample?.bars ?? [], "1m", cut).slice(-21),
      price = sample?.price ?? 0;
    const reason =
      blocked ||
      sample?.reason ||
      (!(Number.isFinite(price) && price > 0) ? "Market data unavailable" : "");
    const ready = valid(bars, cut);
    const position = b.positions.find((p) => p.symbol === symbol);
    if (position && !reason) position.mark = price;
    return { symbol, bars, price, reason, position, ready };
  });
  // Snapshot all simultaneous marks before liquidation or sizing.
  mark(b);
  const missing = inputs.some((i) => i.position && i.reason);
  b.latest = inputs
    .sort((a, c) => Number(!!c.position) - Number(!!a.position))
    .map(({ symbol, bars, price, reason, position: p, ready }): Decision => {
      let summary = "";
      const hold = (why: string): Decision => ({
        symbol,
        time,
        action: "HOLD",
        reason: why,
        summary,
      });
      const previous = prior.get(symbol);
      if (previous) return previous;
      if (reason) return hold(reason);
      if (p) {
        const boundary = atOpen(p, price);
        if (boundary || b.locked) {
          const row = sell(
            b,
            p,
            time,
            boundary ?? { price, reason: "Daily loss limit" },
          );
          mark(b);
          return row;
        }
      }
      if (!ready)
        return hold(
          p
            ? "Long protected · entry history incomplete"
            : "Stale, incomplete or invalid 21-minute window",
        );

      const signal = signals?.[symbol];
      if (signals && !signal && !p) return hold("No research candidate");
      const peer = inputs.find(
        (i) => i.symbol === (symbol === "SPY" ? "QQQ" : "SPY"),
      )!;
      const s = marketStructure(bars)!,
        e = s.events,
        last = bars[20];
      const smt = evaluate(
        (["bullishSMT", "bearishSMT"] as const).map((event) => ({
          id: event,
          category: "SMT",
          condition: { kind: "event", timeframe: "1m", lookback: 20, event },
        })),
        {
          "1m": bars,
          peer: { "1m": peer.reason || !peer.ready ? [] : peer.bars },
        },
        cut,
      );
      summary = [
        s.bias,
        "EQ $" + s.equilibrium.toFixed(3),
        ...Object.keys(e).filter(
          (k) => e[k as keyof typeof e] && !k.endsWith("Bias"),
        ),
        ...smt.filter((x) => x.matched).map((x) => x.id),
        ...(peer.reason || !peer.ready ? ["SMT unavailable"] : []),
      ].join(" · ");
      if (p) {
        if (!e.bearishBOS) return hold("Long within limits");
        const row = sell(b, p, time, { price, reason: "Bearish BOS" }, summary);
        mark(b);
        return row;
      }
      if (b.locked) return hold("Daily loss threshold reached");
      if (missing) return hold("Open position lacks a fresh mark");
      if (peer.reason || !peer.ready)
        return hold("SMT peer unavailable · " + peer.reason);
      if (!signal && (!e.bullishBOS || !e.bullishFVG))
        return hold(
          e.bearishBOS
            ? "No long to exit · shorts prohibited"
            : "Requires bullish range BOS and new bullish FVG",
        );
      if (price <= (signal?.level ?? s.high))
        return hold("Break no longer holds");
      const stop = signal?.stop ?? last.low,
        target = signal?.target ?? price + 2 * (price - stop);
      if (stop >= price) return hold("Invalid stop");
      if (!Number.isFinite(target) || target <= price)
        return hold("Invalid target");
      const sized = size(b, price, stop, target);
      if (typeof sized === "string") return hold(sized);
      const { cost, risk, quantity } = sized;
      if (
        signal &&
        (credit(b, target, quantity) - cost) / risk + 1e-10 < signal.minimum
      )
        return hold("Below minimum net R");
      post(b, -cost);
      b.positions.push({
        symbol,
        quantity,
        entry: price,
        cost,
        stop,
        target,
        mark: price,
        risk,
        opened: time,
      });
      mark(b);
      return {
        symbol,
        time,
        action: "BUY",
        summary,
        price,
        quantity,
        risk,
        reason: "Experimental bullish BOS + FVG · 2R gross target",
      };
    });
  b.trades.push(
    ...b.latest.filter((x) => x.action !== "HOLD" && !prior.has(x.symbol)),
  );
  return b.latest;
}
