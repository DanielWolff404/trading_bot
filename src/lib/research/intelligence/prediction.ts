import type { Candle } from "../../ibkr/market-types";
import { observe, pivots } from "./observe";
import { draw } from "../economics";

export const horizons = [5, 15, 30, 60] as const;
export type Task =
  | "regime"
  | "liquidity"
  | "first"
  | "breakout"
  | "dir5"
  | "dir15"
  | "dir30"
  | "dir60";
export function efficiency(start: number, path: Candle[]) {
  let last = start,
    total = 0;
  for (const bar of path) {
    total += Math.abs(bar.close - last);
    last = bar.close;
  }
  const ratio = total ? (last - start) / total : 0;
  return ratio >= 0.2 ? 1 : ratio <= -0.2 ? -1 : 0;
}
const vote = (x: string) => (x === "up" ? 1 : x === "down" ? -1 : 0);
export function snapshot(
  bars: Candle[],
  peer: Candle[],
  previous: Candle[],
  cutoff: number,
) {
  if (
    bars.length < 30 ||
    Date.parse(bars[bars.length - 1].time) + 60000 !== cutoff
  )
    throw Error("Prediction cutoff mismatch");
  const obs = observe(bars, peer, previous, cutoff);
  const score =
    vote(obs.trend) +
    obs.higher.reduce((s, x) => s + vote(x.direction), 0) +
    Math.sign(obs.events.reduce((s, e) => s + vote(e.side), 0)) +
    Math.sign(
      obs.continuation.reduce(
        (s, x) => s + (x?.confirmed ? vote(x.side) : 0),
        0,
      ),
    );
  const start = bars[bars.length - 6].close;
  const range = bars.slice(-21, -1);
  const high = Math.max(...range.map((x) => x.high)),
    low = Math.min(...range.map((x) => x.low));
  const side = obs.close > high ? 1 : obs.close < low ? -1 : 0;
  const target = draw(bars, obs.close, obs.external?.high)?.price ?? null;
  const stop =
    pivots(bars)
      .filter((x) => x.kind === "low" && x.price < obs.close)
      .at(-1)?.price ?? null;
  return {
    obs,
    score,
    momentum: Math.sign(obs.close - start),
    regimeMomentum: efficiency(start, bars.slice(-5)),
    side,
    boundary: side === 1 ? high : side === -1 ? low : null,
    target,
    stop,
  };
}
export type Snapshot = ReturnType<typeof snapshot>;
export function forecasts(s: Snapshot, task: Task) {
  const regime = task === "regime",
    binary = task.startsWith("dir"),
    side = task === "breakout" ? s.side : 1;
  const momentum = regime ? s.regimeMomentum : s.momentum;
  function map(v: number) {
    if (regime) return Math.sign(v) + 1;
    if (binary && v === 0) return null;
    return Number(v * side > 0);
  }
  return {
    momentum: map(momentum),
    reversion: map(-momentum),
    intelligence: map(s.score),
  };
}
export function barrier(bars: Candle[], high: number, low: number) {
  for (const b of bars) {
    if (b.open >= high) return "target";
    if (b.open <= low) return "stop";
    if (b.high >= high && b.low <= low) return "ambiguous";
    if (b.high >= high) return "target";
    if (b.low <= low) return "stop";
  }
  return "neither";
}
export function outcome(task: Task, s: Snapshot, path: Candle[]) {
  const duration = task.startsWith("dir")
    ? Number(task.slice(3))
    : task === "breakout"
      ? 15
      : 30;
  if (
    path.length !== duration ||
    path.some((x, i) => Date.parse(x.time) !== s.obs.cutoff + 60000 * i)
  )
    throw Error("Incomplete prediction horizon");
  const close = path[path.length - 1].close,
    delta = close - s.obs.close;
  const ret = (10000 * delta) / s.obs.close;
  if (task === "regime") return { y: efficiency(s.obs.close, path) + 1, ret };
  if (task === "breakout") {
    if (!s.side || s.boundary === null) throw Error("No break");
    return {
      y: Number((close - s.boundary) * s.side > 0),
      ret: ret * s.side,
      detail: delta * s.side < 0 ? "reversal" : "other",
    };
  }
  if (task === "liquidity" || task === "first") {
    if (s.target === null) throw Error("No target");
    if (task === "liquidity")
      return { y: Number(path.some((x) => x.high >= s.target!)), ret };
    if (s.stop === null) throw Error("No stop");
    const detail = barrier(path, s.target, s.stop);
    return { y: Number(detail === "target"), detail, ret };
  }
  return { y: delta === 0 ? null : Number(delta > 0), ret };
}
