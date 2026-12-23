# GHØST shadow execution and risk audit

20 December 2026 · simulated US regular hours · development data only

The execution repair recovered 43.96 DKK on unchanged costs. All five corrected runs lost money. None provides grounds to activate a strategy.

## Reproducible comparison

One 10,000 DKK virtual account covered SPY, QQQ, AAPL, NVDA, MSFT and TSLA, including 180 aligned sessions from April 6 to December 18. The archive digest matched the original assessment for every run. No independent validation data was used. The order of symbols, bullish 20-bar range breakout and fresh bullish gap, stop at signal low, gross 2R target and cost coverage requirement were held constant.

| Scenario | Trades | Net DKK | Costs DKK | Max drawdown | Win rate | Profit factor | Losses over plan | Overnight | Daily locks | Days down over 1% |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Frozen baseline | 350 | −5,546.73 | 6,000.61 | 55.48% | 38.00% | 0.147 | 4 | 8 | 9 | 4 |
| Execution repair, original costs | 366 | −5,502.77 | 6,268.57 | 55.04% | 37.70% | 0.172 | 2 | 4 | 1 | 1 |
| Repair plus scheduled close, original costs | 363 | −5,368.44 | 6,218.45 | 53.85% | 37.19% | 0.166 | 0 | 0 | 0 | 0 |
| Repair plus retained USD, $1 ticket | 394 | −5,519.92 | 6,311.06 | 55.20% | 37.31% | 0.181 | 2 | 2 | 0 | 0 |
| Retained USD, Fixed estimate | 390 | −5,493.88 | 6,331.08 | 54.94% | 37.95% | 0.173 | 2 | 3 | 0 | 0 |
| Retained USD, Tiered estimate | 1,201 | −7,450.10 | 8,312.15 | 74.50% | 33.72% | 0.326 | 5 | 12 | 1 | 1 |

Drawdown uses net liquidation equity at minute opens after decisions and at each session close, matching the baseline sampling convention. Corrected risk checks also mark each completed minute. Intraminute equity extremes and tick ordering are unknown. Win rate and profit factor use closed trades after trading costs. The one-time funding fee is included in portfolio results. Each scenario ended flat.

## Execution evidence

The open phase sees completed history and the current open. The close phase consumes that minute's OHLC only after completion, including the entry minute in replay. A known opening gap fills at the available open before modeled friction, including favorable gaps above a target. If both boundaries are touched without a decisive open, the stop wins. A scheduled closing sale is optional and subordinate to protection. No discretionary rule uses the final close to decide whether to enter the same candle.

The forward worker checks fresh real-time trades and eligible completed candles. A partial entry minute uses the subsequent close because the high and low could predate entry. At the session boundary the worker requires a completed final bar and a verified recent trade from the last minute. Missing or delayed data produces HOLD. With sampled quotes, late or absent data can prevent a timely fill. This simulation cannot guarantee continuous protection.

The prior session's net liquidation equity anchors the next session. Cash reflects realized flows. Long marks deduct estimated sell costs. Combined downside to stops and new two-sided planned loss must fit the remaining daily limit. A 1% loss latches the entry block for that session. A gap can cross the limit before a sale is possible. No post-lock entries or unexplained excess losses appeared in corrected replays.

| Original excessive loss | Corrected processing of that specific archived path |
|---|---|
| NVDA July 27 | First open 208.19 exceeded target 207.90. Take profit at the open. |
| MSFT August 10–11 | Final August 10 minute crossed 505.44. Exit at the stop before the overnight gap. |
| TSLA September 1 | First open 360.87 was below 366.62. Fill at the gap. |
| NVDA December 4 | First open 140.03 was below 149.33. Fill at the gap. |

Those four regression fixtures reproduce the old positions. The full corrected portfolio took a different sequence of trades. Its two excess losses were TSLA on August 31 (31.78 DKK vs 23.59 planned) and NVDA on December 4 (153.02 vs 22.82). December 4 fell from 4,644.51 to 4,497.23 DKK, a 3.17% loss. The lock fired at the opening mark. No software delay was needed to produce that loss.

## Published rates and account evidence

The worker confirmed the configured paper account and disabled orders. Its status and local settings did not expose a pricing election. The [IBKR pricing plan guide](https://www.ibkrguides.com/clientportal/pricingstructure.htm) identifies the Client Portal setting. No plan was changed. The modeled rates are conditional on IBKR Pro eligibility and routing.

- [US stocks and ETFs](https://www.interactivebrokers.com/en/pricing/commissions-stocks.php) lists $0.005/share Fixed with a $1 minimum and $0.0035/share Tiered up to 300,000 monthly shares with a $0.35 minimum. Both show a 1% cap on the base ticket. Tiered can add venue, clearing and pass-through amounts. Regulatory charges can apply.
- [Direct API routing](https://www.interactivebrokers.com/en/accounts/fees/alternate-exchange-commissions.php?nhf=T) has separate terms. The published direct API rate is $0.0075/share, $1 minimum, with Tiered unavailable. Market-data exchange identifiers do not establish an execution route. No order was submitted.
- [IBKR spot currencies](https://www.interactivebrokers.com/en/pricing/commissions-spot-currencies.php) lists 0.20 bp with a $2 minimum for the first manual conversion tier. Automatic conversion typically adjusts the rate by 0.03% without a separate commission. These are different services.

## Modeling assumptions

The original scenario uses 7 DKK/USD, $1 each side, 0.5 bp half-spread, 1 bp slippage and 1 bp FX per side, rounded adversely to cents. FX was embedded in every stock fill even when no currency conversion would be necessary with retained USD. The retained-USD runs fund once for 14 DKK, hold sale proceeds in USD, value them at 7 and assume no terminal conversion. The rate is a constant research assumption. Actual FX changes, spreads on conversion, taxes, financing and dividends are outside this model.

The Fixed and Tiered estimates round fees upward to cents and apply flat regulatory proxies of 0.0000206 of sell value and $0.000003 per share. Tiered also assumes $0.003 venue cost and $0.0002 clearing per share plus 0.0735% of base commission. Historical fee changes, TAF, venue rebates, special routing and account-specific terms are not reconstructed. These are sensitivities, not verified historical statements.

Repricing the identical 366 repaired fills without resizing gives 6,268.57 DKK original costs, 5,859.77 with retained USD, 5,940.55 Fixed and 2,645.02 Tiered. Lower costs admit additional entries through the unchanged target-coverage and sizing checks. This explains why the full Tiered run traded more often and lost more despite cheaper tickets.

The untouched forward book will use the retained-USD $1 research model at its first verified fresh sample. Books with prior fills retain their existing accounting. No cost plan or currency conversion was sent to IBKR.

## Files and reproduction

[Original report](../.local/shadow-development/report.html) · [Corrected comparisons](../.local/shadow-repair/comparison.csv) · [Execution-only trades](../.local/shadow-repair/original-trades.csv) · [Daily ledger](../.local/shadow-repair/original-daily.csv)

Run from the project root with the archived local files present. The name original in the repair directory refers to original **costs** applied to corrected execution. The original 180-session files remain in shadow-development.

```sh
node -r ts-node/register/transpile-only scripts/shadow-repair.ts
node -r ts-node/register/transpile-only scripts/shadow-repair.ts --flat
python3 scripts/shadow-verify.py
shasum -a 256 -c .local/shadow-repair/original.sha
```

The Python audit checks entry conditions, first boundary, fill price and time for protective exits, lock timing, daily overshoots, cash reconciliation and the common archive digest. The five scenarios share market observations and are not independent samples.
