import { z } from "zod";
import { freshSignal, type Quote } from "../ibkr/market-types";
import type { Direction } from "../learning/types";

export const riskSettings = z.strictObject({
  killed: z.boolean(),
  riskPerTrade: z.number().positive().max(0.05),
  dailyLoss: z.number().positive().max(0.2),
  drawdown: z.number().positive().max(0.5),
  maxOpen: z.number().int().positive().max(50),
});

export const defaultRisk = { killed: true, riskPerTrade: 0.005, dailyLoss: 0.02, drawdown: 0.05, maxOpen: 1 };

export type RiskSettings = z.infer<typeof riskSettings>;
export type PortfolioRiskState = { equity: number; startOfDay: number; peak: number; open: number };

export function sizePosition(settings: RiskSettings, direction: Direction,
  entry: number, stop: number, state: PortfolioRiskState, estimatedCost = 0) {
  const { equity, startOfDay, peak, open } = state;
  const distance = direction === "BUY" ? entry - stop : stop - entry;
  const budget = Math.min(equity * settings.riskPerTrade,
    equity - startOfDay * (1 - settings.dailyLoss), equity - peak * (1 - settings.drawdown));
  const quantity = Math.min(Math.floor((budget - estimatedCost) / distance), Math.floor((equity - estimatedCost) / entry));
  const reasons = [
    settings.killed && "Emergency kill switch enabled",
    (![entry, stop, distance].every((value) => Number.isFinite(value) && value > 0)) && "Invalid protective stop",
    (![equity, startOfDay, peak].every((value) => Number.isFinite(value) && value > 0) ||
      peak < equity || !Number.isSafeInteger(open) || open < 0) && "Invalid portfolio state",
    equity <= startOfDay * (1 - settings.dailyLoss) && "Maximum daily loss reached",
    equity <= peak * (1 - settings.drawdown) && "Maximum drawdown reached",
    open >= settings.maxOpen && "Maximum open positions reached",
    (!Number.isSafeInteger(quantity) || quantity <= 0) && "Risk budget permits zero shares",
  ].filter((reason): reason is string => Boolean(reason));
  return { allowed: reasons.length === 0, quantity: reasons.length ? 0 : quantity, reasons };
}

export function assessRisk(settings: RiskSettings, quote: Quote, direction: Direction,
  entry: number, stop: number, state: PortfolioRiskState, now = Date.now()) {
  const sized = sizePosition(settings, direction, entry, stop, state);
  if (!freshSignal(quote, now)) return { allowed: false, quantity: 0,
    reasons: [...sized.reasons, "A fresh real-time trade is required"] };
  return sized;
}
