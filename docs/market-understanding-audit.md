# GHØST market understanding and strategy logic audit

20 December 2026 · offline reconstruction · no strategy changes

## Finding

The system is asking a very narrow question. It looks for a recent untouched low to be swept and reclaimed, while two confirmed highs and lows already rise on another timeframe and a separate untouched high remains available. It then uses that high for a timed reversal test. The lessons describe several ways price might reach liquidity, show a lower-timeframe change and continue. The current detector cannot represent most of those distinctions. This does not establish that the omitted cases are profitable, or that more signals would be better.

[Original timestamped excerpts](tjr-completion-evidence.md) · [37 matched Knowledge Base records](../.local/market-audit/references.json) · [V1 diagnosis and v2 definitions](ghost-v2.md) · [Review rubric](market-audit-rubric.md)

## What actually filtered the data

V1 SPY had 990 eligible closes. 724 failed bias, six were already tracking a setup and 256 of 260 new checks failed the sweep predicate. Of four setups, two retested the sweep low, one ran out of session time and the December 9 confirmation had no eligible target. None reached sizing or net reward/risk. December 9 was a failure of the specific target definition. Evidence does not establish that no possible draw existed.

For v2 the independent Python count below uses every eligible five-minute close once per instrument, including times when a stateful strategy might already be waiting or invested. It measures predicates, not simulated trades. Counts are sequential and exclusive. The original TypeScript functions reproduced the bias failures and joint passes for every symbol. No new parameter comparison was run.

| Test on April 6–December 18 history | Count |
|---|---:|
| Eligible symbol timestamps | 11,880 |
| Failed rising 15-minute structure | 8,559 |
| No untouched low | 558 |
| Low present but no untouched high | 831 |
| Both anchors but low not breached | 1,689 |
| Breached without strict same-bar reclaim | 153 |
| High touched during reclaim | 7 |
| Passed both bias and sweep | 83 |

There were 370 low breaches with strict same-bar reclaim when evaluated before bias and trigger-high constraints. These overlap the table. The 83 joint passes were SPY 11, QQQ 13, AAPL 12, NVDA 18, MSFT 18 and TSLA 11. Of those, 63 were off the 15-minute grid and 22 were at or after 10:15. These two groups overlap. Only 13 were on the grid early enough to fit a complete post-sweep 15-minute bar before both a 15-minute expiry and 10:30. This is a mechanical interaction of experimental choices. A timed-out case can be impossible by construction even when price moves as expected.

The saved v2 comparison has 96 confirmations across repeated variants. Missing targets eliminated 21, risk limits 24, net R 18 and missed opening prints 18. The 15 fills represent two distinct entries. V2 does not dispatch Grok to find setups. It never uses FVG, IFVG, equilibrium or SMT in the simulation. The absence of trades cannot be attributed to Grok, nor to failed tests for those absent features.

## Implementation and evidence

The [general engine](../src/lib/learning/engine.ts), [draft predicates](../src/lib/learning/tjr.ts), [v1](../src/lib/research/ghost-v1.ts) and [v2](../src/lib/research/ghost-v2.ts) have different semantics. A general engine finding is not automatically a v1/v2 defect. Times are lesson-relative.

