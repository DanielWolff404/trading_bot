# GHØST Phase 2B independent review · 23 December 2026

**Stop strategy research on this sample.** Retain zero accepted, seven inconclusive and two rejected. All three monthly rules reviewed below remain inconclusive. The results supply no independent rationale for another preregistered strategy experiment. Leave validation sealed.

## Independent calculation

The [review script](../.local/phase2b-review/check.py) reads saved balances, comparisons and prior diagnostic tables. It uses 112 paths, 10,000 DKK initial wealth and 1,318 returns through April 2, 2026. It includes initial conversion friction in the first return. No signals, portfolio simulations, training or provider calls are required. The analysis excludes the dashboard's exposed continuation. The separate sealed dataset was never opened.

I calculated paired daily simple returns and used cumulative sums and counts of block starts to reconstruct 10,000 synchronized moving-block draws with seed 20261222. The final block is truncated. Mean draws match at 20, 10 and 40 sessions. At the registered 20 sessions the raw probabilities, Holm adjustment, lower bounds, supplementary intervals, information ratios and power estimates match the [360-row table](../.local/phase2b/statistics.csv). This checks arithmetic on shared inputs. It cannot validate the original fills or establish out-of-sample performance.

### Why every adjusted p equals 1

Nine rules × five controls × eight scenarios form one registered family. The one-sided test counts centered bootstrap means at least as large as the observed mean, equivalently uncentered draws at least twice the observed mean. With the plus-one correction, the smallest p was 81/10,001 = 0.00809919 for Tiered gross base rotation versus DKK cash. Forty-four raw values were below 0.05.

Holm sorts ascending, multiplies rank i by 361 − i, takes the running maximum and caps at one. The first product alone is 2.91571, forcing every adjusted value to exactly one before formatting. This says nothing about the probability that a null is true. The first cutoff is 0.05/360 = 0.00013889. Only zero exceedances could pass with this simulation budget. The minimum was 80.

Holm tolerates correlated comparisons given valid marginal tests. Shared holdings and repeated scenarios reduce independent information. Noncircular overlapping blocks underweight endpoints and assume representative dependence within the sample. The prior audit measured up to 0.259 bp/day of bootstrap mean offset. Centering at the observed mean leaves this offset in the test. The 10/40-session direction checks cannot establish significance. None of these limitations supports changing the registered family.

## Fixed gross base versus Monthly mix

Daily active effects, marginal two-sided percentile intervals and registered one-sided 95% lower bounds use basis points. IR annualizes the active mean divided by its sample standard deviation with √252. Wealth gaps are compounded return differences in percentage points.

| Rule | Mean | 95% interval | Lower bound | Raw p | IR | Wealth gap |
|---|---:|---:|---:|---:|---:|---:|
| Momentum | 2.98 | −2.04 to 8.62 | −1.23 | .15158 | .39 | +52.16 |
| Rotation | 2.20 | −1.73 to 6.41 | −1.12 | .15198 | .47 | +44.27 |
| Monthly relative strength | 2.38 | −2.87 to 8.03 | −2.05 | .19758 | .36 | +41.36 |

All three fail even at nominal 5%. Low precision also prevents concluding the true effects are zero.

| Rule | Daily SE, bp | Power at 5% | Power at first Holm cutoff | 80% detectable bp/day, nominal / first |
|---|---:|---:|---:|---:|
| Momentum | 2.74 | 8.78% | 0.041% | 6.80 / 12.25 |
| Rotation | 2.08 | 10.33% | 0.057% | 5.17 / 9.31 |
| Monthly relative strength | 2.78 | 8.70% | 0.040% | 6.91 / 12.45 |

These are normal location-shift sensitivities using a hypothetical two-point annual arithmetic drift (0.794 bp/day) and unchanged bootstrap SE. Power is Φ(shift/SE − critical z). This proxy differs from the compound growth gate. The extreme tail is uncertain. Joint power across all gates is unknown.

## Activity and risk

The [frozen requirements](discovery-freeze.md) include 100 completed instrument trips, 20 per full year and 50 completed portfolio exposure episodes. The session minimum of 1,000 was met. With three slots, 20 annual exits require closing around 56% of slots monthly on average. Fifty episodes require a full exit about every 26 sessions. Same-day transitions merge. Continuous investment cannot meet this requirement even over longer history. Low frequency alone does not preclude passing, and flat periods cannot guarantee independence.

