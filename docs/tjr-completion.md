# TJR completion audit · 19 December 2026

[Twenty original passages and eight review decisions](tjr-completion-evidence.md) are stored under ruleSnapshot.completion on the existing v1 draft. The component review path preserves this field. The dashboard's eight component approvals do not approve these proposals. The code digest pins the reviewed candidate file. No runner consumes this field.

The audit checked section coverage against 2,623 analysis rows across 16 lessons. Keyword screening matched 932 sections and 332 of 507 findings. These counts describe retrieval, not independent support. Structured caption timestamps take precedence over spoken clock times. No finding status changed.

The [short preview](../src/lib/learning/tjr-candidate.ts) is an offline decision function. It requires validated single-series observations, confirmed anchors and event times, session eligibility, zone state, and risk inputs. Its reference close is hypothetical. It returns HOLD on missing inputs or failed checks. A successful preview is review-only. The management helper reports subsequent bar touches. Dual touches remain indeterminate and must block scoring. No modeled fills, fees, slippage, longs or automated swing selection. The strict sequence, same-day constraint, cutoff, buffer, single target, rounding, combined reductions and nominal risk veto require explicit review. Nominal stop distance does not cap a gap loss.

## Historical comparison

Offline snapshot .local/readiness-1797688698135, ending December 18. SPY, QQQ, AAPL, NVDA, TSLA and MSFT. Each candidate uses one instrument and one interval throughout. Check identity, ordering, OHLCV and exact scheduled starts on the observed UTC grid, including short first or final bars. Use first open, maximum high, minimum low, final close and summed volume. Compare by session date. Never substitute native daily values. The observed four-hour grid changes bar count with daylight saving time.

| Input | Complete symbol-days | Different from native daily | Largest absolute difference USD |
| --- | ---: | ---: | ---: |
| 1 minute | 6 | 6 | 0.59 |
| 5 minutes | 30 | 29 | 0.59 |
| 15 minutes | 30 | 29 | 0.59 |
| 1 hour | 126 | 123 | 1.59 |
| 4 hours | 384 | 369 | 1.59 |

All common closes matched the hourly reference. For example, SPY on December 18 closed at 727.36 intraday versus 727.39 daily. This isolates a series difference. The files cannot identify adjustment, auction, filtering or revision policy. Retain original request settings and compare provider metadata and closing prints on a matched refresh before attributing cause.

Each derived four-hour-based daily series passed inspectSeries with 64 completed sessions, zero invalid bars, zero gaps or missing sessions, and 20 aligned holdout observations. These checks cover daily structure only. One minute covers just one session per stock. The archive cannot replay the illustrated lower-timeframe workflow over this history. A longer synchronized intraday series with session definitions and validated anchors is required. Keep daily release timing and all existing validation gates.

Reproduce from the project root using an empty temporary directory. The scripts do not import derived prices into MySQL.

```sh
snapshot=.local/readiness-1797688698135
output=$(mktemp -d)
python3 scripts/tjr-close-audit.py "$snapshot" "$output"
export TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}'
node -r ts-node/register/transpile-only scripts/tjr-series-check.ts "$snapshot" "$output"
```

The Python output lists symbol, interval minutes, accepted sessions, rejected sessions, daily overlaps, daily differences, maximum absolute difference, hourly overlaps and hourly differences. The TypeScript output lists symbol, bars, invalid bars, gaps, missing sessions, aligned observations, holdout size and sessions checked.
