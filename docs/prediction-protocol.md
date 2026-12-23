# Market prediction validation · development protocol

21 December 2026. Definitions fixed before measuring scores. No orders, sizing, strategy optimization, provider dispatch or validation dates. All 180 dates were previously used in research. Treat this as a test of implementation and exploratory associations. No independent holdout claim.

Use the hash-checked six-symbol regular-hours archive. Predict at the end of 30 minutes from the session open and at subsequent multiples of each horizon. Only completed bars including the cutoff are visible. Require the full future window in the same session. Use the first 60 sessions for historical counts, then score two consecutive blocks of 60. Update counts only after all symbols for a session finish. Preserve unknown evidence.

## Endpoints

- Direction at 5, 15, 30 and 60 minutes is up or down relative to the cutoff close. Report exact ties separately and exclude them from directional metrics.
- Thirty-minute regime is bullish if net movement divided by total absolute one-minute movement is at least 0.20, bearish at or below −0.20, otherwise ranging. Flat paths range.
- Thirty-minute liquidity event is a high reaching the nearest untouched confirmed swing high or prior regular-session high above the current close. No eligible level means no example.
- Thirty-minute barrier event uses that same target and a latest confirmed swing low below the cutoff close. Target first is positive. Opening prints take precedence, ambiguous intrabar touches count against target first, and neither touched counts as no. Report these counts. No hypothetical positions.
- Every five minutes, check for strict closing breaks of the previous 20-minute range in either direction. Retain the first eligible break then skip overlapping 15-minute windows per instrument. Continuation requires a final close beyond the broken boundary, otherwise classify as failed continuation. Separately count outright direction reversals. No profit labels.

## Comparators

Seeded uniform hard predictions, expanding historical majority, trailing five-minute momentum, its opposite and a frozen interpretation of existing deterministic observations. For regime, momentum uses trailing five-minute path efficiency with the same threshold. Intelligence gives one signed vote each to current swing trend, 5m and 15m structure, latest BOS or sweep direction, and confirmed continuation direction. Conflicting events cancel within a category. Positive and negative sums predict direction, zero predicts range for regime. Binary direction ties fall back to the historical majority. Event predictions require a directional vote toward the level or in the direction of the break. Zero votes predict no event. These are experimental mappings, not TJR prescriptions or optimized entry rules.

The random distribution is uniform. Majority probabilities use previous-day cumulative class frequencies. For other forecasters, estimate probabilities by previous-day cumulative class frequencies conditional on their hard call. Use add-one smoothing. Keep hard calls unchanged, even if a historical probability contradicts them. Report mean one-vs-rest Brier score and ten-bin probability calibration error averaged over classes, class-wise reliability, false counts, precision and recall. Undefined precision is marked missing and contributes zero to macro precision. Balanced accuracy averages recalls. Report arithmetic close-to-close returns in basis points by predicted class and mean signed movement (up or yes positive, down or no negative, range zero, breakout relative to side). No trading cost or fill interpretation.

Pool only disjoint windows within each symbol and endpoint. Group all symbols by session and use 24 consecutive five-session blocks for paired sign randomization of balanced accuracy differences. Weight by pooled inverse class counts. Compare intelligence against each of four benchmarks over eight endpoints. Apply Holm family-wise adjustment at 5% over all 32 two-sided tests with 99,999 common seeded sign draws and plus-one correction. Report both chronological blocks. Serial dependence, correlated endpoints, earlier exposure and the block symmetry assumption limit inference. No method is selected on these results.

## Reproduction and blind comparison

Run from the repo root with local development data and a read-only knowledge lookup. Results in .local/prediction are regenerated. Original assessments and economic reports remain separate.

```sh
node -r ts-node/register/transpile-only scripts/prediction-data.ts
node -r ts-node/register/transpile-only scripts/prediction-evidence.ts
python3 -B scripts/prediction_score.py
python3 -B scripts/prediction_pair.py
PYTHONPATH=scripts python3 -B tests/test_prediction.py
```

Seed 381006 drives both random baselines and a separate randomization stream. Ties in counts choose the lowest index. Binary 1 means up, level reached, target first or continuation. Regime indices 0 to 2 mean bearish, range, bullish. `metrics.csv` sums false positives across labels, equivalent to errors. Use classes.csv for positive-specific error rates and returns. `calibration.csv` has occupied bins only. Historical calibration pools symbols separately by task and raw signal including neutral. Momentum and reversion can have identical calibrated distributions because they exchange signal names. A small calibration error alone can reflect nearly constant base probabilities.

One 10:30 ET example per scored session rotates symbols. Only blind.ndjson contains complete candidate inputs. Keep observations.ndjson, pair-key.json and all scores private. Never pass any outcome file to a model. Each packet includes all 38 timestamp-checked excerpts as untrusted educational context. The regime definition and scoring mappings are experimental. A future authorized offline response array can be compared using python3 -B scripts/prediction_pair.py replies.json. Use one response per digest with no retries based on quality. Compare the deterministic hard classification against maximum Grok probability, plus probability scores on identical cases. This small secondary comparison is descriptive. Timestamps can expose dates to a pretrained model, so historical recall cannot be excluded. Require independent human review of relevance, contradictions and citation support before interpretation. No dispatch or approval mechanism exists here.
