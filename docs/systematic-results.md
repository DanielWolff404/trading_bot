# GHØST systematic discovery · 21 December 2026

[Frozen rules](systematic-freeze.md) · SHA-256 `86bf2beffe19f68f46d30c1525cf24c4b6f1d8d5836abf7014097c1bbd9fd87c`

All 14 active variants lost money and failed the frozen screen. No candidate advances. No new parameter search. The 120 evaluation sessions ran from 1 July through 18 December 2026 after 60 history sessions. Each variant used a separate shared 10,000 DKK cash wallet across six instruments.

## Net performance

1D is same-session open to last close. 5D spans five regular sessions, including four overnight gaps. Both variants use the previous completed session for signals. While occupied the five-day variant ignores subsequent signals, so the pairs differ in signal selection and costs as well as overnight exposure. Passive instruments each use a standalone wallet. Drawdown includes opening and minute-close marks net of estimated liquidation. Sharpe is annualized with zero cash yield. A dash indicates an undefined ratio or holding period.

| Portfolio | Net DKK | Return | PF | Max DD | Sharpe | Trades | Per 20 days | Cost DKK | Mean days held | Gross gap DKK |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Cash | 0.00 | 0.00% | — | 0.00% | — | 0 | 0.00 | 0.00 | — | 0.00 |
| SPY | -167.02 | -1.67% | 0.00 | 6.46% | -0.34 | 1 | 0.17 | 43.82 | 120.0 | 446.25 |
| QQQ | -403.41 | -4.03% | 0.00 | 10.71% | -0.57 | 1 | 0.17 | 43.75 | 120.0 | 246.68 |
| AAPL | 1201.76 | 12.02% | — | 10.93% | 1.22 | 1 | 0.17 | 45.36 | 120.0 | -303.52 |
| NVDA | -2726.50 | -27.26% | 0.00 | 49.91% | -0.71 | 1 | 0.17 | 45.22 | 120.0 | 1490.58 |
| MSFT | 1463.21 | 14.63% | — | 21.52% | 1.09 | 1 | 0.17 | 45.01 | 120.0 | 2143.05 |
| TSLA | -633.85 | -6.34% | 0.00 | 27.77% | -0.04 | 1 | 0.17 | 45.01 | 120.0 | -300.51 |
| Trend 1D | -2087.61 | -20.88% | 0.66 | 25.01% | -2.27 | 114 | 19.00 | 1940.19 | 1.0 | 0.00 |
| Trend 5D | -2671.62 | -26.72% | 0.35 | 33.03% | -2.41 | 23 | 3.83 | 410.55 | 5.0 | -2083.41 |
| Crossover 1D | -1262.24 | -12.62% | 0.38 | 13.72% | -1.95 | 26 | 4.33 | 460.11 | 1.0 | 0.00 |
| Crossover 5D | -711.83 | -7.12% | 0.73 | 16.38% | -0.44 | 12 | 2.00 | 232.12 | 5.0 | -690.69 |
| Donchian 1D | -1540.91 | -15.41% | 0.44 | 23.87% | -2.49 | 35 | 5.83 | 621.32 | 1.0 | 0.00 |
| Donchian 5D | -2706.55 | -27.07% | 0.26 | 32.23% | -2.66 | 15 | 2.50 | 277.76 | 5.0 | -1788.22 |
| Reversion 1D | -1333.22 | -13.33% | 0.26 | 14.37% | -3.28 | 25 | 4.17 | 440.37 | 1.0 | 0.00 |
| Reversion 5D | -815.71 | -8.16% | 0.23 | 11.81% | -1.12 | 10 | 1.67 | 192.22 | 5.0 | 67.97 |
| Relative strength 1D | -1384.53 | -13.85% | 0.82 | 24.72% | -1.07 | 120 | 20.00 | 2083.97 | 1.0 | 0.00 |
| Relative strength 5D | -3182.97 | -31.83% | 0.32 | 36.29% | -2.43 | 24 | 4.00 | 426.30 | 5.0 | -1507.87 |
| Momentum 1D | -3655.05 | -36.55% | 0.45 | 40.49% | -4.05 | 110 | 18.33 | 1842.19 | 1.0 | 0.00 |
| Momentum 5D | -3095.61 | -30.96% | 0.42 | 35.98% | -2.08 | 23 | 3.83 | 421.33 | 5.0 | -1236.83 |
| Swing 1D | -629.09 | -6.29% | 0.63 | 11.04% | -1.20 | 28 | 4.67 | 503.23 | 1.0 | 0.00 |
| Swing 5D | -1075.06 | -10.75% | 0.53 | 24.80% | -0.86 | 13 | 2.17 | 247.66 | 5.0 | -728.28 |

