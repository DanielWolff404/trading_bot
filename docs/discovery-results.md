# GHØST Phase 2 • 22 December 2026

**Stop. No reliable economic advantage was established.** Zero accepted, seven inconclusive and two rejected. All 360 adjusted p-values were 1. No candidate qualifies for independent evaluation. This outcome leaves open the possibility of effects too small or infrequent for this design to resolve.

## Fixed gross income, normal execution

Synchronized 10,000 DKK wallets funded December 31, 2020. The first open was January 4, 2021. Primary results end April 2, 2026 after 1,318 sessions. All costs in DKK. Turnover is cumulative one-way traded notional summed across purchases and sales divided by mean equity. Trips count completed flat-to-flat instrument positions and episodes require a return to portfolio cash.

| Portfolio | Net | CAGR | Max DD | Sharpe | Trips | Episodes | Turnover | Costs | Decision |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| DKK cash | 0.00% | 0.00% | 0.00% | 0.00 | 0 | 0 | 0.00× | 0.00 | Control |
| SPY | 87.27% | 12.69% | 21.41% | 0.78 | 0 | 0 | 0.62× | 23.15 | Control |
| QQQ | 97.04% | 13.79% | 29.34% | 0.68 | 0 | 0 | 0.66× | 23.27 | Control |
| Equal target | 19.16% | 3.39% | 13.57% | 0.44 | 0 | 0 | 0.24× | 42.61 | Control |
| Monthly mix | 52.81% | 8.41% | 9.68% | 0.80 | 1 | 0 | 2.76× | 259.15 | Control |
| momentum | 104.97% | 14.65% | 28.60% | 0.72 | 37 | 4 | 23.88× | 828.28 | Inconclusive |
| rotation | 97.08% | 13.79% | 20.04% | 0.90 | 48 | 3 | 32.50× | 971.01 | Inconclusive |
| relative | 94.18% | 13.47% | 26.67% | 0.73 | 47 | 0 | 27.93× | 921.66 | Inconclusive |
| weekly | 48.61% | 7.84% | 29.90% | 0.49 | 114 | 1 | 68.53× | 2178.73 | Inconclusive |
| trend | 16.27% | 2.91% | 16.70% | 0.40 | 27 | 1 | 3.30× | 399.62 | Inconclusive |
| average | 11.03% | 2.01% | 20.78% | 0.29 | 40 | 2 | 4.59× | 553.06 | Inconclusive |
| volatility | 11.54% | 2.10% | 12.29% | 0.30 | 11 | 0 | 4.11× | 391.44 | Inconclusive |
| swing | -54.31% | -13.86% | 56.83% | -1.22 | 315 | 120 | 179.05× | 4814.03 | Rejected |
| reversal | -70.07% | -20.52% | 71.80% | -1.74 | 399 | 140 | 246.51× | 6027.14 | Rejected |

## Turnover and uncertainty

The matched relative-strength comparison used identical six-month ranking and three slots. Monthly turnover was 27.93× versus 68.53× weekly. Fixed costs fell by about 1,257 DKK and monthly net return was higher across all eight scenarios. Timing, holdings and integer sizing also changed. The result supports lower observed costs in this comparison. It cannot isolate a causal return benefit. Both frequencies exceeded the drawdown cap and lacked independent episodes.

Swing and reversal met activity requirements and lost money. Several slower rules had positive returns but too few independent exposures. Whole shares left some targeted allocations empty. The equal-target control remains a sizing diagnostic. The preselected survivors, overlapping instruments and previously inspected history constrain generalization.

Paired daily excess against Monthly mix, one-sided 95% lower bound in basis points. A failed annualTrips gate means fewer than 20 exits in at least one full year. A failed years gate means fewer than four positive full-year excess returns.

| Rule | Lower bp | Raw p | Holm | Failed gates |
|---|---:|---:|---:|---|
| momentum | -1.231 | 0.15158 | 1.00000 | trips, annualTrips, episodes, sharpe, drawdown, lower, holm |
| rotation | -1.118 | 0.15198 | 1.00000 | trips, annualTrips, episodes, drawdown, years, lower, holm |
| relative | -2.054 | 0.19758 | 1.00000 | trips, annualTrips, episodes, sharpe, drawdown, years, lower, holm |
| weekly | -4.692 | 0.44346 | 1.00000 | annualTrips, episodes, sharpe, drawdown, cagr, years, stress, lower, holm |
| trend | -3.858 | 0.98330 | 1.00000 | trips, annualTrips, episodes, sharpe, drawdown, cagr, years, stress, lower, holm, direction |
| average | -4.177 | 0.99390 | 1.00000 | trips, annualTrips, episodes, sharpe, drawdown, cagr, years, stress, lower, holm, direction |
| volatility | -4.053 | 0.99660 | 1.00000 | trips, annualTrips, episodes, sharpe, cagr, years, stress, lower, holm, direction |
| swing | -11.827 | 1.00000 | 1.00000 | sharpe, drawdown, cagr, years, stress, lower, holm, direction |
| reversal | -15.478 | 1.00000 | 1.00000 | sharpe, drawdown, cagr, years, stress, lower, holm, direction |

## Continuous walk-forward returns

History begins August 3, 2017. Fixed rules use expanding available history with trailing lookbacks. No models, training labels or annual resets. The final column is April 6–December 18, 2026 diagnostic continuation and contributes to no gate.

