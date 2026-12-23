# GHØST systematic discovery · experiment A

Frozen before computing strategy outcomes on 21 December 2026. A single exploratory comparison with no parameter search, refitting, AI signals, strategy registration or approval. No follow-up variants on these data. All rules are research assumptions.

## Sample and information set

Only the pinned archive d0611275446d1673a59e98c060eb095460a09e994822ca8c6f8d92550378e808, 180 synchronized RTH sessions, 6 April through 18 December 2026. SPY, QQQ, AAPL, NVDA, MSFT, TSLA. Use daily OHLC derived from that same minute stream, including short sessions. Never substitute native daily closes or use the availability probes in the backtest. The first 60 sessions provide trailing history. Roll forward chronologically through six contiguous 20-session evaluation blocks with a continuous wallet. No trading on initial history. Each decision sees only sessions through yesterday. Each block reports mark-to-market change including open trades. These are development results with prior data exposure.

## Seven standalone rules

C is the last completed session close. SMA and returns include that close. Score the eligible symbols, choose highest score, ties in archive order. No eligible signal means remain in cash. This is a new daily channel experiment, completely separate from the previous intraday breakout. For each family run exactly two variants. Enter at the following regular open with adverse friction. Exit at the predetermined last minute close of that session (intraday) or the fifth session including entry (multi-day). Ignore new signals while occupied. No overlapping positions, stops, targets or pyramiding. Do not start a hold that cannot finish by the archive end. Compare effects of holding period and signal availability together.

1. Trend following. C above 50-day SMA and that average above its value five sessions earlier. Rank by C/SMA50 minus one.
2. Moving average crossover. SMA5 crosses strictly above SMA20 from at or below on yesterday's predecessor. Rank by SMA5/SMA20 minus one.
3. Donchian. C strictly above the highest high of the preceding 20 sessions excluding the signal session. Rank by fractional excess.
4. Mean reversion. C below SMA20 by at least two population standard deviations of those 20 closes. Rank by negative z-score, skip zero variance.
5. Relative strength. Highest positive 20-session return in excess of SPY's matching return. SPY cannot qualify.
6. Multi-day momentum. Highest five-session close return strictly above zero.
7. Swing pullback. C above SMA20, prior close below its own SMA5, C now strictly above SMA5 and the prior session high. Rank by C/prior high minus one.

## Economics and benchmarks

Each variant starts with one shared 10,000 DKK wallet across instruments. No shorting, borrowing, fractional shares or other instruments. Maximize affordable whole quantity at observed opening price including costs. Skip unaffordable entries. Use existing fixed settlement with adverse cent rounding and 1.5 bp spread/slippage allowance each side, fixed commission and regulatory estimates. Retain USD between trades at fixed 7 DKK/USD. Convert on first purchase and at final liquidation, USD 2 minimum or 0.2 bp each direction. No interest, tax, dividends, dynamic FX, actual order book or financing. No simultaneous fills at a known closing signal. Mark all held minutes at estimated net liquidation, including overnight open price before that minute's close. Include opening gaps, no fills at previous prices. Close prices are execution proxies. This is an isolated exposure comparison without live or shadow entry and risk rules.

Compare every variant against DKK cash at zero and six individual whole-share passive buy-and-holds, entered on the first evaluation open, sold on the last close with the same costs. SPY and QQQ are the primary broad and growth comparators. No infeasible equal-weight fractions. Report compounded net return, DKK P&L, maximum drawdown of minute-close and opening marks, zero-rate annualized daily Sharpe (sqrt 252, sample deviation), completed round trips, trades per 20 sessions, average sessions held, turnover costs including FX and net profit factor. Allocate FX equally over completed trades for profit factor. Undefined ratios remain missing. Stratify daily P&L by lagged 20-session SPY return below −2%, above +2%, otherwise sideways. Count open-to-prior-close moves on held nights, including gap P&L.

## Evidence standard

Preserve cross-instrument dependence using whole shared portfolio day vectors. Compare paired arithmetic daily returns against all seven benchmarks. Use 24 common contiguous five-session blocks, 99,999 common seeded sign draws, two-sided plus-one p values and Holm family adjustment across all 98 comparisons. Seed 381006. Report marginal 95% percentile intervals for mean daily return and excess via 10,000 paired five-session block resamples, same seed. Neither sign symmetry nor block independence is guaranteed. Do not count instruments or trades as independent replicates.

Reject for advancement unless net return beats cash, SPY and QQQ with positive mean differences and adjusted p below 0.05 for all three, at least 20 trades and four positive blocks of 20 days. Even a screen pass cannot establish a defensible advantage on this selected universe and short, reused period. Require separate multi-cycle point-in-time development evidence including delistings, distributions and FX before considering independent validation. No access to reserved dates or second search.
