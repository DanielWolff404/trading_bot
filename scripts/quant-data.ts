import { archive } from "./economic-data";
import {
  snapshot,
  efficiency,
  outcome,
} from "../src/lib/research/intelligence/prediction";
import { settlement, funding, rate } from "../src/lib/shadow/costs";
import type { Candle } from "../src/lib/ibkr/market-types";
import { mkdirSync, writeFileSync, renameSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const root = ".local/quant/";
mkdirSync(root, { recursive: true });
const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
const sign = (v: string) => (v === "up" ? 1 : v === "down" ? -1 : 0);
function features(
  b: Candle[],
  peer: Candle[],
  prior: Candle[],
  cutoff: number,
) {
  const s = snapshot(b, peer, prior, cutoff),
    o = s.obs,
    i = b.length,
    c = o.close;
  const delta = (x: number) => (10000 * (x - c)) / c;
  const returns = (n: number) => 10000 * (c / b[i - n - 1].close - 1);
  const recent = b.slice(-20);
  const getVolume = (v: Candle) => {
    assert(v.volume !== null && Number.isFinite(v.volume) && v.volume >= 0);
    return v.volume;
  };
  const volume = recent.map(getVolume);
  const vol = b.reduce((s, v) => s + getVolume(v), 0);
  const atr = mean(
    b
      .slice(-14)
      .map(
        (v, j) =>
          Math.max(v.high, b[i - 15 + j].close) -
          Math.min(v.low, b[i - 15 + j].close),
      ),
  );
  const stats = {
    return1: returns(1),
    return5: returns(5),
    return15: returns(15),
    sessionReturn: (c / b[0].open - 1) * 10000,
    volume: volume.at(-1),
    relativeVolume: mean(volume.slice(0, -1))
      ? volume.at(-1)! / mean(volume.slice(0, -1))
      : null,
    volatility: Math.sqrt(
      mean(
        recent.map(
          (v, j) => (((v.close - b[i - 21 + j].close) * 10000) / c) ** 2,
        ),
      ),
    ),
    atr: (atr * 10000) / c,
    vwapDistance: vol
      ? delta(
          b.reduce(
            (s, v) => s + (getVolume(v) * (v.high + v.low + v.close)) / 3,
            0,
          ) / vol,
        )
      : null,
    ma5: delta(mean(b.slice(-5).map((v) => v.close))),
    ma20: delta(mean(recent.map((v) => v.close))),
    minute: i,
    regime: efficiency(b[i - 21].close, recent),
    peer5: (peer[i - 1].close / peer[i - 6].close - 1) * 10000,
  };
  const up = s.target === null ? null : delta(s.target),
    down = s.stop === null ? null : -delta(s.stop);
  const geometry = {
    targetDistance: up,
    stopDistance: down,
    ratio: up && down ? up / down : null,
  };
  const tjr = {
    trend: sign(o.trend),
    trend5: sign(o.higher[0].direction),
    trend15: sign(o.higher[1].direction),
    priorHigh: o.external ? delta(o.external.high) : null,
    priorLow: o.external ? delta(o.external.low) : null,
    sweep: o.events
      .filter((e) => e.type === "sweep")
      .reduce((v, e) => v + sign(e.side), 0),
    bos: o.events
      .filter((e) => e.type === "BOS")
      .reduce((v, e) => v + sign(e.side), 0),
    mss: o.events.filter((e) => e.shift).reduce((v, e) => v + sign(e.side), 0),
    fvgUp: o.internal.filter((z) => z.side === "up").length,
    fvgDown: o.internal.filter((z) => z.side === "down").length,
    ifvgUp: o.zones.filter((z) => z.inverted && !z.retired && z.side === "down")
      .length,
    ifvgDown: o.zones.filter((z) => z.inverted && !z.retired && z.side === "up")
      .length,
    bullSmt: o.smt.bullish ? Number(o.smt.bullish.diverges) : null,
    bearSmt: o.smt.bearish ? Number(o.smt.bearish.diverges) : null,
    equilibrium: o.range ? delta(o.range.mid) : null,
    continuation: o.continuation.reduce(
      (v, e) => v + (e?.confirmed ? sign(e.side) : 0),
      0,
    ),
  };
  return { stats, geometry, tjr, s };
}
const cash = funding("fixed", 10000).usd * rate;
function forward(path: Candle[]) {
  const open = path[0].open,
    end = path.at(-1)!.close;
  let n = Math.floor(cash / (open * rate));
  while (n && settlement("fixed", open, n, true) > cash) n--;
  assert(n >= 1);
  const cost = settlement("fixed", open, n, true);
  return {
    gross: 10000 * (end / open - 1),
    net: 10000 * (settlement("fixed", end, n, false) / cost - 1),
    n,
  };
}
const previous = new Map<string, Candle[]>(),
  rows = [];
for (const [day, { series, n, date }] of archive().entries()) {
  for (const { symbol, bars } of series) {
    const peer = series[symbol === "SPY" ? 1 : 0].bars;
    for (let i = 30; i + 30 <= n; i += 30) {
      const cutoff = Date.parse(bars[i - 1].time) + 60000;
      const { stats, geometry, tjr, s } = features(
        bars.slice(0, i),
        peer.slice(0, i),
        previous.get(symbol) ?? [],
        cutoff,
      );
      const id = createHash("sha256")
        .update(symbol + "|" + cutoff)
        .digest("hex")
        .slice(0, 20);
      const path = bars.slice(i, i + 30);
      rows.push({
        id,
        date,
        day,
        symbol,
        cutoff,
        stats,
        geometry,
        tjr,
        ...forward(path),
        regime: outcome("regime", s, path).y,
        first: s.target && s.stop ? outcome("first", s, path).y : null,
      });
    }
    previous.set(symbol, bars);
  }
  if (day % 30 === 29) console.log(day + 1, rows.length);
}
writeFileSync(root + "features.tmp", JSON.stringify(rows));
renameSync(root + "features.tmp", root + "features.json");
