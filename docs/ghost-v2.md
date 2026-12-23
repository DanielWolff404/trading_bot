# GHØST Strategy v2 · development protocol

This is a new long-only research experiment. All numerical rules and timing conventions here are experimental assumptions. No production or paper orders, paid inference, changes to learning, or activation. The prior 79f2ab33 strategy, data and results remain separate.

## Where v1 stopped

Reconstruction uses the original pinned SPY inputs and v1 functions, with a balance that never moved because the original run had zero fills. Results reconcile to the preserved signal and rejection counts. These are sequential condition checks, not independent trade forecasts.

| Condition or stage | First 63 | Exposed 27 | Total |
|---|---:|---:|---:|
| Five-minute closes | 4914 | 2070 | 6984 |
| Outside entry window | 4221 | 1773 | 5994 |
| Eligible closes | 693 | 297 | 990 |
| Bias failures, including incomplete structure | 495 | 229 | 724 |
| Bias passed | 198 | 68 | 266 |
| Already waiting for confirmation | 2 | 4 | 6 |
| Fresh sweep checks | 196 | 64 | 260 |
| Failed sweep | 194 | 62 | 256 |
| ↳ Missing untouched low or high | 99 | 27 | 126 |
| ↳ No breach | 82 | 32 | 114 |
| ↳ No reclaim | 12 | 3 | 15 |
| ↳ Trigger touched on sweep candle | 1 | 0 | 1 |
| Accepted sweep | 2 | 2 | 4 |
| Structure failed by sweep-low retest | 1 | 1 | 2 |
| Six-bar expiry | 0 | 0 | 0 |
| Entry cutoff while pending | 1 | 0 | 1 |
| Bias lost while pending | 0 | 0 | 0 |
| Confirmations | 0 | 1 | 1 |
| Missing target | 0 | 1 | 1 |
| Insufficient net reward/risk | 0 | 0 | 0 |
| Position sizing failures | 0 | 0 | 0 |
| Risk management rejections | 0 | 0 | 0 |
| Missed opening prints or fills | 0 | 0 | 0 |

Bias eliminated 73.1% of eligible timestamps. Sweep selection rejected 98.5% of fresh checks after bias. In isolation the sweep predicate failed at 965 of 990 eligible closes, including timestamps where bias already failed. These counts overlap. A bar outside the window is not a rejected setup. September 22 reached cutoff. October 16 and November 30 retested the low. December 9 had no eligible overhead target. No observations reached downstream risk, sizing or ratio tests. Their effect cannot be estimated from this run.

## Frozen development design

Use 180 common IBKR RTH sessions ending 2026-12-18, including all previously examined SPY dates. USD SPY, QQQ, AAPL, NVDA, MSFT and TSLA each have an independent simulated account. Never combine these as a portfolio. Collect one-minute TRADES through the existing verified paper worker, spaced 10.5 seconds apart with the shared worker limits still enforced. Keep only complete Eastern schedule sessions including 13:00 closes, exact minute starts, valid OHLCV, matching contract, request, schedules and aligned timestamps. Aggregate non-overlapping session-local groups of five and fifteen minutes. Never splice native intervals, daily prices or fill missing data. Any missing session blocks comparison. A resumed download rechecks cache identity and coverage. Vendor revisions and corporate-action effects are not independently resolved.

All 36 combinations are preregistered. Cross confirmation lengths 1, 5 and 15 minutes with expiry 15 and 30 elapsed minutes, minimum net R of 1.5, 2 and 3, and nearest liquidity versus fixed net R targets. Each combination is tested separately on all six instruments. Frequency alone cannot justify a change.

- Use the most recent 52 completed 15-minute bars. Require two rising strict highs and two rising strict lows with two neighbors on each side. Use up to 78 prior completed five-minute bars for most recent untouched swing low and high. Ties disqualify pivots and subsequent touches consume levels. Warm-up may cross sessions. Require a strict low breach and reclaim without hitting the high.
- One active setup. Accept only a complete session-aligned confirmation interval starting at or after the sweep close and closing strictly above the frozen high. Confirm through expiry inclusive. A minute retest of the sweep low, bias loss or 10:30 ET cutoff cancels first. Some 15-minute confirmations cannot fit a 15-minute expiry due to grid alignment. No synthetic partial bars. Only completed candles enter decisions.
- Liquidity uses nearest untouched high above the entire confirmation range and any subsequent partial five-minute range already observed. Fixed targets take the minimum cent price covering the chosen R net of both legs. Neither mode skips a nearer liquidity level to rescue a failed liquidity plan. Protective stop two cents below sweep low rounded down. Never enter without a valid stop, target, positive risk and affordable quantity.
- Start at 10,000 DKK. Use largest affordable whole quantity without leverage, reserve commissions, limit nominal loss to 0.5% current closed equity and remaining room above 99% session starting balance. Halt for the day if that floor is reached. Fixed 7 DKK/USD, USD 1 commission each side plus 0.5 bp spread, 1 bp slippage and 1 bp FX allowance each side, rounded adversely to cents. Estimates exclude variable FX, taxes, financing, market impact and dividends.
- Size at confirmation. One next-minute open attempt at or below reference, otherwise expire. Simulate full fill even through the stop with immediate gap exit. Opening events precede intrabar checks, stop wins ambiguous touches, favorable gaps capped at target. Flatten at final minute open. Realized gaps can exceed planned limits and are counted. No shorts, pyramiding, partial exits or overnight holds.
- Compare per instrument using fills, net DKK, costs, win fraction, profit factor, maximum closed-equity drawdown, mean net R against precommitted loss, mean net DKK, rejection counts, breaches and 95% Wilson win intervals. Undefined ratios are null. Wilson intervals are descriptive, assume independent trials and may understate clustering. Fewer than 30 trades or eight active calendar weeks per cell is inconclusive. Larger samples remain exploratory. No pooling correlated symbols, multiple-testing claims or profit leaderboard. Examine breadth, consistency, drawdown, sample coverage, adjacent parameter stability and risk breaches before nominating at most one candidate. Do not select solely on P&L.

## Independent reserve and approval

Reserve the first 60 common sessions strictly after both 2026-12-18 and the future timestamp of a signed candidate freeze. They are outside the development downloader. No final data has been inspected or used. Record a single configuration, costs, code hash and acceptance criteria before collecting those future sessions. Require separate approval for one final test without retuning. Any subsequent revision requires a fresh reserve. There is no independent validation result today.

From the project directory set TS_NODE_COMPILER_OPTIONS to '{"module":"commonjs","moduleResolution":"node"}' and use node -r ts-node/register/transpile-only with the following scripts.

1. scripts/v2-diagnose.ts reconstructs only the preserved v1 funnel.
2. scripts/v2-history.ts uses the active GHOST_IBKR_STATUS_DIR and .local/ghost-v2 cache. Run one collector only.
3. scripts/v2-study.ts without arguments validates completion and issues the review digest only after all checks pass. Only after explicit manual approval pass that exact digest as the sole argument for the development grid. The digest binds protocol, source and archive. It is an acknowledgement, not authentication. Save results once under .local/ghost-v2 with the digest as filename. There is no dashboard or live execution hook.
