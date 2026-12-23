# Economic feasibility protocol · offline only

Freeze the 11,511 original breakout + gap signals from the 180 aligned development sessions, 6 April–18 December 2026. Preserve the 21-bar warmup and the requirement that the next regular open still exceeds the prior 20-bar high. No new entry indicators. The protective stop remains the signal low. Compare the original gross 2R target with the nearest untouched external high strictly above that open. Eligible highs are the preceding completed regular session high and strict two-left/two-right confirmed highs in the current session, known by entry and untouched since formation. An equal high consumes a level. No valid draw means HOLD. Never skip a closer level for a higher reward.

TJR Advanced Liquidity Concepts at 32:43, 33:46, 36:09 and 53:29 supports investigating highs, session levels and liquidity draws. The exact proxy, nearest-first ordering, RTH coverage, long-only mirroring and pivot width are experimental. A print does not establish resting orders. No London or Asia sessions are inferred.

Stage A is a standalone entry-time screen, independent of prior trades and future prices. For each capital and cost scenario, reset the hypothetical book for each signal. Reserve both sides' fees. Size the largest affordable whole-share long within 0.5% of net equity and the 1% daily limit. Report missing targets, invalid setups, cash and risk constraints, reward above costs, and net R at least 1, 1.5 and 2. Positive net reward is the existing economic admission condition. It does not imply positive expectancy. Break-even probability for a binary target or stop is loss / (loss + reward), undefined for nonpositive reward. Actual exits can differ. The fractional comparison is a mathematical sizing diagnostic only. It never feeds the replay.

Stage B runs the same positive-reward admission rule dynamically with one shared six-symbol book per scenario, 10,000, 25,000, 50,000 or 100,000 DKK. Keep whole shares, three longs maximum, no leverage, combined risk, protective stops, bearish exits, daily locks and overnight gaps using the repaired engine. Preserve symbol order. Report chronological blocks of 60 sessions without resets. Cash held in DKK earns zero and incurs no trading or conversion cost. These development results are descriptive. No tuning or strategy selection.

Use the frozen models in the [execution audit](shadow-execution-audit.md). Original includes 1 bp FX per side and a $1 ticket. Retained USD uses $1 tickets, one modeled manual USD funding fee and no reconversion. Estimated Fixed and Tiered also retain USD with their modeled fees. All runs use 7 DKK/USD and adverse cent rounding. Compare 0.5 bp half-spread plus 1 bp slippage with half and twice both values, keeping commissions and FX unchanged. These are execution estimates, not account-specific quotes. Use the same assumptions across all sizes. Costs are in DKK and include initial conversion where applicable. US dollar holdings are marked in DKK.

## Reproduction and data dictionary

Run these commands in order from the project root. They use the existing development archive and write separate artifacts under .local/economics. Inspect feasibility.csv before running the portfolio replay.

```sh
node -r ts-node/register/transpile-only scripts/economic-screen.ts
python3 scripts/economic-verify.py --screen
python3 scripts/economic-report.py --screen
node -r ts-node/register/transpile-only scripts/economic-replay.ts
python3 scripts/economic-verify.py
python3 scripts/economic-report.py
```

[Interactive report](../.local/economics/report.html) · [Entry screens](../.local/economics/feasibility.csv) · [Portfolio paths by split](../.local/economics/portfolios.csv) · [Transaction costs](../.local/economics/costs.csv) · [Realized trade cohorts](../.local/economics/reward-bands.csv)

- Split 0 is the full study. Splits 1–3 are April 6–June 30, July 1–September 24 and September 25–December 18, respectively. Returns use each period's opening equity. The six-symbol account continues across boundaries.
- The screens directory holds one compressed CSV per scenario. The key is capital, pricing model, target type and spread/slippage multiplier. Signal timestamps are UTC. Screening includes the next open with all other information strictly historical. R is net reward divided by planned net loss. Median break-even uses only opportunities with positive reward. It is not a forecast or a portfolio-level win-rate requirement.
- Cash, risk and both identify which constraint disallows one more whole share. The fractional comparison tests hundredths with the same fee model, ignoring actual fractional-share eligibility and fee differences. It never submits or simulates a fractional fill.
- Stop bands group candidates by the distance to the unchanged stop as a fraction of entry price. The stop-cost share divides projected round-trip friction on a stop by total planned risk. No further filter was selected from these observations.
- Portfolio metrics count completed trades. Profit factor excludes the one-time currency funding fee, which is deducted from net portfolio value. Gross P&L, cost and net changes can differ across split boundaries because completed trades belong to the exit period while equity includes unrealized marks. The two terminal open positions are marked with estimated liquidation costs. The two fee-estimate models use the same pricing sensitivities as the execution repair. No terminal currency exchange occurs.
- Cost attribution separates base commissions, extra fees, half-spread, slippage, the original FX proxy, actual modeled funding and residual adverse cent rounding. Gains and losses across thresholds in reward-bands.csv describe existing trades only. A different admission rule would change later balances and opportunity selection.
- All scenarios share a previously examined sample. No statistical ranking, out-of-sample claim or selection is justified by these comparisons.