| Concept | Lesson evidence | Current behavior and finding |
|---|---|---|
| Directional bias | How To Find Daily Bias 2:21–2:35 combines higher-timeframe trend and draws | General bias compares close to the preceding bar. The analysis context labels that dailyBias on daily data. V1/v2 use 52 completed 15-minute bars, two rising highs and lows, no directional draws. A local range break or a failed long filter cannot distinguish daily bearish from unresolved. |
| Swing highs and lows | Break of Structure 2:07–2:45 describes relative highs and lows | V1/v2 use strict two-left and two-right extremes, each sequence tracked separately. Confirmation is causal. Ties are excluded and alternating connected legs are not required. This width, significance and tie policy are assumptions. |
| External and internal liquidity | Advanced Liquidity Concepts 32:43, 33:46, 51:59–52:08 and 53:29 distinguish prior-day/session levels, highs/lows and imbalances | V1/v2 keep recent untouched pivots in a 78-bar rolling history. A rolling window can span partial sessions. There is no named session, prior-day hierarchy, low-resistance classification or internal imbalance state. US regular hours do not supply Asia or London session anchors. |
| Sweeps | Strategy Explained 35:52–36:19 describes potential orders beyond significant levels. Advanced Liquidity 53:29 gives directional examples | General engine uses a rolling extreme and permits equality on reclaim. V1/v2 demand strict reclaim on the same candle and an untouched opposing high not reached on that candle. Those extra restrictions are not established universal rules. No observed print proves orders were filled. |
| Break of structure | Break of Structure 2:45, 4:41–4:50, 6:24 uses a close through a recent swing, excluding equality and wick-only breaks | The close comparison is supported. A fixed prior maximum/minimum can differ from a recent swing. V1/v2 freeze an untouched pre-sweep high, which can differ from the lower-timeframe high formed during a reversal. |
| Market structure shift | Break of Structure 1:51–2:21 uses shift and break together in a trend-change example | No generic state distinguishes continuation from reversal or confirms the subsequent opposing swing sequence. Do not prescribe a separate mandatory shift and break without stronger evidence. |
| FVG | Fair Value Gaps 4:20, 5:31, 7:48, 27:34–27:43, 32:35 | Strict first/third wick comparisons match the examples. The engine can span an overnight break and does not track filled, retired or separately stacked zones beyond a rolling slice. Filled-gap treatment requires review. |
| IFVG | Inverse Fair Value Gaps 7:17 and 9:12, Fair Value Gaps 17:57 and 20:36 | First strict opposite close is computed. A geometric inversion can still be emitted after full wick traversal. No retest or continuation-context assessment establishes relevance. Invalidation of one zone does not invalidate every stacked zone. |
| SMT divergence | SMT Divergence 4:48 and 7:06 describes trend context and relative swings | The aligned evaluation uses exclusive-or on rolling breaches. Peer equality can qualify. Bare marketStructure initializes SMT false even though there is no peer. The analysis context can therefore advertise false while paired evaluation is true or unknown. Explicit unknown and a shared paired observation are warranted. The scenario peer mapping is an experimental proxy. |
| Equilibrium | Equilibrium 3:07, 5:56, 6:56 measures the midpoint of the recent directional swing | The formula is correct. The general engine takes range extrema instead of an identified swing leg. Draft predicates accept supplied anchors. Neither v1 nor v2 tests continuation at equilibrium. |
| Entry confirmation | Strategy Explained 12:45, 32:37–34:26, 35:52–36:52 and Time Theory 5:17–5:33, 9:28 | A touch alone is insufficient. The examples distinguish a change of flow, continuation area and response, with alternative confirmations. V1/v2 jump from reclaim to one frozen-high close then one opening attempt. The 10:30 boundary, exact expiry and opening-price restriction are local choices. A short illustration does not establish a mirrored long rule. |

## Independent observations

The 100 archived cutoffs are at 10:15 New York time on distinct development dates. A deterministic hash orders eligible symbol-days. Session-aligned, completed windows contain 21 one-minute bars, 79 five-minute bars, 52 fifteen-minute bars and synchronized peer highs/lows. QQQ is the SPY peer and SPY is the other instruments' peer. The provider packet omits ticker, exact date, scores, outcome, stratum, strategy results and future returns. It includes the time, twelve verified excerpts and a timestamp-checked internal liquidity passage. The comparison file retains the local keys.

Group assignment uses signed first-to-last close change divided by the sum of absolute close changes over the 21 one-minute bars. At least 0.35 is bullish, at most −0.35 bearish, absolute value at most 0.10 ranging, remainder ambiguous. These strata describe recent motion, not daily bias or correct actions. They oversample uncommon conditions, use one time of day and do not estimate strategy opportunity rates.

