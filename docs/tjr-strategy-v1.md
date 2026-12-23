# TJR — Path to Profitability v1

## Review scope on 19 December 2026

The 507 findings include 37 verified educational references, 361 pending reviews, 87 extraction-only records, 19 interpretations and three rejected records. All 37 effective quotations matched the timestamp recovered from the original lesson sections. Pending records were screened by status and relevant terms. Examples describing where other traders place stops do not prescribe a buffer or risk size. No pending record was promoted.

Strategy Builder shows the original quotation, lesson and time for each of eight checks. The draft uses the existing LearningStrategy table. The initializer in scripts/tjr-draft.ts is idempotent and specific to the finding IDs in this collection. It requires the workspace database and the TypeScript runner in CommonJS mode.

The comparisons in src/lib/learning/tjr.ts are interpretations of documented examples. Feed them completed observations in the displayed order. A false result means the example did not match. Missing operands yield unknown. No check by itself opens or closes a trade. Component approval records a review in the draft snapshot. It does not change finding approval or create an executable plan. The timeframe selector records a local assumption. Changing the comparison itself requires a code change and fresh review.

## Decisions still requiring evidence

| Area | Lesson example | Missing decision |
| --- | --- | --- |
| Bias | How To Find Daily Bias 2:21 | Higher timeframe, trend and draw selection, neutral state |
| Setup | Advanced Liquidity Concepts 53:29 and SMT Divergence Explained 7:06 | Sweep definition, swing confirmation, peer and alignment, required confluences |
| Entry | Break of Structure Explained 2:45 | Sequence, execution timeframe, expiry and fill timing |
| Stop | Liquidity Explained 8:43 | Which swing, buffer and gap handling |
| Exit | Advanced Liquidity Concepts 33:46 | Target selection, partial and timed exits |
| Invalidation | Inverse Fair Value Gaps Explained 9:12 | Zone state, stacking, cancellation versus position exit |
| No trade | Time Theory Explained 3:50 | Applicable sessions, boundaries and exclusions |
| Risk | Risk Management & Psychology 5:13 | Sizing, exposure and loss limits |

The general simulator already splits time chronologically at 70%, runs three expanding walk-forward folds, uses completed bar signals and subsequent fills, and records trade evidence, costs and exit reasons. Risk sizing requires initial equity and respects the research kill switch. The draft has no conversion to an executable plan. That requires resolving the decisions above, implementing the resulting sequence and approving its executable rules. No default percentage stop, R target or entry window was inferred. All 36 draft requests stopped before simulation.

## Reconciliation of 18 December 2026

Local capture directory .local/readiness-1797688698135 contains the independent TRADES requests and IBKR schedules. The client requests RTH only, formatDate 2 and no continuous update. It does not request ADJUSTED_LAST. No independent adjusted series, action history, auction flags or tick-level closing prints were captured.

| Stock | Daily | Final minute |
| --- | ---: | ---: |
| AAPL | 337.76 | 338.03 |
| MSFT | 452.15 | 452.74 |
| NVDA | 141.22 | 141.49 |
| QQQ | 677.90 | 677.80 |
| SPY | 727.39 | 727.36 |
| TSLA | 393.33 | 393.43 |

Each US/Eastern schedule spans 09:30–16:00, with 390 consecutive minutes from 14:30 through 20:59 UTC. The session open, maximum high and minimum low match daily OHLC. The discrepancy is already present in the two provider responses before local aggregation. Missing final minutes, extended hours and date conversion do not explain this sample. An auction, filtering, correction or adjustment explanation needs independent provider evidence.

Backtest and replay reads validate candle integrity and check daily OHLC against the full regular minute session for both primary and peer series. Missing minutes or discrepancies block the run. The database does not retain broker schedules, so the local guard conservatively blocks short sessions that lack full-session evidence. Intraday-only runs do not consume the daily close. No archive rows were rewritten.
