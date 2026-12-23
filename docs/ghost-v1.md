# GHØST Strategy v1 · experimental research only

This independent SPY long-only study borrows the ideas of higher-timeframe structure, liquidity sweeps, a closing break and liquidity targets. See [verified TJR excerpts](tjr-completion-evidence.md), especially Daily Bias 2:21, Strategy Explained 35:52 and 35:18, Advanced Liquidity 53:29, Break of Structure 4:41 and Time Theory 5:17. Applying those ideas to longs, all numerical settings, and every mechanical choice below are GHØST hypotheses. No TJR approval transfers. No inference, broker orders, short positions, or changes to the draft, live risk system or scanner.

## Manual review scope

- Use the latest 90 previous completed broker sessions of SPY (ARCA 756733, USD). Synchronize timeframes within one instrument. No peer, daily bars, overnight data, alternative feeds, missing-bar fills or mixing of intervals. Request IBKR RTH TRADES five-minute history a week at a time through the verified paper worker, spaced at least 2.5 seconds apart subject to its rolling limits. Stop on errors and reuse cached identical batches. Reject conflicting duplicates, incomplete sessions, unexpected off-grid bars, invalid OHLCV or coverage failures. The broker schedule is authoritative. Only 09:30–16:00 or 09:30–13:00 New York sessions supported. Aggregate consecutive triples per session into 15-minute OHLCV and release at close.
- Most recent 52 completed 15-minute bars determine bias. Require the latest two confirmed highs and lows each rising. For both timeframes use strict two-left/two-right extrema, excluding ties. Windows may cross session boundaries and may be shorter during warm-up. No pivot exists until both right candles close.
- Use the preceding 78 completed five-minute bars. Untouched means no subsequent equal or more extreme print. Freeze the most recent untouched low and high when price trades below the low, closes back above it and stays strictly below the high. Require a later five-minute close above that high within six bars inclusive. Cancel on retest or breach of sweep low, loss of bias, expiry or session cutoff. Ignore competing sweeps while waiting. No FVG, SMT, news, volume signal or additional retracement requirement.
- Permit next-open entries strictly before 10:30 ET. Take the nearest untouched confirmed high strictly above the confirmation candle high, even if a farther target could satisfy the ratio. No target means HOLD. Stop two US cents below the sweep low rounded down to cents. Freeze plan at confirmation. One opening-print-only simulated limit at the confirmation close, expire immediately on an upward gap. Assume full fill at the raw opening print if at or below limit, even through the stop, then apply adverse costs. This idealizes liquidity and latency. No sizing from future prices.
- One position at a time. Full stop at worse opening price on gaps, target capped at its level on favorable gaps. Opening events first, then stop first on ambiguous candles including the entry bar. Flatten at final scheduled five-minute bar open if still active. No trailing, partials or overnight exposure. New setup permitted at the close of an exit bar.
- Start each split with 10,000 simulated DKK. Fixed 7 DKK/USD scenario, no leverage, fractional shares or interest. Costs are estimates for testing, not verified account fees or historical FX. USD 1 commission each side plus 0.5 bp half-spread, 1 bp slippage and 1 bp conversion allowance per side on notional, rounded adversely to cents. Report net DKK to øre. No dividends, taxes, queue simulation or variable market impact.
- Largest whole quantity affordable including both commissions and within the lesser of 0.5% current realized equity and remaining distance to 99% of session starting equity. Include costs at entry and modeled stop. Require net target gain ≥ twice planned net loss. Initial ceilings are 50 and 100 DKK respectively. Halt new entries at the daily floor. Gaps can exceed either limit. Count breaches without clipping losses. Drawdown uses closed equity only.
- Fixed chronological 63-session development and 27-session holdout. No optimization. Carry prior candles only for indicator warm-up, reset cash, no pending orders. Report signals, rejected plans, missed fills, breaches, trade ledger, realized drawdown and net P&L separately. A sparse or empty sample cannot establish an edge. Revising rules after seeing holdout requires fresh unseen history.

## Local workflow

Use the project's active worker directory in GHOST_IBKR_STATUS_DIR for downloads. From the project root run the following in a shell with the existing local environment.

```sh
export TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}'
mkdir -p .local/ghost-v1
node -r ts-node/register/transpile-only scripts/ghost-history.ts
node -r ts-node/register/transpile-only scripts/ghost-study.ts .local/ghost-v1/SPY-20261218.json
```

The last command validates the snapshot and prints a review digest. Only after explicit human approval of this document, the implementation and that dataset, supply the printed digest as a second argument to the study command for one offline replay. The digest binds the reviewed inputs and is an acknowledgement, not identity authentication. No approval is persisted. Re-review changes. Keep the kill switch on.
