# Controlled development protocol · 20 December 2026

Defined before the runs. All 180 sessions have been explored previously. These are exploratory development comparisons. No validation dates, automated selection, provider inference or deployment.

Use one continuous shared 10,000 DKK account per arm, six symbols in the original order, 0.5% planned risk, 1% daily lock, three cash-funded longs maximum, original cost assumptions and repaired fills. No resets between three consecutive 60-session blocks. The baseline must reproduce every corrected original-cost trade. The intraday arm must reproduce the existing corrected scheduled-close replay. Count one opportunity for each completed one-minute close above its previous 20 highs with a newly formed bullish FVG and a next regular-session open. Keep the original stop at the signal low, a gross 2R target measured from actual entry and all cost and risk checks. Report the first rejection only. Multiple triggers are distinct. A held symbol cannot re-enter on its exit decision.

## Independent contrasts

1. Wait one additional close above the frozen breakout high. Separately wait two closes, both above. Enter at the next open if still above. Expire at session end.
2. Require the existing continuation observation at the signal, separately for recent bullish swing BOS and for bullish IFVG. Check each branch independently for a change in the preceding 20 bars, then a midpoint or first partial gap touch on the preceding bar and a response closing above the touch candle high. An overlap may qualify for both runs. No extra SMT or trend condition.
3. Require rising confirmed swing highs and lows in the previous complete session's 15-minute bars. Unknown or mixed fails. Never construct candles across sessions.
4. Require projected after-cost reward divided by planned after-cost stop loss of at least 1, 1.5 or 2 separately, after original sizing.
5. Precommit to flatten at each scheduled final close, retaining protective precedence.
6. Limit entries to [09:50,10:10) New York time. The 21-bar warmup still applies.
7. Require a prior bullish low sweep during the preceding 20 completed bars followed by a fresh bullish swing BOS at the signal.

The above are 11 contrasts. Include abstention as a separate economic reference. No rule combinations beyond the specified branches. Compare each arm with both the baseline and cash. No parameter tuning or ranking for deployment.

## Measurement

Net DKK changes include estimated liquidation marks. Sample drawdown after minute-open decisions and at session closes as in the original report. Assign trades and costs to exit blocks, rejections to signal blocks, and keep cross-block equity continuous. Report mean planned net R and mean realized net R separately. Profit factor uses net winners over absolute net losers. No trades means undefined ratios. Define false breakout as any of the first five closes following the original signal at or below the frozen high. Exclude incomplete horizons. Use only as a retrospective label, including the waiting period for delayed arms. Report rates on filled signals and disclose overlap with confirmation. Show gap losses exceeding plan, daily breaches and software violations separately.

Use a two-sided paired sign randomization of 36 consecutive five-session blocks of DKK changes, 99,999 common seeded sign draws, plus-one p values. Apply Holm family-wise adjustment at 5% over all 23 comparisons (11 vs baseline and 12 vs cash). This exploratory test assumes independent symmetric block differences, imperfect for path-dependent portfolios. Other diagnostics are descriptive. No claim about future returns or independent generalization.
