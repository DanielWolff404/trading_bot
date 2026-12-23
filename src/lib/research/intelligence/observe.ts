import type { Candle } from "../../ibkr/market-types";
import { components, detect } from "../../learning/tjr";
import { aggregate } from "../v2-data";

type Side = "up" | "down";
type Pivot = {
  kind: "high" | "low";
  price: number;
  time: string;
  known: number;
  index: number;
};
const end = (c: Candle, width = 1) => Date.parse(c.time) + width * 60000;
const predicate = (name: string, ...args: number[]) =>
  detect(components.find((c) => c.name === name)!, args) === true;

// All indices are local to the supplied session. Confirmation requires two closed bars on each side.
export function pivots(bars: Candle[], width = 1) {
  const points: Pivot[] = [];
  for (let i = 2; i < bars.length - 2; i++) {
    for (const kind of ["high", "low"] as const) {
      const price = bars[i][kind];
      if (
        [-2, -1, 1, 2].every((j) =>
          kind === "high" ? bars[i + j].high < price : bars[i + j].low > price,
        )
      )
        points.push({
          kind,
          price,
          time: bars[i].time,
          index: i,
          known: end(bars[i + 2], width),
        });
    }
  }
  return points;
}
export function trend(points: Pivot[]) {
  const [h, H] = points.filter((x) => x.kind === "high").slice(-2);
  const [l, L] = points.filter((x) => x.kind === "low").slice(-2);
  if (!H || !L) return "unknown";
  const values = [H.price, h.price, L.price, l.price];
  return predicate("Bullish structure", ...values)
    ? "up"
    : predicate("Bearish structure", ...values)
      ? "down"
      : "mixed";
}
function leg(points: Pivot[]) {
  const last = points.at(-1);
  if (!last || points.at(-2)?.index === last.index) return null;
  const first = points
    .filter((p) => p.kind !== last.kind && p.index < last.index)
    .at(-1);
  if (
    !first ||
    points.some((p) => p.index === first.index && p.kind !== first.kind)
  )
    return null;
  const high = last.kind === "high" ? last.price : first.price,
    low = last.kind === "low" ? last.price : first.price;
  return high > low ? { first, last, high, low, mid: (high + low) / 2 } : null;
}
type Zone = {
  side: Side;
  low: number;
  high: number;
  created: number;
  touch?: number;
  filled?: number;
  inverted?: number;
  retest?: number;
  retired?: number;
};
export function zones(bars: Candle[]) {
  const result: Zone[] = [];
  bars.forEach((c, i) => {
    const time = end(c);
    for (const z of result) {
      if (z.retired) continue;
      const overlap = c.low <= z.high && c.high >= z.low;
      if (z.inverted) {
        if (overlap) z.retest ??= time;
        if (z.side === "up" ? c.close > z.high : c.close < z.low)
          z.retired = time;
        continue;
      }
      if (overlap) z.touch ??= time;
      if (z.side === "up" ? c.low <= z.low : c.high >= z.high)
        z.filled ??= time;
      if (
        z.side === "up"
          ? predicate("Bullish gap invalidation", c.close, z.low)
          : c.close > z.high
      )
        z.inverted = time;
    }
    const a = bars[i - 2];
    if (!a) return;
    if (predicate("Bullish FVG", c.low, a.high))
      result.push({ side: "up", low: a.high, high: c.low, created: time });
    if (predicate("Bearish FVG", c.high, a.low))
      result.push({ side: "down", low: c.high, high: a.low, created: time });
  });
  return result;
}
export function structure(bars: Candle[], points: Pivot[], i: number) {
  const c = bars[i],
    prior = points.filter((p) => p.known <= Date.parse(c.time)),
    before = trend(prior);
  const events = [];
  for (const kind of ["high", "low"] as const) {
    const anchor = prior.filter((p) => p.kind === kind).at(-1);
    if (!anchor) continue;
    const above = kind === "high",
      side: Side = above ? "up" : "down";
    const through = (v: number) =>
      above ? v > anchor.price : v < anchor.price;
    const intervening = bars.slice(anchor.index + 3, i);
    if (through(c.close) && !intervening.some((b) => through(b.close))) {
      events.push({
        type: "BOS",
        side,
        anchor,
        shift:
          before === "mixed" || before === "unknown" ? null : before !== side,
      });
    } else if (
      through(c[kind]) &&
      !through(c.close) &&
      !intervening.some((b) => through(b[kind]))
    ) {
      events.push({
        type: "sweep",
        side: above ? ("down" as const) : ("up" as const),
        anchor,
        shift: null,
      });
    }
  }
  return events;
}
function divergence(points: Pivot[], other: Pivot[], kind: "high" | "low") {
  const [a, b] = points.filter((p) => p.kind === kind).slice(-2);
  if (!b) return null;
  const x = other.find((p) => p.kind === kind && p.time === a.time),
    y = other.find((p) => p.kind === kind && p.time === b.time);
  if (!x || !y) return null;
  return {
    primary: [a, b],
    peer: [x, y],
    diverges:
      kind === "low"
        ? predicate("Bullish SMT example", b.price, a.price, y.price, x.price)
        : b.price > a.price && y.price < x.price,
  };
}
export function continuation(
  bars: Candle[],
  points: Pivot[],
  gaps: Zone[],
  side: Side,
  branch?: "bos" | "inverse",
) {
  const i = bars.length - 1,
    now = bars[i],
    touch = bars[i - 1];
  const cutoff = Date.parse(touch.time);
  const range = leg(points.filter((p) => p.known <= cutoff));
  const eq =
    range &&
    touch.low <= range.mid &&
    touch.high >= range.mid &&
    touch.low >= range.low &&
    touch.high <= range.high
      ? range.mid
      : null;
  const zone = gaps
    .filter(
      (z) =>
        z.side === side &&
        z.created <= cutoff &&
        z.touch === end(touch) &&
        (!z.filled || z.filled > end(now)) &&
        (!z.inverted || z.inverted > end(now)),
    )
    .at(-1);
  if (!zone && eq === null) return null;
  // Alternative change observations. Neither SMT nor a sweep is universally mandatory.
  let change = null;
  for (let j = i - 2; j >= Math.max(0, i - 21); j--) {
    const time = end(bars[j]);
    const bos = structure(bars, points, j).some(
      (e) => e.type === "BOS" && e.side === side,
    );
    const inverse = gaps.some(
      (z) =>
        z.side !== side &&
        z.inverted === time &&
        (!z.retired || z.retired > end(now)),
    );
    if (
      branch === "bos" ? bos : branch === "inverse" ? inverse : bos || inverse
    ) {
      change = { time, bos, inverse };
      break;
    }
  }
  return {
    side,
    change,
    zone: zone?.created ?? null,
    eq,
    touch: end(touch),
    confirmed:
      !!change &&
      (side === "up" ? now.close > touch.high : now.close < touch.low),
  };
}
function valid(bars: Candle[]) {
  return bars.every(
    (b, i) =>
      Number.isFinite(Date.parse(b.time)) &&
      Date.parse(b.time) % 60000 === 0 &&
      (!i || Date.parse(b.time) === end(bars[i - 1])) &&
      b.time.slice(0, 10) === bars[0].time.slice(0, 10) &&
      [b.low, b.high, b.open, b.close].every(
        (n) => Number.isFinite(n) && n > 0,
      ) &&
      b.low <= Math.min(b.open, b.close) &&
      b.high >= Math.max(b.open, b.close),
  );
}
export function observe(
  raw: Candle[],
  peer: Candle[],
  previous: Candle[],
  cutoff: number,
) {
  const bars = raw.filter((c) => end(c) <= cutoff),
    other = peer.filter((c) => end(c) <= cutoff);
  if (bars.length < 3 || !valid(bars) || end(bars.at(-1)!) !== cutoff)
    throw Error("HOLD — invalid, incomplete or stale primary observations");
  if (
    previous.length &&
    (!valid(previous) ||
      end(previous.at(-1)!) > Date.parse(bars[0].time) ||
      previous[0].time.slice(0, 10) === bars[0].time.slice(0, 10))
  )
    throw Error("HOLD — invalid prior session");
  const aligned =
    valid(other) &&
    bars.length === other.length &&
    bars.every((b, i) => b.time === other[i].time);
  const pts = pivots(bars),
    paired = aligned ? pivots(other) : [],
    gaps = zones(bars);
  const latest = bars.at(-1)!,
    range = leg(pts);
  const external = previous.length
    ? {
        high: Math.max(...previous.map((b) => b.high)),
        low: Math.min(...previous.map((b) => b.low)),
      }
    : null;
  const draws = external
    ? {
        above: bars.every((b) => b.high < external.high),
        below: bars.every((b) => b.low > external.low),
      }
    : null;
  // Detect only failures already observable at this cutoff. A breakout
  // on the most recent bar cannot yet have a subsequent failure label.
  const failedBreaks = [];
  for (let i = Math.max(20, bars.length - 6); i < bars.length - 1; i++) {
    const prior = bars.slice(i - 20, i);
    const high = Math.max(...prior.map((x) => x.high)),
      low = Math.min(...prior.map((x) => x.low));
    const side =
      bars[i].close > high ? "up" : bars[i].close < low ? "down" : null;
    if (!side) continue;
    const failure = bars
      .slice(i + 1)
      .find((x) => (side === "up" ? x.close <= high : x.close >= low));
    if (failure)
      failedBreaks.push({
        side,
        level: side === "up" ? high : low,
        broken: end(bars[i]),
        failed: end(failure),
      });
  }
  const higher = ([5, 15] as const).map((width) => {
    const series = aggregate(
      bars.slice(0, Math.floor(bars.length / width) * width),
      width,
    );
    const swings = pivots(series, width);
    const direction = trend(swings);
    const bias =
      direction === "up" && draws?.above && !draws.below
        ? "up"
        : direction === "down" && draws?.below && !draws.above
          ? "down"
          : "unresolved";
    return {
      width,
      direction,
      bias,
      swings: swings.slice(-6),
      asOf: series.length ? end(series.at(-1)!, width) : null,
    };
  });
  return {
    cutoff,
    experimental: true,
    close: latest.close,
    higher,
    failedBreaks,
    external,
    draws,
    trend: trend(pts),
    swings: pts.slice(-6),
    events: structure(bars, pts, bars.length - 1),
    range,
    location: !range
      ? "unknown"
      : latest.close > range.high || latest.close < range.low
        ? "outside"
        : latest.close === range.mid
          ? "equilibrium"
          : latest.close > range.mid
            ? "premium"
            : "discount",
    internal: gaps.filter((z) => !z.filled && !z.inverted),
    zones: gaps,
    smt: {
      bullish: divergence(pts, paired, "low"),
      bearish: divergence(pts, paired, "high"),
    },
    continuation: [
      continuation(bars, pts, gaps, "up"),
      continuation(bars, pts, gaps, "down"),
    ],
  };
}