| Portfolio | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 through Apr 2 | Exposed |
|---|---:|---:|---:|---:|---:|---:|---:|
| DKK cash | 0.00% | 0.00% | 0.00% | 0.00% | 0.00% | 0.00% | 0.00% |
| SPY | 35.72% | -11.31% | 18.23% | 30.15% | 3.09% | -1.92% | 19.97% |
| QQQ | 35.76% | -26.86% | 45.28% | 32.38% | 6.55% | -3.16% | 25.13% |
| Equal target | 12.84% | 4.16% | -2.77% | 7.65% | -7.40% | 4.61% | 9.12% |
| Monthly mix | 16.79% | 1.61% | 1.72% | 9.63% | 3.05% | 12.06% | 3.81% |
| momentum | 30.36% | -6.95% | 19.23% | 34.74% | 3.35% | 1.79% | 1.12% |
| rotation | 28.41% | 1.31% | 14.33% | 42.72% | -6.56% | -0.64% | 10.69% |
| relative | 25.52% | -22.11% | 26.76% | 63.09% | -1.87% | -2.10% | 2.41% |
| weekly | 31.56% | -23.07% | 20.53% | 43.83% | -10.48% | -5.38% | 4.47% |
| trend | 11.43% | 6.89% | -3.64% | 5.09% | -6.60% | 3.22% | 7.99% |
| average | 12.63% | 6.59% | -5.44% | 4.91% | -9.30% | 2.79% | 8.87% |
| volatility | 7.86% | 3.24% | -1.55% | 8.19% | -8.05% | 2.28% | 8.38% |
| swing | -1.03% | -14.25% | -10.58% | -15.95% | -26.07% | -3.10% | -6.55% |
| reversal | -7.48% | -40.03% | -15.14% | -16.29% | -23.31% | -0.96% | 2.07% |

## Net return sensitivity

F and T refer to Fixed and Tiered, G and P to conditional gross income and price only. The second column in each pair doubles spread and slippage. Fees and FX remain modeled. Actual pricing is unverified. Only the registered primary decides classification.

| Portfolio | FG | FG stress | FP | FP stress | TG | TG stress | TP | TP stress |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| DKK cash | 0.00% | 0.00% | 0.00% | 0.00% | 0.00% | 0.00% | 0.00% | 0.00% |
| SPY | 87.27% | 87.24% | 78.30% | 78.28% | 87.31% | 87.29% | 78.35% | 78.32% |
| QQQ | 97.04% | 97.01% | 92.94% | 92.91% | 97.08% | 97.05% | 92.98% | 92.95% |
| Equal target | 19.16% | 19.15% | 14.47% | 14.47% | 19.33% | 19.32% | 14.65% | 14.64% |
| Monthly mix | 52.81% | 52.48% | 33.52% | 33.52% | 53.57% | 53.47% | 34.71% | 34.60% |
| momentum | 104.97% | 99.25% | 99.15% | 96.33% | 107.80% | 106.65% | 106.49% | 105.93% |
| rotation | 97.08% | 95.43% | 81.75% | 71.17% | 99.89% | 98.87% | 91.20% | 88.84% |
| relative | 94.18% | 93.08% | 91.58% | 90.56% | 115.15% | 113.91% | 112.35% | 112.34% |
| weekly | 48.61% | 42.04% | 42.19% | 39.31% | 71.06% | 68.44% | 68.44% | 52.86% |
| trend | 16.27% | 16.15% | 13.10% | 12.99% | 18.33% | 18.21% | 15.30% | 15.19% |
| average | 11.03% | 10.88% | 7.74% | 7.57% | 14.02% | 13.87% | 10.34% | 10.18% |
| volatility | 11.54% | 11.38% | 3.98% | 3.85% | 13.43% | 13.30% | 5.29% | 5.15% |
| swing | -54.31% | -58.86% | -55.79% | -59.85% | -35.64% | -35.96% | -36.19% | -36.90% |
| reversal | -70.07% | -71.37% | -71.32% | -72.28% | -34.10% | -43.13% | -38.98% | -43.97% |

## Reproduction and limits

See the [frozen protocol and research sources](discovery-freeze.md), [original gates](benchmark-preregistration.md) and [economic conventions](benchmark-phase1c.md). Read-only MySQL checks confirmed 4,392 stored batches and 568,668 development bars. Computations use hash-checked daily pages from snapshot e2bb35f157e84ec74dfb7c61a37ae4b68f689bca61d88d35cbef6db999f465ac and the 650-event ledger. The original freeze digest starts d0fa4287. The local checksum is an integrity record without independent timestamp attestation.

Whole shares only. No detected hard violations. Funding includes FX friction, dividends become spendable strictly after payable date, sales settle before reuse, and rejected purchases remain logged. Price-only omits income. Neither tax, interest nor terminal liquidation is modeled. Opening proxies cannot certify execution. Reported costs include funding, commissions and adverse execution. The Dec 31 ledger row is post-funding while the curve starts at 10,000 DKK before friction.

From the project root run `.local/quant-env/bin/python scripts/discovery_tests.py -v` with NumPy 1.26.4. The tests replay in temporary storage and compare exact ledger and results hashes. Run `python3 scripts/discovery_report.py` to regenerate this summary and comparisons. Run `shasum -a 256 -c .local/discovery/checksums.sha256` for artifact integrity.

The local directory `.local/discovery/run` contains transactions.csv (all scheduled attempts reaching execution, including cash rejections), daily.csv (post-close balances, cumulative costs, positions count and settlements), comparisons.csv (360 benchmark contrasts) and results.json (all scenarios, annual counts, curves, statistics and decisions). The ledger includes diagnostic dates. Filter through April 2 for primary analysis. No parameters were changed after evaluation.

