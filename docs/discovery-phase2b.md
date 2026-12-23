# GHØST Phase 2B • Diagnostic audit • 22 December 2026

**Stop strategy research on this development sample.** None of the three named rules has a positive lower confidence bound against the registered monthly mix. Their drawdowns exceed 15% and independent exposure counts are inadequate. Seven inconclusive and two rejected decisions stand. The analysis below is retrospective and makes no selection.

## Independent calculation

[Phase 2 freeze](discovery-freeze.md) and [original gates](benchmark-preregistration.md) remain unchanged. The audit reads saved daily balances and trades, with the original frozen daily marks, FX and income ledger for attribution. It imports no discovery rules and produces no signals. It uses 112 saved paths through April 2, 2026, 1,318 daily changes from 10,000 DKK including conversion friction in the first return. It excludes the exposed continuation and all independent data.

An independent implementation sums overlapping blocks directly, reconstructing the synchronized starts for seed 20261222. It matches all 360 raw p-values, one-sided 95% lower bounds, adjusted values and mean estimates at lengths 10, 20 and 40 within 1e−12. This is a calculation check on shared inputs. Repetition on the same history provides no additional independent performance evidence.

### Why 360 adjusted values equal one

The family is nine candidates × five controls × eight accounting scenarios. The smallest one-sided raw p is 81/10,001 = 0.00809919 for Tiered gross base rotation versus cash. There were 44 raw values below 0.05. Holm starts at 0.05/360 = 0.00013889. The first scaled value is 360 × 0.00809919 = 2.91571. Every subsequent adjusted value must be at least that running maximum before capping at one. Thus all display 1.0000. This is exact under the chosen method. It gives no probability that the null is true.

Holm controls familywise error under dependence when the individual p-values are valid. Here common holdings and repeated cost assumptions give highly correlated tests. The broad family reduces power. It remains the registered family. With the plus-one estimator and 10,000 resamples only zero exceedances can clear the first hurdle. The smallest observed count was 80. Resampling granularity alone cannot explain this result.

### Effect sizes and uncertainty

Fixed gross base relative to Monthly mix. Mean, standard error and two-sided 95% percentile interval are in basis points per session. IR is the annualized arithmetic information ratio using active daily standard deviation and √252. The final column is the difference of full-period compounded percentage returns in percentage points.

| Rule | Mean | SE | 95% interval | Raw p | IR | Net difference |
|---|---:|---:|---:|---:|---:|---:|
| Momentum | 2.98 | 2.74 | −2.04 to 8.62 | 0.15158 | 0.39 | +52.16 |
| Rotation | 2.20 | 2.08 | −1.73 to 6.41 | 0.15198 | 0.47 | +44.27 |
| Monthly relative strength | 2.38 | 2.78 | −2.87 to 8.03 | 0.19758 | 0.36 | +41.36 |

The additional intervals are marginal, unadjusted diagnostics. The frozen decision used a one-sided 5th percentile lower limit and centered bootstrap upper-tail p with plus-one correction. Even before multiplicity adjustment these three primary contrasts fail. Cumulative wealth gaps can coexist with little precision about the mean daily difference.

The 20-session bootstrap retains dependence inside blocks, but assumes past blocks represent future conditions. Overlapping samples, regime changes and dependence beyond 20 sessions limit inference. Noncircular starts underweight endpoints. The largest absolute resampled-mean offset from the observed mean was 0.259 bp/day across all contrasts. The registered direction check on the mean of draws at 10 and 40 days largely repeats the observed direction. It does not demonstrate significance at either length. No post hoc substitution was made.

### Power sensitivity

Exact power is unknown. To avoid using each observed effect as the alternative, use a 2 percentage point annual arithmetic drift proxy (0.794 bp/day), distinct from the compound CAGR gate. Approximate a one-sided location shift with unchanged noise using each 20-day bootstrap SE. Power = Φ(shift/SE − critical z). The 80% detectable shift equals (critical z + 0.842) × SE. The first Holm threshold is a conservative reference for an individual contrast. This is neither joint power across all gates nor a forecast.

| Rule | Power at 5% | Power at first Holm hurdle | 80% detectable bp/day at 5% | At first hurdle |
|---|---:|---:|---:|---:|
| Momentum | 8.78% | 0.041% | 6.80 | 12.25 |
| Rotation | 10.33% | 0.057% | 5.17 | 9.31 |
| Monthly relative strength | 8.70% | 0.040% | 6.91 | 12.45 |

These normal approximations are particularly uncertain in the extreme tail. They omit the discrete Monte Carlo threshold. Low sensitivity to small advantages does not count as evidence for one.

## Compatibility with low turnover

Reconstructed completed trips and portfolio exits from logged fills. The 100-trip minimum and 20 per full year imply roughly 1.67 completed positions per month every year. With three persistent slots this requires roughly 56% of slots to close monthly on average. The 50 completed exposure episodes require the whole portfolio to go flat approximately once every 26 sessions or faster. Replacing one instrument while keeping another never ends an episode. A permanently invested mandate cannot satisfy that gate regardless of history length. Being flat also does not guarantee statistical independence.

