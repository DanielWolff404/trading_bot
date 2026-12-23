import { readFileSync } from "node:fs";
import { inspectSeries } from "../src/lib/research/readiness";
const read = (file: string) => JSON.parse(readFileSync(file + ".json", "utf8"));
const daily = (symbol: string) =>
  read(process.argv[3] + "/" + symbol + "-4h-derived");
for (const symbol of ["SPY", "QQQ", "AAPL", "NVDA", "TSLA", "MSFT"]) {
  const { bars, invalid, gaps, missing, aligned, holdout, sessionsChecked } =
    inspectSeries(
      daily(symbol),
      daily(symbol === "SPY" ? "QQQ" : "SPY"),
      read(process.argv[2] + "/" + symbol + "-schedule").data,
      "1d",
      Date.now(),
    );
  console.log(
    symbol,
    bars,
    invalid,
    gaps,
    missing,
    aligned,
    holdout,
    sessionsChecked,
  );
}
