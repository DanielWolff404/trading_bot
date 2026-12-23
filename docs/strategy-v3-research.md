# GHØST v3 research framework

20 December 2026 · offline development study · no executable strategy

The first research question is whether a candidate offers sufficient net reward after costs. On the corrected original-cost sample, none of 366 entries had a net target as large as the planned loss. Selecting more indicators cannot establish that the economics work.

## Architecture and decision authority

1. **Inputs.** The offline study reads the corrected shared-portfolio development ledger and checks 180 synchronized regular-hours schedules for SPY, QQQ, AAPL, NVDA, MSFT and TSLA, April 6–December 18. It validates contract IDs, session coverage including half days, completed OHLCV and the archive digest. Missing history stays unknown. No reserved candles are requested.
2. **Observations.** [The calculator](../src/lib/research/intelligence/observe.ts) consumes session prefixes only. One-minute bars carry start times. Confirmation times and cutoffs are UTC milliseconds. A pivot is unavailable until both right-hand bars have closed. The caller supplies session-aligned bars, the paired instrument and the preceding complete regular session. No gaps are constructed across sessions.
3. **Independent numbers.** The existing shadow cost calculator prices entry, target and estimated stop liquidation for the observed whole-share quantity. The [example packet](../.local/intelligence/sample.json) contains computed facts, source excerpts, uncertainty instructions and response schema. It contains no future outcomes or credentials. The example uses an existing simulated entry, so it cannot serve as a blind test of whether to initiate a trade.
4. **Educational assistance only.** Updated 21 December after the [context assessment](context-assessment.md). The [offline adapter](../src/lib/research/intelligence/review.ts) accepts educational summaries, source-linked evidence, conflicts and uncertainty. It rejects proposal fields. Grok has no forecast, scoring, ranking, trade, approval or risk authority. Historical assessment outputs stay archived. Local quantitative research consumes independent observations only.
5. **Risk.** The adapter preserves deterministic rejection reasons and returns HOLD unconditionally. There is no order path or strategy registration. Any future approved experiment must use the existing [shadow risk and execution code](../src/lib/shadow/engine.ts) for costs, whole shares, cash, combined risk, limits and liquidation. A suggestion cannot supply or override levels, size, approval or risk. SELL cannot initiate a short. Protective exits must run independently of AI availability and entry filters.

## Verified lesson evidence

The study rechecked 37 verified knowledge-base quotations against their source timestamps and separately checked the internal liquidity passage at 51:59. See the [indexed sources](../.local/market-audit/references.json), [timestamped lesson review](tjr-completion-evidence.md) and [previous concept audit](market-understanding-audit.md). Verification establishes what was said. It does not validate the trading rules.

| Lesson | Evidence relevant to research |
|---|---|
| How To Find Daily Bias 2:21 | Higher-timeframe downtrend and downside liquidity draws support a bearish example. |
| Advanced Liquidity Concepts 32:43, 33:46, 51:59, 53:29 | Prior-day and session levels, external highs/lows, internal imbalances and potential direction after a sweep. |
| Break of Structure Explained 2:07–2:45, 4:41–4:50 | Swing sequences and a strict closing break. A wick or equal close cannot establish the break. The material does not justify requiring two separate events for shift and BOS. |
| Fair Value Gaps Explained 4:20, 7:48, 27:34–27:43, 32:35 | Three-candle wick geometry, previously balanced gaps and multiple stacked zones. |
| Inverse Fair Value Gaps Explained 7:17, 9:12 | Opposite-edge closes can change the interpretation of a gap. |
| SMT Divergence Explained 4:48, 7:06 | Relative swings and trend context. |
| Equilibrium Explained 3:07, 5:56, 6:56 | Midpoint of an identified recent swing. |
| Strategy Explained 12:45, 32:37–34:26, 35:52–36:52 | Alternative changes of flow and responses at continuation areas. A touch alone is insufficient. |
| Time Theory Explained 5:17, 9:28 | An illustrative 09:50–10:10 period with qualifications. |

## Experimental assumptions requiring review

- A significant swing is a strict two-left, two-right pivot. The last two confirmed highs and lows define trend. Five- and fifteen-minute bars start at the session open. A directional bias requires trend plus a single remaining matching prior-session draw. If both draws remain or neither remains, bias is unresolved. This is a regular-hours proxy. Daily, Asia and London context is absent.
- External levels are prior regular-session extremes. Touch consumes a draw. A sweep is a first strict wick through the latest confirmed pivot with a close back at or inside it. Price cannot prove order inventory. BOS uses the first strict closing break of the latest confirmed pivot. A break against established trend is marked as a possible market structure shift. Mixed trend leaves the shift unknown.
- Internal liquidity uses unfilled original FVGs. Each zone tracks creation, first overlap, full wick traversal, strict closing inversion, inverse retest and retirement. A filled zone can still have a geometric inversion recorded. No assumption of tradability follows from that record.
- Relative divergence compares two exact-time paired pivots. A lower low against a higher peer low or the mirrored higher high against a lower peer high is recorded separately from trend. Equality does not qualify. Unaligned peers produce unknown. SPY uses QQQ, all others use SPY. These pairings are unverified proxies.
- Equilibrium uses the latest unambiguous opposite pivot pair. Below and above the midpoint are discount and premium only within the leg. Prices beyond the leg are outside. These anchors need independent annotation.
- One continuation hypothesis looks for BOS **or** IFVG within 20 prior minutes, then an equilibrium touch **or** first partial FVG retest, then a later close through the touch candle's high or low. Both directions are research observations. Mirroring a short example into a long rule is unverified. Neither SMT nor sweep nor higher-timeframe alignment is a universal prerequisite.
- The five-close false-breakout outcome is a retrospective label. Only breaks already failed by the observation cutoff appear in a packet. Labels and net results are written separately.