## Market conditions and uncertainty

Condition columns are marked daily P&L in DKK grouped by the preceding 20-session SPY return. Down is below −2% (26 days), up above +2% (24 days), sideways otherwise (70 days). Gap P&L is already included. The intervals are marginal paired block-bootstrap intervals for arithmetic mean daily returns in basis points. They do not correct for multiple comparisons. The Holm column tests paired returns against cash, SPY and QQQ in that order, corrected over the full 98 tests.

| Portfolio | Down | Sideways | Up | Positive folds / 6 | Mean daily bp | 95% interval bp | Holm p vs cash / SPY / QQQ |
|---|---:|---:|---:|---:|---:|---|---|
| Cash | 0.00 | 0.00 | 0.00 | 0 | 0.00 | [0.00, 0.00] | — |
| SPY | 256.06 | -340.83 | -82.25 | 3 | -1.24 | [-10.80, 8.79] | — |
| QQQ | 627.97 | -787.29 | -244.09 | 3 | -3.07 | [-18.62, 12.66] | — |
| AAPL | -399.84 | 1403.64 | 197.96 | 4 | 10.37 | [-11.34, 30.84] | — |
| NVDA | -450.80 | -1839.67 | -436.03 | 2 | -18.57 | [-75.07, 38.59] | — |
| MSFT | -274.19 | 1085.98 | 651.42 | 4 | 13.16 | [-17.88, 53.59] | — |
| TSLA | 1722.42 | -2771.86 | 415.59 | 3 | -0.71 | [-63.21, 58.29] | — |
| Trend 1D | -660.10 | -1370.39 | -57.12 | 1 | -18.64 | [-41.14, 2.50] | 1.0000 / 1.0000 / 1.0000 |
| Trend 5D | -726.39 | -1930.60 | -14.63 | 1 | -24.54 | [-52.99, 1.08] | 1.0000 / 1.0000 / 1.0000 |
| Crossover 1D | -14.91 | -1094.03 | -153.30 | 4 | -10.84 | [-30.69, 2.77] | 1.0000 / 1.0000 / 1.0000 |
| Crossover 5D | -485.73 | -437.71 | 211.61 | 3 | -4.72 | [-32.39, 22.72] | 1.0000 / 1.0000 / 1.0000 |
| Donchian 1D | 0.00 | -8.33 | -1532.58 | 2 | -13.56 | [-31.76, 5.91] | 1.0000 / 1.0000 / 1.0000 |
| Donchian 5D | -530.04 | -1723.26 | -453.25 | 2 | -25.13 | [-48.76, -4.64] | 1.0000 / 1.0000 / 1.0000 |
| Reversion 1D | -424.41 | -908.81 | 0.00 | 2 | -11.75 | [-24.51, -0.84] | 1.0000 / 1.0000 / 1.0000 |
| Reversion 5D | -154.07 | -661.64 | 0.00 | 2 | -6.64 | [-23.10, 7.20] | 1.0000 / 1.0000 / 1.0000 |
| Relative strength 1D | -945.07 | -895.09 | 455.63 | 2 | -11.07 | [-38.69, 16.25] | 1.0000 / 1.0000 / 1.0000 |
| Relative strength 5D | -1061.34 | -2500.96 | 379.33 | 1 | -29.94 | [-61.39, -1.54] | 1.0000 / 1.0000 / 1.0000 |
| Momentum 1D | -650.44 | -1629.04 | -1375.57 | 0 | -36.79 | [-56.72, -16.08] | 0.1670 / 0.0029 / 0.0116 |
| Momentum 5D | -1807.82 | -1330.91 | 43.12 | 2 | -28.45 | [-72.94, 12.06] | 1.0000 / 1.0000 / 1.0000 |
| Swing 1D | 10.29 | -130.76 | -508.62 | 3 | -5.18 | [-18.92, 6.98] | 1.0000 / 1.0000 / 1.0000 |
| Swing 5D | 964.81 | -892.57 | -1147.30 | 1 | -8.31 | [-32.27, 14.85] | 1.0000 / 1.0000 / 1.0000 |

