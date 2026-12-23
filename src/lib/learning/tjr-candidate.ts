import { components, detect } from "./tjr";

// Offline short example only. Upstream must confirm all anchors as of their event.
// Times are completed observations in epoch ms. Prices are integer ticks.
export type ShortExample = {
  validated: boolean;
  singleSeries: boolean;
  eligibleSession: boolean;
  swings: [number, number, number, number];
  downsideDrawOnly: boolean;
  significantHigh: number;
  sweepHigh: number;
  sweepAt: number;
  change: "BOS" | "IFVG";
  changedAt: number;
  continuation: "FVG" | "EQ";
  touchedAt: number;
  oneMinuteUpAt: number;
  triggerAt: number;
  recentLow: number;
  close: number;
  singleActiveZone: boolean;
  invalidated: boolean;
  protectiveHigh: number;
  buffer: number;
  targetLow: number;
  baseUnits: number;
  wideStop: boolean;
  adverseNews: boolean;
  tickValueMinor: number;
  maxLossMinor: number;
};
const hold = { action: "HOLD" } as const;
const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
export function gapBroken(
  side: "bull" | "bear",
  close: number,
  boundary: number,
) {
  if (![close, boundary].every(positive)) return null;
  if (side === "bull") return detect(components[2], [close, boundary]);
  return side === "bear" ? close > boundary : null;
}

export function previewShort(x: Partial<ShortExample>) {
  const {
    swings,
    significantHigh,
    sweepHigh,
    sweepAt,
    changedAt,
    touchedAt,
    oneMinuteUpAt,
    triggerAt,
    recentLow,
    close,
    protectiveHigh,
    buffer,
    targetLow,
    baseUnits,
    tickValueMinor,
    maxLossMinor,
  } = x;
  if (
    x.validated !== true ||
    x.singleSeries !== true ||
    x.eligibleSession !== true ||
    !Array.isArray(swings) ||
    !significantHigh ||
    !sweepHigh ||
    !positive(significantHigh) ||
    !positive(sweepHigh) ||
    !sweepAt ||
    !changedAt ||
    !touchedAt ||
    !oneMinuteUpAt ||
    !triggerAt ||
    !recentLow ||
    !close ||
    !protectiveHigh ||
    !buffer ||
    !targetLow ||
    !baseUnits ||
    !tickValueMinor ||
    !maxLossMinor ||
    ![
      ...swings,
      sweepAt,
      changedAt,
      touchedAt,
      oneMinuteUpAt,
      triggerAt,
      recentLow,
      close,
      protectiveHigh,
      buffer,
      targetLow,
      baseUnits,
      tickValueMinor,
      maxLossMinor,
    ].every(positive)
  )
    return hold;
  if (
    !detect(components[7], swings) ||
    swings[0] <= swings[2] ||
    swings[1] <= swings[3] ||
    x.downsideDrawOnly !== true
  )
    return hold;
  if (
    sweepHigh <= significantHigh ||
    !(
      sweepAt < changedAt &&
      changedAt < touchedAt &&
      touchedAt <= oneMinuteUpAt &&
      oneMinuteUpAt < triggerAt
    ) ||
    !(x.change === "BOS" || x.change === "IFVG") ||
    !(x.continuation === "FVG" || x.continuation === "EQ") ||
    x.singleActiveZone !== true ||
    x.invalidated !== false ||
    !detect(components[3], [close, recentLow])
  )
    return hold;
  const ny = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  if (
    triggerAt % 60000 !== 0 ||
    triggerAt > 8.64e15 ||
    ny.format(sweepAt).slice(0, 10) !== ny.format(triggerAt).slice(0, 10) ||
    ny.format(triggerAt).slice(-5) >= "10:30"
  )
    return hold;
  const stop = protectiveHigh + buffer;
  if (
    protectiveHigh <= recentLow ||
    !positive(stop) ||
    typeof x.wideStop !== "boolean" ||
    typeof x.adverseNews !== "boolean"
  )
    return hold;
  const units = Math.floor(baseUnits / (x.wideStop || x.adverseNews ? 2 : 1));
  const loss = units * (stop - close) * tickValueMinor;
  if (!positive(loss) || loss > maxLossMinor || targetLow >= close) return hold;
  return {
    action: "REVIEW_SHORT",
    reference: close,
    stop,
    units,
    target: targetLow,
  } as const;
}

// A hypothetical fill at the reference is an assumption. No execution or P&L.
export function manageShort(
  plan: ReturnType<typeof previewShort>,
  low: number,
  high: number,
) {
  if (
    plan.action === "HOLD" ||
    !positive(low) ||
    !positive(high) ||
    low > high ||
    (high >= plan.stop && low <= plan.target)
  )
    return "HOLD";
  return high >= plan.stop
    ? "STOP_TOUCHED"
    : low <= plan.target
      ? "TARGET_TOUCHED"
      : "HOLD";
}
