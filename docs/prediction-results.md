# GHØST prediction results · 21 December 2026

Development only. All six instruments, 60 prior sessions and 120 scored sessions. See [protocol](prediction-protocol.md). No trading simulation. Balanced accuracy in percent follows. Early and late are the two chronological halves for intelligence.

| Task | N | Random | Majority | Momentum | Reversion | Intelligence | Early | Late |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| dir5 | 51051 | 49.69 | 50.00 | 48.64 | 51.40 | 49.93 | 49.83 | 50.01 |
| dir15 | 17109 | 50.27 | 50.00 | 49.65 | 50.31 | 49.89 | 50.19 | 49.51 |
| dir30 | 8576 | 50.56 | 50.00 | 50.66 | 49.40 | 49.69 | 49.94 | 49.36 |
| dir60 | 4291 | 50.80 | 49.41 | 49.47 | 50.97 | 50.31 | 49.49 | 50.94 |
| regime | 8604 | 33.54 | 33.33 | 33.55 | 32.40 | 32.30 | 32.09 | 32.43 |
| liquidity | 8317 | 49.96 | 50.00 | 55.91 | 43.92 | 50.07 | 50.16 | 49.90 |
| breakout | 4688 | 50.12 | 50.00 | 50.00 | 50.00 | 49.68 | 48.82 | 50.58 |
| first | 8077 | 50.42 | 50.00 | 61.24 | 38.73 | 50.65 | 50.50 | 50.75 |

## Deterministic intelligence

Precision, recall, false positives and raw mean forward basis points refer to the indicated predicted class. Breakout returns are relative to the breakout direction. Brier and calibration error (ECE) cover all classes. Lower values are better for both.

| Task | Class | Precision | Recall | FP | Mean bp | Brier | ECE |
|---|---|---:|---:|---:|---:|---:|---:|
| breakout | yes | 55.27% | 56.18% | 1184 | 0.331 | 0.2471 | 0.0001 |
| dir15 | up | 49.59% | 64.07% | 5536 | -0.469 | 0.2502 | 0.0171 |
| dir30 | up | 48.90% | 64.26% | 2830 | -0.836 | 0.2505 | 0.0268 |
| dir5 | up | 49.82% | 64.16% | 16452 | -0.118 | 0.2501 | 0.0101 |
| dir60 | up | 49.21% | 63.59% | 1379 | -1.884 | 0.2504 | 0.0234 |
| first | yes | 40.45% | 34.70% | 1631 | -1.139 | 0.2397 | 0.0295 |
| liquidity | yes | 56.07% | 33.13% | 1208 | -1.119 | 0.2468 | 0.0206 |
| regime | bearish | 19.28% | 34.37% | 2462 | -0.858 | 0.1852 | 0.0152 |
| regime | range | 59.27% | 29.65% | 1063 | -0.801 | 0.1852 | 0.0152 |
| regime | bullish | 18.72% | 32.88% | 2393 | -0.862 | 0.1852 | 0.0152 |

## Interpretation

Four of 32 comparisons survived Holm correction. Intelligence lagged momentum on liquidity by 5.84 percentage points (adjusted p = 0.00060) and target first by 10.58 points (p = 0.00032). It beat reversion on those same outcomes by 6.15 and 11.93 points respectively (same adjusted p values). No advantage over random or historical majority survived. Tests compare intelligence to each benchmark. They do not directly test momentum against chance.

Momentum reached 61.17% and 61.24% balanced accuracy for target first across the two halves. Of 3,992 positive calls, 2,012 reached first and 1,980 were false positives, giving 50.40% precision and 63.01% recall. Those calls averaged −0.59 bp at 30 minutes. Level proximity may explain some predictability. Neither reaching a nearby level nor the closing return measures an executable payoff.

Of 8,077 eligible paired levels, 3,193 hit target first, 4,173 hit stop first, 42 were ambiguous and 669 hit neither. The liquidity test covers upside levels only. Among 4,688 breaks, 2,604 held beyond the level, including 293 that moved back toward it. All 2,084 failures reversed direction. Strict breaks necessarily agree with five-minute momentum, so its continuation call is constant, as is the opposite call for reversion. Excluded unchanged closes numbered 573, 99, 28 and 11 at increasing horizons.

[All models and splits](../.local/prediction/metrics.csv) · [Class metrics and returns](../.local/prediction/classes.csv) · [Reliability](../.local/prediction/calibration.csv) · [Paired tests](../.local/prediction/comparisons.csv) · [Counts](../.local/prediction/counts.csv)

## Assessment status

Review 38e59110 completed 100 unique cases under rubric f10a5309. On 20 December UTC, $0.4826433 left $0.0173567 available, below the $0.01792 reservation. The next UTC ledger day recorded $0.1536993. M077 was saved at 06:19:51 UTC and M100 at 06:26:33 UTC on 21 December. The launcher supports resume and skips completed work. The exact trigger and time between reset and resumption are unresolved. No outstanding claims or additional authorized cases. The authenticated model listing returned HTTP 200. No generation probe was used.

[Mechanical assessment](../.local/market-audit/objective-100.md) shows 558 matches across 1,000 field checks. Exact excerpts matched on 328 of 372 citations. FVG recall was 2/25 and IFVG recall was 0/5. These are reconstruction checks. Independent interpretation, citation support and critical-error review remain pending. The 120 blind regime packets have no Grok responses and no forecast comparison score.