| Rule | Trips 2021–25, then partial 2026 | Total | Episodes | Years beating mix out of five | Max loss from peak |
|---|---|---:|---:|---:|---:|
| Momentum | 9, 6, 5, 8, 7 + 2 | 37 | 4 | 4 | 28.60% |
| Rotation | 6, 5, 8, 13, 10 + 6 | 48 | 3 | 3 | 20.04% |
| Monthly relative strength | 6, 11, 10, 8, 9 + 3 | 47 | 0 | 3 | 26.67% |

All exceed the 15% drawdown ceiling. Momentum and monthly relative strength also miss the Sharpe floor. Weekly relative strength recorded 114 trips but only one episode and two deficient years. The two count-qualified candidates, swing and reversal, lost money. Preserve every gate. See [activity](../.local/phase2b/activity.csv).

## Where performance came from

Rounded DKK contributions on actual evolving balances follow. SPY price changes applied to invested capital, including intraday exposure changes, define market exposure. Allocation includes selection, weights and timing residuals against that proxy, even for bonds and gold. It cannot identify causal alpha. FX translates previous USD wealth including cash and receivables. Local gains use current FX. Income counts gross ex-date entitlements once. Costs include conversion, fees and adverse execution.

| Portfolio | Market | Allocation | FX | Income | Costs | Net gain |
|---|---:|---:|---:|---:|---:|---:|
| Monthly mix | 4,961 | −1,019 | 560 | 1,039 | −259 | 5,281 |
| Momentum | 5,238 | 5,450 | 510 | 128 | −828 | 10,497 |
| Rotation | 7,533 | 1,718 | 314 | 1,114 | −971 | 9,708 |
| Monthly relative strength | 6,318 | 3,371 | 374 | 275 | −922 | 9,418 |

I reconciled the [existing decomposition](../.local/phase2b/attribution.csv) to saved wealth changes and independently located the three peak/trough pairs. The cash control's zero-duration drawdown row records only initial funding relative to the mix. Component assignments come from the earlier ledger audit. Security figures below subdivide market plus allocation.

- **Momentum** gained 5,216 over the mix, including 6,469 from relative allocation. NVDA and GLD contributed 4,867 and 2,790 in absolute price gains. From January 22 to April 8, 2025 it lost 5,894, trailing the mix by 4,937. TSLA lost 2,952, NVDA 2,188 and FX 1,003.
- **Rotation** gained 4,427 over the mix, including 2,572 from market exposure and 2,737 from allocation. NVDA and GLD contributed 8,155 and 4,846 before offsets. From December 17, 2024 to March 10, 2025 it lost 4,534, trailing by 4,535. TSLA lost 3,988 and FX 660.
- **Monthly relative strength** gained 4,136 over the mix, including 4,391 from allocation. NVDA and GLD contributed 4,964 and 2,884. From November 29, 2021 to December 28, 2022 it lost 3,500, trailing by 3,821. NVDA lost 2,063 and AAPL 1,216. FX offset 768.

In 2024 alone the incremental DKK gains over the mix were 3,861, 5,191 and 6,657 respectively. For rotation and relative strength this exceeded the entire sample advantage. Both then lagged in 2025 and early 2026. These are differences in money earned on unequal balances. The annual gate uses percentage returns. See [calculation output](../.local/phase2b-review/check.txt).

## Browser and disposition

Fresh desktop Chrome inspection on localhost showed 112/112 paths, 360 comparisons and the correct decisions. Switching from [momentum versus Monthly mix](../.local/phase2b-review/initial.png) to [Tiered price stress rotation versus SPY](../.local/phase2b-review/changed.png) updated the rule, curves, endpoints, statistics and annual rows. Primary classifications stayed fixed as labeled. Unrelated API fetches were blocked. Mobile was outside this check. The sampled chart can miss daily extrema.

Common winners, overlapping losses and dependence on 2024 undermine independent replication. Excluding those losses or engineering exits after seeing them would reuse the evidence. The activity mismatch is a design constraint and supplies no new return hypothesis. **Close Phase 2B without a successor experiment.** Preserve paper mode, disabled orders, enabled kill switch and sealed validation.