| Rule | Trips by year 2021–25 | 2026 partial | Total | Completed episodes |
|---|---|---:|---:|---:|
| Momentum | 9 / 6 / 5 / 8 / 7 | 2 | 37 | 4 |
| Rotation | 6 / 5 / 8 / 13 / 10 | 6 | 48 | 3 |
| Monthly relative strength | 6 / 11 / 10 / 8 / 9 | 3 | 47 | 0 |

Even weekly relative strength had 114 trips but just one episode and missed two annual minima. Only swing and reversal satisfied the activity gates. Both lost money. All thresholds stand. Inducing turnover to pass would change the experiment.

## Return accounting

The following is an additive DKK bridge, rounded independently. Market is the SPY price change applied to prior invested USD, with open-to-close SPY exposure added or removed on trades. Allocation is the remaining security price P&L, including composition, selection and timing relative to that proxy. This treats even bonds and gold against SPY for bookkeeping and cannot isolate equity beta or causal alpha. FX translates previous USD wealth including cash and receivables at the daily change in DKK/USD. Convert local P&L at current FX. Gross entitlements enter once at ex-date and transfers at payment leave wealth unchanged. Costs include fees, adverse execution and initial conversion friction. Security contributions are a second breakdown of market plus allocation, never added twice.

| Portfolio | Market | Allocation | FX | Income | Costs | Net gain | Gain vs mix |
|---|---:|---:|---:|---:|---:|---:|---:|
| Monthly mix | 4,961 | −1,019 | 560 | 1,039 | −259 | 5,281 | 0 |
| Momentum | 5,238 | 5,450 | 510 | 128 | −828 | 10,497 | 5,216 |
| Rotation | 7,533 | 1,718 | 314 | 1,114 | −971 | 9,708 | 4,427 |
| Monthly relative strength | 6,318 | 3,371 | 374 | 275 | −922 | 9,418 | 4,136 |

All 14 primary portfolio paths reconcile each day within 0.0000001 DKK. Momentum gained 6,469 DKK more from allocation than the mix, giving up 911 of income and 569 of extra costs. Rotation's gap included 2,572 more market exposure and 2,737 more allocation, offset partly by 712 additional costs. Monthly relative strength gained 4,391 more from allocation but earned 764 less income and paid 663 more in costs. Wealth differences reflect compounding on different balances.

### Concentration and peak-to-trough losses

- **Momentum, January 22–April 8, 2025.** Drawdown 28.60%, loss 5,894 DKK, trailing the mix by 4,937 over the same dates. TSLA lost 2,952 and NVDA 2,188. FX cost another 1,003. Full-period gains included NVDA 4,867 and GLD 2,790.
- **Rotation, December 17, 2024–March 10, 2025.** Drawdown 20.04%, loss 4,534 DKK, trailing the mix by 4,535. TSLA alone lost 3,988 and FX lost 660. Full-period gains of 8,155 from NVDA and 4,846 from GLD exceeded the net gain after offsets elsewhere.
- **Monthly relative strength, November 29, 2021–December 28, 2022.** Drawdown 26.67%, loss 3,500 DKK, trailing the mix by 3,821. NVDA lost 2,063 and AAPL 1,216. FX cushioned the decline by 768. Full-period gains included 4,964 from NVDA and 2,884 from GLD.

Common winners and overlapping loss windows weaken any claim of independent replication. This decomposition identifies accounting sources without assigning unverified macroeconomic causes.

## Browser verification and disposition

Inspected the local Quantitative Intelligence page in desktop headless Google Chrome. The [default view](../.local/phase2b/initial.png) shows Fixed gross momentum versus Monthly mix. The [changed view](../.local/phase2b/changed.png) shows Tiered price stress rotation versus SPY. The curve, endpoints, rule text, benchmark statistics, table and annual values update. The decision column retains the primary classification as labeled. Both show 112 paths, 360 contrasts and 0 accepted. The chart samples every five sessions and can omit daily extremes. Use daily ledger marks for drawdowns. Mobile layouts were not audited.

**Recommendation: stop.** The concentration findings were discovered after seeing these outcomes. They do not independently justify a new preregistered strategy hypothesis. The count incompatibility is a research-design finding, and lowering gates or constructing exclusions around these losses would contaminate future testing. There is no basis here for reopening optimization or unsealing validation.

Run `.local/quant-env/bin/python scripts/phase2b.py` from the repository root. See [360 statistical rows](../.local/phase2b/statistics.csv), [attribution by portfolio, year and drawdown](../.local/phase2b/attribution.csv), and [activity counts](../.local/phase2b/activity.csv). The audit verifies the Phase 2 freeze and output checksums before and after calculation.
