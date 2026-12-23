# GHØST quantitative intelligence · 21 December 2026

No full learner significantly improved probability forecasts over the geometry benchmark on either task. No learner showed a reliable benefit from adding the remaining TJR features once geometry was present. Results are exploratory and apply to these labels and configurations.

The [protocol](quantitative-protocol.md) specifies six expanding chronological folds. Brier and calibration error (ECE) are lower when better. Precision and recall below refer to the positive class. Gross and net returns are conditional forward basis points per isolated cash-funded observation. A dash means no calls.

## 30-minute regime · bullish class · 8,604 cases

| Model | Balanced accuracy | Precision | Recall | Brier | ECE | Calls | Gross bp | Net bp |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| random | 33.54% | 19.64% | 33.17% | 0.22222 | 18.20% | 2831 | -0.36 | -22.55 |
| majority | 33.33% | — | 0.00% | 0.18508 | 1.06% | 0 | — | — |
| momentum | 33.55% | 19.74% | 37.71% | 0.18517 | 1.31% | 3202 | 0.01 | -22.41 |
| reversion | 32.40% | 18.90% | 36.63% | 0.18517 | 1.31% | 3248 | -0.65 | -22.91 |
| intelligence | 32.30% | 18.72% | 32.88% | 0.18517 | 1.52% | 2944 | -0.87 | -23.32 |
| geometry | 33.33% | — | 0.00% | 0.18585 | 2.40% | 0 | — | — |
| Logistic regression | 33.30% | 0.00% | 0.00% | 0.18674 | 3.14% | 3 | -1.91 | -21.90 |
| Random forest | 33.33% | — | 0.00% | 0.18535 | 1.97% | 0 | — | — |
| XGBoost | 33.35% | 28.57% | 0.12% | 0.18583 | 2.51% | 7 | 8.81 | -16.67 |
| LightGBM | 33.36% | 37.50% | 0.18% | 0.18602 | 2.61% | 8 | 10.57 | -13.82 |

Positive gains favor adding features. Adjusted p-values cover all 72 paired Brier comparisons.

| Learner | Geometry gain over statistics | Holm p | Further TJR gain | Holm p | Full gain over geometry alone | Holm p |
|---|---:|---:|---:|---:|---:|---:|
| Logistic regression | -0.000268 | 0.91440 | -0.000590 | 0.09610 | -0.000881 | 0.80586 |
| Random forest | -0.000008 | 1.00000 | +0.000204 | 0.91440 | +0.000506 | 0.18441 |
| XGBoost | +0.000006 | 1.00000 | +0.000109 | 1.00000 | +0.000026 | 1.00000 |
| LightGBM | +0.000062 | 1.00000 | +0.000022 | 1.00000 | -0.000165 | 1.00000 |

| Full learner | Train Brier | Held-out Brier | Fold range | Top three held-out permutation effects |
|---|---:|---:|---:|---|
| Logistic regression | 0.18378 | 0.18674 | 0.18233–0.18997 | atr (+0.001500), ma20 (+0.001297), return15 (+0.000537) |
| Random forest | 0.18045 | 0.18535 | 0.18139–0.18750 | relativeVolume (+0.000055), volume (+0.000038), ifvgDown (+0.000023) |
| XGBoost | 0.17989 | 0.18583 | 0.18253–0.18824 | ifvgDown (+0.000160), volume (+0.000141), atr (+0.000140) |
| LightGBM | 0.17799 | 0.18602 | 0.18213–0.18891 | volume (+0.000211), stopDistance (+0.000167), ifvgDown (+0.000167) |

## Target before stop · target first · 8,077 cases

| Model | Balanced accuracy | Precision | Recall | Brier | ECE | Calls | Gross bp | Net bp |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| random | 50.42% | 39.94% | 50.52% | 0.25000 | 10.47% | 4039 | -0.34 | -22.52 |
| majority | 50.00% | — | 0.00% | 0.23974 | 2.96% | 0 | — | — |
| momentum | 61.24% | 50.40% | 63.01% | 0.22835 | 3.14% | 3992 | -0.56 | -22.84 |
| reversion | 38.73% | 28.62% | 35.77% | 0.22826 | 2.97% | 3990 | -1.44 | -23.70 |
| intelligence | 50.65% | 40.45% | 34.70% | 0.23972 | 2.95% | 2739 | -1.15 | -23.54 |
| geometry | 69.23% | 63.23% | 62.04% | 0.18969 | 2.98% | 3133 | -0.65 | -23.13 |
| Logistic regression | 69.03% | 61.62% | 64.20% | 0.19581 | 3.79% | 3327 | -1.30 | -23.49 |
| Random forest | 68.94% | 63.24% | 61.10% | 0.19267 | 3.79% | 3085 | -0.76 | -23.17 |
| XGBoost | 69.22% | 63.28% | 61.95% | 0.18913 | 2.36% | 3126 | -1.04 | -23.49 |
| LightGBM | 69.36% | 63.42% | 62.17% | 0.18909 | 2.48% | 3130 | -0.92 | -23.35 |

Positive gains favor adding features. Adjusted p-values cover all 72 paired Brier comparisons.

| Learner | Geometry gain over statistics | Holm p | Further TJR gain | Holm p | Full gain over geometry alone | Holm p |
|---|---:|---:|---:|---:|---:|---:|
| Logistic regression | +0.032332 | 0.00072 | -0.000580 | 1.00000 | -0.006117 | 0.00612 |
| Random forest | +0.029811 | 0.00072 | -0.001748 | 0.00816 | -0.002978 | 0.00957 |
| XGBoost | +0.031598 | 0.00072 | -0.000056 | 1.00000 | +0.000557 | 1.00000 |
| LightGBM | +0.031309 | 0.00072 | +0.000037 | 1.00000 | +0.000600 | 1.00000 |

| Full learner | Train Brier | Held-out Brier | Fold range | Top three held-out permutation effects |
|---|---:|---:|---:|---|
| Logistic regression | 0.18838 | 0.19581 | 0.18592–0.20400 | targetDistance (+0.050657), ratio (+0.021559), stopDistance (+0.013886) |
| Random forest | 0.17959 | 0.19267 | 0.18110–0.20145 | ratio (+0.022887), targetDistance (+0.007233), equilibrium (+0.004670) |
| XGBoost | 0.17996 | 0.18913 | 0.17641–0.19768 | ratio (+0.082546), targetDistance (+0.002590), minute (+0.000253) |
| LightGBM | 0.17954 | 0.18909 | 0.17624–0.19776 | ratio (+0.082622), targetDistance (+0.002707), minute (+0.000231) |

## Interpretation

The full regime models predicted range in at least 8,596 of 8,604 cases each. Near-zero directional recall explains the near-chance balanced accuracy. The tiny bullish subsets cannot support robust return estimates.

Geometry added information about which barrier was likely to be reached first. Once included, the extra TJR features significantly worsened random forest Brier on that endpoint. The remaining incremental tests were inconclusive. The models had lower training loss than held-out loss, particularly random forest. This is compatible with overfitting or distribution changes. No positive-call subset with observations had positive mean returns after estimated costs. The cash benchmark was zero.

Class codes are bearish, range, bullish (0, 1, 2) or other, target first (0, 1). Calibration bins are 0–9 in steps of 0.1.

[Metrics](../.local/quant/metrics.csv) · [Importance](../.local/quant/importance.csv) · [Classes](../.local/quant/classes.csv) · [Reliability](../.local/quant/reliability.csv) · [Folds](../.local/quant/folds.csv) · [Comparisons](../.local/quant/comparisons.csv)
