# GHØST contextual prediction assessment

[Learning Center](http://127.0.0.1:3001/?page=learning-center) polls the existing local assessment route every 15 seconds. Only progress and released aggregate scores are sent to the browser. The previous market reconstruction assessment and human review queue stay separate.

## Frozen cohort and disclosure

The [development study](intelligence-verification.md) defines the 120 cases, 30-minute three-class endpoint and five comparators. Original packet file SHA-256 is `8a72839138781c2cbd0a743a7591be6d98b55b7c47333bbe3fabce25fec1bcda`. Individual digests remain local. The aggregate hash of newline-joined anonymized request bodies is `1952d3cef0b5b9d107955e695e64b5cfc6edf01a27ab40ac0bbaf90a268e727f`.

Only the forecast instructions, structured output format, anonymized observations and supplied transcript excerpts are sent to Grok 4.3. Remove primary and peer symbols, IDs, dates, source titles and calendar times. Rebase all prices to a cutoff close of 100 and timestamps to minutes from cutoff. Map temporary E references to the original passage IDs locally. No tools, account state, prices after cutoff, class labels, comparison scores, historical judgments or answer keys are included. The API key is used only in the HTTPS authentication header for the fixed xAI endpoint. Redirects are disabled.

## Operation

The local launcher starts the dedicated worker when the authorization exists and results are absent. A loopback lock prevents concurrent workers. Recheck authorization, paper mode, disabled orders, emergency stop and shared usage before each dispatch. Respect the shared USD 0.50 UTC day cap, six per minute, USD 1.40 assessment cap and 120 unique cases. Use an input reservation of at least serialized bytes plus 1,024 and a maximum 512 output tokens. Charges use provider ticks. A budget refusal precedes dispatch and waits until reset. The machine must be awake to run.

Keep the ignored .local/context-run directory and .grok-usage ledger together. Each external call requires an exclusive digest claim linked to a reservation. Save raw answers before reconciling receipts. A claim with no receipt blocks replay. Never remove a claim or repeat an uncertain dispatch. The worker exits on completion, an unrecoverable check or cumulative limit. The read-only command `python3 -B scripts/context-audit.py` verifies uniqueness, charges and rate.

## Release and interpretation

After 120 validated forecasts the worker runs the offline scorer. The report includes balanced accuracy, per-class precision, recall and false positives, mean one-vs-rest Brier, ten-bin calibration error, and five paired Brier gains. Positive gain favors Grok. Apply Holm at 5% to two-sided tests with 99,999 sign draws across 24 chronological five-session blocks. Statistical improvement against random alone cannot establish superiority over stronger benchmarks. No tuning or independent validation.

At case 41, the model supplied a valid probability distribution with explanations and no citation. Before scoring, the assessment was amended to retain complete numeric predictions despite empty reference lists. Uncited replies fail evidence compliance and are counted. The original default validator still rejects them. No answer edits, substitutions, reruns, or changes to the outbound packets. The evidence file retains support, conflict, uncertainty and supplied passages. Topic mentions are descriptive. A valid passage ID does not verify its interpretation.

[Released report](../.local/context-run/report.md) · [Metrics](../.local/context-run/paired-metrics.csv) · [Class metrics](../.local/context-run/paired-classes.csv) · [Paired tests](../.local/context-run/paired-increments.csv) · [Evidence review](../.local/context-run/evidence-review.json)

## Observed outcome · 21 December 2026

The worker finished and exited with 120 unique provider receipts, USD 0.32099115 billed to the new assessment and no outstanding reservations. Shared daily spending finished at USD 0.47469045. Peak throughput was five per rolling minute. The live run finished within one UTC day. Budget-reset recovery was tested with an isolated clock and provider.

Grok scored 37.54% balanced accuracy and 0.204764 Brier. Its improvement over random did not survive correction. All four nonrandom benchmarks had significantly better Brier scores (Holm-adjusted p = 0.01730 each). Grok gave the bearish class a mean probability of 34.42% against an observed share of 14.17%. The bullish class was never a maximum, even before tie-breaking. All six ties involved bearish versus range. There is no demonstrated incremental probability advantage in this cohort.
