import { universe } from "../research/v2-data";
import { frames, type Frame } from "./core";
export const contracts: Record<string, number> = {
  ...universe,
  IWM: 9579970,
  EFA: 13002510,
  EEM: 6604766,
  SHY: 15547851,
  TLT: 15547841,
  LQD: 15547816,
  GLD: 51529211,
  VNQ: 31230302,
  DBC: 319355208,
};
export const symbols = Object.keys(contracts);
export const exchange = (symbol: string) =>
  ["SPY", "IWM", "EFA", "EEM", "LQD", "GLD", "VNQ", "DBC"].includes(symbol)
    ? "ARCA"
    : "NASDAQ";
export const applicable = (symbol: string, frame: Frame) =>
  Object.keys(universe).includes(symbol) || frame === "1d" || frame === "cal";
export const framesFor = (symbol: string) =>
  frames.filter((frame) => applicable(symbol, frame));
