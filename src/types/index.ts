/**
 * Core types for the GHØST Trading Bot
 */

export type TradingMode = "paper" | "live";
export type OrderType = "BUY" | "SELL" | "HOLD";
export type OrderStatus =
  | "pending"
  | "open"
  | "filled"
  | "cancelled"
  | "rejected"
  | "error";

export interface MarketData {
  symbol: string;
  price: number;
  volume: number;
  timestamp: Date;
  high: number;
  low: number;
  open: number;
  close: number;
}

export interface TechnicalIndicators {
  rsi: number;
  macd: number;
  macdSignal: number;
  macdHistogram: number;
  ema9: number;
  ema21: number;
  supportLevel: number;
  resistanceLevel: number;
  volatility: number;
}

export interface GrokAnalysis {
  symbol: string;
  action: OrderType;
  confidenceScore: number; // 0-100, uncalibrated
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  reasoning: string;
  riskAssessment: string;
  dataTimestamp: Date;
}

export interface Position {
  id: string;
  symbol: string;
  quantity: number;
  entryPrice: number;
  currentPrice: number;
  stopLoss: number;
  takeProfit: number;
  unrealizedPnl: number;
  unrealizedPnlPercent: number;
  timestamp: Date;
}

export interface Trade {
  id: string;
  symbol: string;
  orderType: "buy" | "sell";
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  pnl: number;
  pnlPercent: number;
  fees: number;
  aiReasoning: string;
  entryTime: Date;
  exitTime: Date;
}

export interface AccountInfo {
  accountId: string;
  totalValue: number;
  cashValue: number;
  portfolioValue: number;
  buyingPower: number;
  dayTradesRemaining: number;
  currency: string;
  status: "connected" | "disconnected" | "reconnecting";
  lastUpdated: Date;
}

export interface BotConfig {
  watchlist: string[];
  analysisIntervalMs: number;
  maxOpenPositions: number;
  maxPositionSizePercent: number;
  enableOrders: boolean;
  marketHoursStart: string;
  marketHoursEnd: string;
}

export interface BotState {
  isRunning: boolean;
  isPaused: boolean;
  lastAnalysis: Date | null;
  totalTrades: number;
  winRate: number;
  totalPnl: number;
  dailyPnl: number;
  errors: string[];
}

export interface SignalValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface RiskCheckResult {
  allowed: boolean;
  reasons: string[];
  maxPositionSize: number;
}
