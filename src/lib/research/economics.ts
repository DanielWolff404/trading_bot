import { pivots } from "./intelligence/observe";
import { settlement, rate, funding, type Model } from "../shadow/costs";
import type { Candle } from "../ibkr/market-types";

export type Scenario = {
  capital: number;
  model: Model;
  scale: 0.5 | 1 | 2;
  kind: "2R" | "liquidity";
};
export const scenarios: Scenario[] = [];
for (const capital of [10000, 25000, 50000, 100000])
  for (const model of ["original", "usd", "fixed", "tiered"] as const)
    for (const kind of ["2R", "liquidity"] as const)
      for (const scale of [1, 0.5, 2] as const)
        scenarios.push({ capital, model, kind, scale });
export const key = (a: Scenario) =>
  [a.capital, a.model, a.kind, a.scale].join("-");

// Inputs are a completed session prefix and the next open only.
export function draw(bars: Candle[], price: number, previousHigh?: number) {
  const candidates: { price: number; source: string }[] = [];
  if (
    previousHigh !== undefined &&
    previousHigh > price &&
    bars.every((b) => b.high < previousHigh)
  )
    candidates.push({ price: previousHigh, source: "previous high" });
  for (const p of pivots(bars)) {
    if (
      p.kind === "high" &&
      p.price > price &&
      bars.slice(p.index + 1).every((b) => b.high < p.price)
    )
      candidates.push({ price: p.price, source: "swing high" });
  }
  return candidates.sort((a, b) => a.price - b.price).at(0) ?? null;
}
export function candidate(
  prefix: Candle[],
  price: number,
  previousHigh?: number,
) {
  const last = prefix.at(-1);
  if (!last || prefix.length < 21 || last.low <= prefix.at(-3)!.high)
    return null;
  const level = Math.max(...prefix.slice(-21, -1).map((x) => x.high));
  if (last.close <= level) return null;
  return {
    price,
    level,
    stop: last.low,
    liquidity: draw(prefix, price, previousHigh),
  };
}
export type Signal = NonNullable<ReturnType<typeof candidate>>;
export function objective(s: Signal, kind: Scenario["kind"]) {
  return kind === "2R" ? s.price + 2 * (s.price - s.stop) : s.liquidity?.price;
}
export function screen(s: Signal, a: Scenario) {
  const { price, level, stop } = s;
  if (price <= level) return { reason: "lost break" };
  if (stop >= price) return { reason: "invalid stop" };
  const target = objective(s, a.kind);
  if (target === undefined) return { reason: "missing draw" };
  const wallet = funding(a.model, a.capital);
  const cash = wallet.dkk + wallet.usd * rate;
  const budget = Math.min(0.005 * cash, cash - 0.99 * a.capital);
  const quote = (n: number) => {
    const cost = settlement(a.model, price, n, true, a.scale);
    const risk = cost - settlement(a.model, stop, n, false, a.scale);
    const reward = settlement(a.model, target, n, false, a.scale) - cost;
    return { cost, risk, reward };
  };
  const constraint = (n: number) => {
    const { cost, risk } = quote(n);
    const money = cost > cash + 1e-8,
      loss = risk > budget + 1e-8;
    return money && loss ? "both" : money ? "cash" : loss ? "risk" : "";
  };
  let q = Math.floor(cash / (price * rate));
  while (q > 0 && constraint(q)) q--;
  const binding = constraint(q + 1);
  // Counterfactual fractional sizing with identical fees, no fractional order path.
  let left = 0,
    right = 100;
  while (right - left > 1) {
    const mid = Math.floor((left + right) / 2);
    if (constraint(q + mid / 100)) right = mid;
    else left = mid;
  }
  const fq = q + left / 100;
  const f = fq ? quote(fq) : null;
  const fractionalR = f && f.risk > 0 ? f.reward / f.risk : null;
  if (!q) return { reason: "no share", binding, fractionalR };
  const { cost, risk, reward } = quote(q);
  const netR = reward / risk;
  return {
    reason: reward > 0 ? "positive" : "costs",
    q,
    binding,
    netR,
    fractionalR,
    risk,
    reward,
    breakEven: reward > 0 ? risk / (risk + reward) : null,
    stopCost: risk - (price - stop) * q * rate,
    targetCost: (target - price) * q * rate - reward,
    utilization: risk / budget,
    capitalUsed: cost / cash,
  };
}
