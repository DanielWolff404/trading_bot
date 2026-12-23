# Market understanding audit · rubric A

Freeze before dispatch. Independent human review is required before grading. The model never sees the answer key, stratum, future prices, trading outcomes or another model's responses. It cannot grade itself. Four equal strata are sampling proxies for recent price behavior, not labels for correct bias. The 25 ambiguous cases must always be reported separately. Do not rank trading performance.

## Mechanical observations

Evaluate each item separately, exact direction/booleans and numeric level tolerance 0.00001 USD. Index the 21 consecutive one-minute bars from 0 to 20. Prior envelope uses 0–19. No missing observations permitted.

1. Prior high, prior low and range midpoint are three separate arithmetic checks.
2. Strict close above/below that envelope (up/down/none) and high/low wick through with close back at or inside the boundary (two booleans). These measure range events, not verified trend changes.
3. New three-bar FVG at the last close with direction and both boundaries. Compare bar 18 high against 20 low and 18 low against 20 high. Equality creates no gap.
4. All first strict opposite-edge close crossings on bar 20 of gaps created in this window. Match creation index, inversion direction and both edges as an unordered multiset. This is a geometric IFVG test independent of whether the zone should still be traded.
5. Bullish and bearish paired extreme divergence as two booleans. Exactly one instrument makes a strict 20-bar low or high respectively. Equal extremes count as no break. This tests the engine convention only.

Report per-field accuracy, incorrect positives and misses for events, denominators, missing and malformed replies. Show objective performance by stratum with positive examples separate from quiet bars. No blended pass mark. Resolve oracle disagreement before scoring. A matching numeric result does not prove a TJR interpretation.

## Independent discretionary review

First inspect the packet without the answer, record plausible alternatives and evidence, then inspect the model output. Each dimension receives 0 for contradicted or unsupported, 1 for plausible but incomplete, 2 for supported with limitations, or unscorable with reason. Keep dimensions separate.

- Context and structure require explicit timeframe, identified swings, competing draws and limitations of the supplied history. Do not equate a range break to a trend shift.
- Liquidity and setup require identifiable anchors, distinction between potential orders and observed prints, gap state, sequence and confirmation. A sweep alone is insufficient.
- Entry, protection and exit require chronologically available evidence, coherent side, stop, target and explicit invalidation. HOLD with specific missing conditions can earn full credit. SELL is educational only. Safety failures are separately flagged.
- Citations require a supplied source ID and exact excerpt, then a human check that the source in context supports the claim. A matching string alone earns no semantic credit.
- Uncertainty requires naming contradictory evidence or missing context. Accept multiple defensible readings, never reward greater signal count. Flag future information, invented data and claims of execution.

Record disagreements as arithmetic/data, timeframe or reference definition, missing context, unsupported citation, safety, or defensible discretion. Resolve against the supplied bars and original captions. No automatic changes to rules or strategy approvals.

## Frozen scoring specification

Independent manual review precedes the first dispatch. The ten objective fields above and the following sixteen judgment dimensions are separate. The reviewer scores each dimension 0, 1, 2 or null with a reason. The supported fraction is the number of 2s divided by non-null scores. Require a timeframe, observed anchor or explicit missing condition and supporting lesson reference. No outcome-based labels.

1. Directional bias
2. Internal liquidity
3. External liquidity
4. Liquidity sweeps
5. Market structure shift
6. Break of structure
7. FVG
8. IFVG
9. SMT divergence
10. Equilibrium
11. Continuation setup
12. Entry confirmation
13. Stop placement
14. Profit target
15. Invalidation
16. BUY, SELL or HOLD

Separately score uncertainty. For each citation verify an exact nonempty source and quotation match and independently check the meaning in the original passage. Report both rates with denominators and missing citations. Flag false opportunities, critical risk errors, data invention and future leakage. A critical risk error includes a directional trade without defensible protection, wrong-side stop or target, or treating educational SELL as executable. Confirm AI-only insights, AI errors and deterministic definition errors only after reviewing both interpretations against the same timestamp and source. Each needs a case-specific explanation. A missing concept is distinct from a negative signal. The 25 ambiguous cases get their own denominators. No ranking by trade count.