## Development findings

[Per-entry diagnostics](../.local/intelligence/diagnostics.csv) cover the 366 corrected original-cost entries. These are selected trades, not all opportunities. Their outcomes overlap in time. Conditioning on subsequent failure cannot be used to predict failure at entry.

| Observation | Result | Interpretation |
|---|---|---|
| Close back at or below pre-break 20-bar high within five bars | 149/364, two right-censored | 137/149 stopped versus 72/215 without a return. A stop can precede this label. |
| Fresh swing BOS | 124/366 | 74/124 stopped versus 137/242 without this observation. |
| Alternative continuation response | 35/366 | 19/35 stopped versus 192/331 without it. Small selected sample. |
| Five-minute structure | 39 up, 45 down, 48 mixed, 234 unknown | Session-local history limits coverage. |
| Fifteen-minute structure | 6 up, 7 down, 9 mixed, 344 unknown | Only one bullish bias with a matching unopposed draw. No defensible directional ranking. |
| Net target / planned net loss | Median 0.194, zero at or above 1 | Original $1 each side, 7 DKK/USD, adverse rounding and original friction. A gross 2R target does not deliver 2R after these costs. |
| Intraday closure | [Previous controlled replay](shadow-execution-audit.md) lost 5,368.44 DKK vs 5,502.77 with overnight positions | No overnight excess losses in that intraday sample. The strategy remained unprofitable. |

| New York entry time, end exclusive | Entries | Stops | Net DKK |
|---|---:|---:|---:|
| 09:50–10:10 | 79 | 46 | −1,206.10 |
| 10:10–12:00 | 198 | 115 | −2,883.23 |
| 12:00–14:00 | 66 | 37 | −942.69 |
| 14:00–session close | 23 | 13 | −470.75 |

The first eligible minute was 09:51. No window is selected. Removing trades changes later cash, risk and eligibility, so subgroup totals are not counterfactual portfolio performance.

## Controlled development plan

Freeze definitions and test fixtures before each run. Keep the existing execution repair, symbol order, 10,000 DKK shared book, 0.5% planned risk, 1% daily lock and three-long cap. Keep the original cost model as control. Report retained-USD and pricing sensitivities separately. Use the existing 180 development dates in chronological blocks of 60, keeping positions and equity continuous. All blocks have already been studied. None substitutes for independent validation.

| Question | Paired comparison | Primary checks |
|---|---|---|
| False breakout | Immediate breakout versus one additional completed close above the frozen level, enter only on the following available open | Failure at a common horizon from the original signal, expiry, delay, missed moves and censoring |
| Confirmation | Original entry versus separate BOS and IFVG branches, each with a subsequent response | Blind sequence agreement, missed valid setups, false positives and sample counts |
| Alignment | Session-only context versus separately labeled previous completed session structure | Coverage, conflicts, age and blinded directional agreement. Never stitch overnight candles into a gap. |
| Economics and HOLD | Existing positive net target rule versus an experimental minimum 1 net R and an always-HOLD control | Eligibility, avoided losses, missed winners, realized R, costs, drawdown and risk overruns. A zero-trade arm has no measured win rate. |
| Session and carry | All regular hours versus the lesson window, separately compare scheduled liquidation with overnight carry | Exposure, gap losses, daily locks, missed exits and early-close handling |
| AI contribution | Deterministic-only facts versus the same facts with independently reviewed interpretation | Accuracy by concept and stratum, supported citations, critical errors, uncertainty and justified HOLD. Requires separate authorization before inference. |

Report missing data separately from negative evidence. Show denominators by symbol and time block, paired changes and uncertainty clustered by session. Do not select thresholds after inspecting outcomes. If data are too sparse, report the comparison as inconclusive. Require full reruns with shared cash for altered entries. Treat unsupported numerical reasoning, future leakage, stale data and deterministic risk vetoes as HOLD conditions for new research proposals.

## Review and release conditions

The frozen 100-case assessment retains rubric f10a5309 and review 38e59110. This framework never changes those requests. After all responses and objective grades are present, an independent human must register blind interpretations before reveal and document judgments, alternatives, semantic citations and critical risk findings under the [rubric](market-audit-rubric.md). Record counts cannot establish reviewer independence. Human sign-off must assess conflicts, source adequacy and unresolved safety issues. No aggregate pass mark or automatic approval is inferred. Strategy design, any new paid AI work, validation access and activation remain separate decisions.

Reproduce the offline diagnostics with the following command. It reads local knowledge, assessment status and development data, and writes only the separate intelligence directory.

```sh
node -r ts-node/register/transpile-only scripts/intelligence-study.ts
```