## IBKR coverage

Read-only paper worker probes ended 18 December 2026 for all six symbols and 20 December 2019 for SPY only. Counts below describe actual responses. Older probes were kept separate from evaluation. The archive had 179 regular-length sessions and one shortened session. The last column counts complete open-anchored buckets plus short terminal buckets per instrument. Native broker bar boundaries may differ.

| Interval | Request | Native bars per instrument | Sessions | Older SPY bars | Final-close discrepancies | Derived buckets |
|---|---|---:|---:|---:|---:|---|
| 15m | 1 week | 130 | 5 | 130 | 0/30 | 4668 + 0 |
| 1h | 1 month | 144 | 21 | 144 | 0/126 | 1077 + 180 |
| 4h | 3 months | 161 | 64 | 161 | 0/384 | 179 + 180 |
| 1d | 1 year | 251 | 251 | 252 | 1015/1080 | 179 + 1 |

The one-day aggregation includes the shortened session as a valid daily candle. Native daily prices disagree with final-minute closes for most dates. Cause unresolved. Native series were never mixed into the test. The availability audit verifies sample windows, not continuous history, entitlement for every date or an earliest supported date. No reserved future sessions were requested.

## Decision

Every active return fell below cash, SPY and QQQ. Neither the 98 corrected tests nor the six folds support advancement. The only two significant differences were adverse. Intraday momentum underperformed SPY (adjusted p = 0.00294) and QQQ (0.01164). A lack of significance elsewhere does not establish equivalence.

Intraday relative strength was the only positive gross variant. Its 699.44 DKK gain before costs became a 1,384.53 DKK loss after 2,083.97 DKK of friction. Five-day holding reduced transaction costs for every family but improved net results in only three. Five-day trend lost 2,083.41 DKK on overnight gaps alone. All 14 variants lost money during sideways sessions. Intraday swing had the smallest overall loss, with just three positive folds.

## Interpretation limits

These selected survivors include correlated large-cap stocks and ETFs holding overlapping exposures. Day-block pairing preserves common moves but cannot correct selection bias, dependence beyond five sessions or previous research exposure. A longer, independently sourced development history across multiple cycles is needed. A practical research target is at least 5–10 years with point-in-time membership, delisted constituents, distributions, historical FX, aligned sessions and verified opening and closing conventions. The duration is a planning estimate, not a statistical guarantee.

The model uses [IBKR US fixed pricing](https://www.interactivebrokers.com/en/pricing/commissions-stocks.php) and a [currency fee estimate](https://www.interactivebrokers.com/en/pricing/commissions-spot-currencies.php). Execution assumptions and the fixed exchange rate are estimates. [IBKR TRADES history](https://www.interactivebrokers.com/docs/tws-api/doc/md/historical-bars) omits dividends. Comparisons are price-only, with potential understatement of passive returns. There are no live execution claims.

[Availability](../.local/systematic/availability.csv) · [Metrics](../.local/systematic/metrics.csv) · [Comparisons](../.local/systematic/comparisons.csv) · [Folds](../.local/systematic/folds.csv) · [Daily](../.local/systematic/daily.csv) · [Trades](../.local/systematic/trades.csv)
