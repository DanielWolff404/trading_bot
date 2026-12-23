import { timeframes } from "../ibkr/market-types";
import { z } from "zod";

export const draftKey = "tjr-path-v1";
export const draftName = "TJR — Path to Profitability v1";
export const gaps = {
  "Daily bias":
    "Define higher timeframe, trend and liquidity draws, including neutral or conflicting signals.",
  Setup:
    "Define eligible swings, sweep confirmation, SMT pair and alignment, and which confluences are required.",
  Entry:
    "Specify trigger sequence, execution timeframe, order timing and setup expiry.",
  Stop: "Identify the protective swing, buffer and handling of gaps through the stop.",
  Exit: "Choose the target among competing liquidity levels and specify partial and time exits.",
  Invalidation:
    "Specify which active zone cancels a setup or exits a position, including stacked and filled gaps.",
  "No trade":
    "Confirm applicable sessions, entry window boundaries and exclusions.",
  Risk: "Confirm sizing, loss limits and exposure caps. Dashboard limits are local settings.",
};

// Operands are ordered as in the displayed expression. Callers must supply
// completed observations and confirmed anchors available at decision time.
export const components = [
  {
    id: "cmx7gue6t00gs10s49pn2bkcf",
    group: "Setup",
    name: "Bullish FVG",
    logic: "third.low > first.high",
    data: "Three consecutive completed OHLC bars",
    check: (low: number, high: number) => low > high,
    yes: [11, 10],
    no: [10, 10],
  },
  {
    id: "cmx7hqwkd00j810s4mkqd64fs",
    group: "Setup",
    name: "Bearish FVG",
    logic: "third.high < first.low",
    data: "Three consecutive completed OHLC bars",
    check: (high: number, low: number) => high < low,
    yes: [9, 10],
    no: [10, 10],
  },
  {
    id: "cmx6m5o3n006aaeiqqvm76r3u",
    group: "Invalidation",
    name: "Bullish gap invalidation",
    logic: "close < activeBullishGap.bottom",
    data: "Completed close and previously active bullish gap",
    check: (close: number, bottom: number) => close < bottom,
    yes: [9, 10],
    no: [10, 10],
  },
  {
    id: "cmx7jm17p011f10s4rpuyg339",
    group: "Entry",
    name: "Bearish structure break in an uptrend",
    logic: "close < mostRecentSwingLow",
    data: "Confirmed uptrend, completed close and prior confirmed swing low",
    check: (close: number, low: number) => close < low,
    yes: [9, 10],
    no: [10, 10],
  },
  {
    id: "cmx6kdk8e0016hcai2topur8r",
    group: "Setup",
    name: "Bullish SMT example",
    logic: "newLow < priorLow && nasdaqNewLow > nasdaqPriorLow",
    data: "Aligned confirmed swing lows in a downtrend",
    check: (a: number, b: number, c: number, d: number) => a < b && c > d,
    yes: [9, 10, 21, 20],
    no: [9, 10, 20, 20],
  },
  {
    id: "cmx6kulre00lk13w8kz0p5dut",
    group: "Setup",
    name: "Swing equilibrium · either side",
    logic: "level === (recentLow + recentHigh) / 2",
    data: "Proposed level and confirmed swing anchors in trend",
    check: (level: number, low: number, high: number) =>
      level === (low + high) / 2,
    yes: [10, 8, 12],
    no: [11, 8, 12],
  },
  {
    id: "cmx7jm17p011e10s4ofwgz8ge",
    group: "Daily bias",
    name: "Bullish structure",
    logic: "newHigh > priorHigh && newLow > priorLow",
    data: "Two confirmed swing highs and lows",
    check: (a: number, b: number, c: number, d: number) => a > b && c > d,
    yes: [13, 12, 10, 9],
    no: [13, 12, 9, 9],
  },
  {
    id: "cmx7jkk0p010w10s4j9mgocw7",
    group: "Daily bias",
    name: "Bearish structure",
    logic: "newHigh < priorHigh && newLow < priorLow",
    data: "Two confirmed swing highs and lows",
    check: (a: number, b: number, c: number, d: number) => a < b && c < d,
    yes: [12, 13, 9, 10],
    no: [12, 13, 10, 10],
  },
] as const;

export function detect(
  rule: (typeof components)[number],
  values: readonly number[],
) {
  if (values.length !== rule.yes.length || !values.every(Number.isFinite))
    return null;
  return (rule.check as (...args: number[]) => boolean)(...values);
}
export const decision = z.object({
  status: z.enum(["draft", "approved", "rejected"]),
  timeframe: z.enum(timeframes).optional(),
  note: z.string().trim().max(800),
});
export const reviewTjr = z.object({
  action: z.literal("reviewTjr"),
  version: z.string().length(64),
  ids: z.array(z.string()).min(1).max(components.length),
  decision,
});
