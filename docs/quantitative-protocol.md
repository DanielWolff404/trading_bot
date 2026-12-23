# Quantitative Intelligence · development protocol

21 December 2026. Fixed before fitting. Exploratory offline evaluation only. No strategy, tuning, live decisions, broker or model approval. Use the existing hash-pinned six-instrument archive through 18 December and the previous cutoff IDs and endpoints. All sessions have prior research exposure.

* Score 30-minute bearish/range/bullish regime and upside liquidity target before protective stop. Keep the existing definitions, same-bar pessimism and no-hit negatives. Use 30-minute strides within session, synchronized instruments and no future day information. First 60 dates train, then six expanding folds of 20 dates. Purge training labels ending at or after the first held-out cutoff. Never split one date across folds.
* Compare original seeded random, expanding majority, momentum, reversal, deterministic intelligence and geometry. Hard baseline calls and probability estimates follow the original protocol. Use the same evaluation cases. No AI forecasts or responses. Logistic regression, random forest, XGBoost and LightGBM each get three fixed input sets. Ordinary statistics include symbol and trailing regime. Add geometry separately before adding structure, liquidity, gap and divergence features. TJR-derived encodings are experimental conventions. Unknown SMT, geometry and prior levels remain missing. Imputation, missing indicators and scaling fit only on training data. No feature selection, hyperparameter search, fitted probability calibration or cutoff selection.
* Primary score is mean one-vs-rest Brier. Pair daily loss sums in 24 five-session blocks across instruments with 99,999 common seeded sign draws and a two-sided plus-one test. Holm correction over both endpoints, four families of learners and nine comparisons each (72 tests). Compare full to all six benchmarks, full to ordinary, full to ordinary plus geometry, and ordinary plus geometry to ordinary. Positive gain favors the added model. Report balanced accuracy, per-class precision and recall, ten-bin calibration, chronological dispersion, in-sample optimism and descriptive permutation importance. No model selection based on these results.
* Report a long-only forward-return diagnostic for the maximum label (bullish or target first). Next bar open through final close, no position overlap within instrument. Use an isolated 10,000 DKK cash equivalent with retained USD and whole shares, fixed estimated settlement both ways. Initial FX fee reduces buying power, excluded from per-window returns. No stop execution, shared portfolio or compounding. Concurrent rows cannot be summed. Cash earns zero. Report absent calls as missing. No economic inference solely from forecast accuracy.

## Local reproduction

Tested on macOS arm64 with native Python 3.9.6 wheels and keg-only Homebrew libomp. The pinned environment is separate from application dependencies. Research can be rerun offline once dependencies are installed. Keep the existing prediction and geometry files in place. The read-only dashboard endpoint never launches training.

```sh
brew install libomp
python3 -m venv .local/quant-env
.local/quant-env/bin/pip install --only-binary=:all: -r scripts/quant-requirements.txt
node -r ts-node/register/transpile-only scripts/quant-data.ts
.local/quant-env/bin/python -B scripts/quant.py
PYTHONPATH=scripts .local/quant-env/bin/python -B tests/quant_validation.py
```

The feature generator imports the archive allowlist and hash check. The scorer pins the exported feature file and reconciles each evaluation ID, day, cutoff and outcome against historical replay. It reads only the existing development benchmarks, no Grok answers. The report endpoint validates and serves aggregate metrics without raw market data. Changed inputs require explicit review before updating a hash.

## Implementation details

- Ordinary observations use close returns over 1/5/15 minutes and since open, last volume and volume relative to the preceding 19 bars, 20-bar RMS changes, 14-bar ATR, session typical-price VWAP, 5/20-bar mean distances, session minute, trailing 20-bar path efficiency class, peer five-minute return and symbol dummies. The peer is SPY except QQQ for SPY.
- Geometry measures the distance in basis points to the nearest untouched confirmed overhead swing or previous session high and latest confirmed swing low below the close, plus their ratio. The full model also uses swing trends across three timeframes, previous extremes, latest sweep, BOS and opposing structure shift, active FVG and inverted gap counts, paired divergence, equilibrium distance and confirmed continuation. Mixed or unresolved trends encode no directional vote. Distances are relative to the cutoff. These operational definitions are experimental.
- Annualized performance is undefined for isolated windows. Forward costs use the existing fixed-price settlement model, adverse rounding, 1.5 bp spread/slippage allowance each way, estimated commission and regulatory fees, and a 7 DKK/USD research rate. Size is calculated at the next available open under cash constraints and never enters model features. The diagnostic is conditional on a positive prediction. It is not a forecast of portfolio P&L or a claim that the barrier payoff was captured.
- All models use training-only median imputation with missing indicators and standardization. Logistic regression uses C = 0.25. Random forest uses 100 trees, depth 6, minimum leaf 40. Boosting uses 64 trees, depth 3 and learning rate 0.05. XGBoost minimum child weight is 15. LightGBM uses eight leaves and minimum 40 observations per leaf. Fixed seed 381006. The six fold training Brier scores are averaged without weighting. The pooled test score weights each observation equally.
- Importance is the change in held-out Brier after one seeded within-fold row permutation per original input, jointly for symbol indicators. It can reflect correlated inputs or implausible combinations and does not establish causality. Importance is never used for selection. The 24 blocks keep contemporaneous instruments together. Sign symmetry and limited long-range dependence are assumptions. Repeated historical exposure and the absence of independent validation preclude a generalization claim.

[Dashboard](http://127.0.0.1:3001/?page=quantitative-intelligence) · [Study results](quantitative-results.md)