| Group (25 each) | Prior-bar bias up / down / neutral | Rising 15m structure | Five-minute research sweep | Range breaks | New FVG | First inversions |
|---|---|---:|---:|---:|---:|---:|
| Bullish | 11 / 2 / 12 | 5 | 0 | 8 | 7 | 1 |
| Bearish | 1 / 12 / 12 | 9 | 1 | 9 | 6 | 1 |
| Ranging | 8 / 3 / 14 | 10 | 1 | 1 | 8 | 2 |
| Ambiguous | 6 / 6 / 13 | 6 | 1 | 4 | 4 | 1 |

A separate Python reference computed ten observable fields. TypeScript matched all 1,000 under the same mechanical definitions. No scenario had both rising higher-timeframe structure and a fresh research sweep at the selected close. These snapshots are weak evidence about executable entries. The scenario comparisons are component observations, not end-to-end decisions. There are no independent human labels for discretionary bias or BUY/SELL/HOLD yet.

- 93 cases had both recent one-minute pivot anchors. In 86, the range midpoint differed from the latest pivot-pair midpoint. The latter is a diagnostic proxy, not a verified trend leg.
- In those 93, the current close beyond either latest pivot differed from the range-break flag in 25 cases. Requiring a fresh crossing versus the preceding close reduced disagreement to 17. An already broken pivot should not be counted repeatedly as a fresh shift.
- In M017 QQQ exceeded 728.73 while SPY equalled 751.45. XOR reports bearish SMT. The strict lower-high analogy is unconfirmed. In seven cases the general and research five-minute sweep predicates differed.
- In M018 the bearish gap 154.45–154.78 was traversed by a wick to 154.80 before a later close at 155.39. M026 also had a full prior wick traversal. Both are review cases, not proven false inversions.
- 142 geometric gap candidates involved the two overnight-spanning triplets per 79-bar window at the latest session boundary. They are not 142 trades or verified false positives. A session break should be explicit in educational explanations.

## Proposed changes requiring separate approval

1. Distinguish missing peer data from negative SMT, label prior-bar bias and range breaks precisely, and separate expiry without an eligible bar from failure to confirm.
2. Before changing rules, independently annotate the relevant swing leg, prior-day/session anchors, time of availability and competing draws. Compare those labels with rolling extremes. Do not mechanically loosen pivots, daily risk or stops.
3. Review gap lifecycle and session continuity, then separately label potential sweep, observed change, continuation area and actual response. Keep genuinely uncertain cases unresolved. No automatic shift, SMT or gap requirement is justified by these data.
4. Keep v1/v2 and their results frozen. No optimization, future reserve, paid dispatch, execution or activation in the offline audit.

## Assessment handoff

The current packet fingerprint begins 38e59110 and the read-only rubric snapshot begins f10a5309. Paid authorization is conditional on manual review and the handling of authentication. The local daily cap is $0.50 UTC, the cumulative cap is $1.80 and the maximum is six per minute. At most 100 unique cases can be dispatched. The per-request reservation is $0.01792. This reserves up to $1.792 before receipts. Estimated usage is $0.56–$0.85, not a billed amount.

The local worker checks the approval record and rubric bytes before dispatch. It sleeps after a local budget refusal and resumes on reset. The project launcher checks for authorization on restart. Completed cases are skipped. Uncertain transport or unusable replies retain claims and require reconciliation. No claims are released for unconfirmed provider attempts.

For independent review, run scripts/market-score.ts with the TypeScript runner. The packet command takes a case ID. The blind command takes an ID and local JSON file containing interpretation, alternatives and evidence. The reveal command requires that record. The judge command takes an ID and JSON file with scores, citations and findings matching the judgment schema. Records are exclusive writes. Summary returns aggregate inputs, without the provider authentication data. The Learning Center refreshes the current status and separates manual judgments from mechanical comparisons.
