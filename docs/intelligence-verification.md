# GHØST intelligence verification · 21 December 2026

## Human review

[Open the local reviewer](http://127.0.0.1:38761/). To restart from the repository root run `node -r ts-node/register/transpile-only scripts/independent-review.ts`. Use a trusted local machine with one independent human reviewer per case. The service binds only to loopback. It relies on operator identity attestation, with no external identity verification. It has no model or broker calls. Never use automation to submit real judgments.

The original 100 responses are complete. Review 38e59110 and rubric f10a5309 were verified. At preparation, no blind notes or human scores existed. All 6 BUY and 9 SELL responses and 81 of 85 HOLD responses had at least one mismatched mechanical field. Five SELL and 25 HOLD responses had at least one inexact quotation. These checks do not determine the quality of the action or establish critical errors.

1. Inspect the original completed bars and lesson material. Record a reading, plausible alternatives and supporting evidence before revealing any answer. Saving is permanent. Unsaved fields are lost on navigation.
2. Compare Grok with the deterministic observations and original captions. Grade each of the 16 dimensions and uncertainty with a reason. Check every claim against the supplied excerpt and its surrounding context. Include disagreement type and case-specific reasons in each finding. A mechanically wrong citation cannot earn supported credit. Evaluate HOLD against the missing conditions and SELL as educational only.
3. Check invalidation, stop and target sides, false opportunities, unsupported inference, invention and future leakage. Record each risk finding separately. Finalization writes once to the existing blind and judgment format. No rubric, response or strategy file is edited.
4. Run `node -r ts-node/register/transpile-only scripts/independent-summary.ts` to report reviewed denominators, fully supported fractions, citation semantics, findings and action-specific critical cases by stratum including the 25 ambiguous cases. Keep [original mechanical results](../.local/market-audit/objective-100.md) as a snapshot.

## Incremental value of five-minute momentum

Original [development protocol](prediction-protocol.md). No tuning or trading. One-minute closes through the cutoff only. Original 30-minute upper liquidity target and latest confirmed swing-low stop. No hits and ambiguous touches count as negative. The 8,077 scored examples start after 60 training sessions. Six expanding fits each predict the next 20 sessions across all instruments. Uniform, majority, momentum and intelligence use the unchanged original daily scoring stream.

Geometry uses log distances in basis points, total width, signed log ratio, absolute log ratio and a bounded ratio transform. The controlled model adds log RMS one-minute price change in basis points over 20 bars, volatility-scaled distances, time since open in 30-minute categories, instrument and trailing 20-bar efficiency regime (±0.20). Momentum is the original binary positive five-minute move. The frozen fitting procedure uses multinomial logistic regression with ridge 0.001 excluding intercept, 180 full-batch steps at 0.15 and maximum probability classification. This is a fixed exploratory model, with no claim of functional completeness or causal identification.

| Model | Balanced accuracy | Mean Brier | Calibration error |
|---|---:|---:|---:|
| Momentum | 61.236% | 0.228351 | 0.03136 |
| Geometry | 69.227% | 0.189688 | 0.02984 |
| Geometry + momentum | 69.242% | 0.189748 | 0.03026 |
| Controlled | 69.430% | 0.189024 | 0.02457 |
| Controlled + momentum | 69.466% | 0.189093 | 0.02490 |

Positive momentum put the target closer than the stop in 64.63% of cases versus 23.57% otherwise. Median target/stop distances were 9.49/14.75 bp versus 14.37/6.27 bp. Target-first rates were 50.40% versus 28.91%. This association is consistent with relative proximity explaining much of momentum's apparent advantage.

Adding momentum worsened controlled Brier by 0.000069 overall and by 0.000019 and 0.000120 in chronological halves. Balanced accuracy changed by −0.012 and +0.073 percentage points across halves. Two-sided sign randomization of paired Brier differences used 24 five-session blocks, all instruments together, 99,999 seeded draws and Holm adjustment over two incremental tests. Adjusted p = 0.07662 for both. No reliable incremental benefit demonstrated. Dependence across blocks, prior development exposure and the chosen feature transformations limit inference. The controlled positive predictions averaged −0.79 bp at 30 minutes. Barrier prediction does not establish attractive payoffs.

## Blinded contextual study

All 120 original packets matched regenerated digests and context levels. One regime classification per session. 17 bearish, 77 ranging and 26 bullish labels stay in the local evaluation process. No future observations, scores or model comparisons belong in requests. Only use the pre-existing blind packets, with 38 timestamp-verified excerpts and independent observations. Original timestamps may allow historical recall. Twenty-four cases lack at least one barrier. Geometry uses missing indicators and zero placeholders there. No cases were dropped.

| Model | Accuracy | Balanced accuracy | Brier | ECE | Mean entropy, bits | Summed class FP |
|---|---:|---:|---:|---:|---:|---:|
| Seeded random | 33.33% | 33.45% | 0.22222 | 0.20556 | 1.585 | 80 |
| Historical majority | 64.17% | 33.33% | 0.17481 | 0.03260 | 1.362 | 43 |
| Momentum | 30.00% | 38.00% | 0.17529 | 0.02933 | 1.362 | 84 |
| Geometry | 64.17% | 33.33% | 0.17321 | 0.04202 | 1.345 | 43 |
| GHØST | 35.83% | 34.58% | 0.17446 | 0.04052 | 1.359 | 77 |
| Grok | Pending authorization | — | — | — | — | — |

Majority and geometry always predicted range. Summed class FP equals total errors. Brier and ten-bin ECE average one-vs-rest scores. Entropy measures probability dispersion. Historical conditional probabilities may disagree with hard momentum or intelligence calls. Independently review Grok's explanations and uncertainty before drawing conclusions. Compare future Grok Brier improvements in a separate five-test Holm family. The 120 cases cannot establish independent generalization.

[All metrics](../.local/advantage/metrics.csv) · [Per-class false positives and returns](../.local/advantage/classes.csv) · [Paired increments](../.local/advantage/increments.csv)

## Offline reproduction

```sh
node -r ts-node/register/transpile-only scripts/advantage-data.ts
node -r ts-node/register/transpile-only scripts/advantage-fit.ts
python3 -B scripts/advantage_score.py
PYTHONPATH=scripts python3 -B -m unittest discover -s tests -p 'test_*py'
```

With a future separately authorized complete reply array, run `python3 -B scripts/advantage_score.py replies.json`. This offline scorer validates the packet digests, probability vectors, citations and explanations, and writes separate paired tables. No dispatcher is included.

[Published Grok 4.3 API pricing](https://docs.grok.com/developers/models/grok-4.3) is $1.25/M uncached input and $2.50/M output. The 1,823,236 packet bytes at an assumed 2.5–4 bytes/token plus 500 framing tokens per request and 512 output tokens give $0.80–$1.14 total. The central 3-byte estimate is $0.99. Actual tokenization is unverified. Proposed separate limit $1.40, at most 120 unique requests, $0.50 per UTC day and six per minute. Reserve for up to 8,192 input and 512 output tokens per case ($1.3824 total). Check actual token limits and pricing before dispatch. Stop on over-limit or uncertain receipts. Do not retry or truncate to fit. No spending authorization is implied.
