# GHØST Phase 2 preregistration • 22 December 2026

Additive to [Phase 1](benchmark-preregistration.md). One run. No selection, tuning, fitted parameters or outcome labels. All nine candidates below are experimental long-only translations of research hypotheses. Published results on other markets cannot establish feasibility here.

[AQR time-series momentum](https://www.aqr.com/Insights/Datasets/Time-Series-Momentum-Factors-Monthly), [Jegadeesh and Titman](https://www.smallake.kr/wp-content/uploads/2015/01/Jegadeesh_Titman_1993.pdf) motivate absolute and relative persistence. [Faber](https://mebfaber.com/2017/12/13/episode-86-quantitative-approach-tactical-asset-allocation/) motivates a slow average. [Moreira and Muir](https://www.nber.org/papers/w22208) motivates reducing volatile exposure. [Lehmann](https://www.nber.org/papers/w2533) motivates short reversal. Sleeve counts, asset buckets, lookbacks, rotation, pullback and inverse-volatility weights are research assumptions. Weekly versus monthly relative strength is the sole matched frequency contrast.

## Fixed definitions

Use the full Phase 1 universe in its listed order. Completed native USD split-neutral price closes only, including today. Rn is close divided by close n trading sessions ago minus one. SMA includes today. Rank descending with ties in archive universe order. Monthly means last scheduled session, weekly last scheduled ISO-week session. Allocate equal fixed slots, unmatched slots stay cash. No substitution for expensive shares.

| ID | Family | Rule |
|---|---|---|
| momentum | Cross-asset momentum | Monthly top three by 252-to-21 session return (skip recent month), positive only |
| rotation | Multi-asset rotation | Monthly best positive R126 in each of equities, bonds (SHY TLT LQD), real assets (GLD VNQ DBC). Equities are the remaining nine. Three slots |
| relative | Relative strength | Monthly top three R126 with no sign filter |
| weekly | Relative strength | Weekly top three R126 with no sign filter |
| trend | Long-term trend | Monthly positive R252, one fifteenth each |
| average | Moving-average filter | Monthly above SMA200, one fifteenth each |
| volatility | Volatility allocation | Monthly normalize reciprocal sample standard deviations of last 63 daily simple returns across 15. Zero variance gets zero |
| swing | Swing pullback | Weekly three worst negative R5 above SMA200 |
| reversal | Mean reversion | Weekly three worst negative R5 |

## Chronology and economics

Pinned Phase 1 archive and distribution ledger. August 3, 2017 through December 2020 initializes history. Expand through each completed close without parameter updates. No supervised training, purgeable labels or fitted preprocessing. Six consecutive expanding-history tests 2021–25 then through April 5, 2026 (last session April 2). Continuous wallet. Mark open risk at cutoff. April 6–December 18 separate diagnostic continuation, excluded from tests.

For every path fund 10,000 DKK December 31, 2020 and include FX friction in first January 4 return. Use Phase 1C economics, including TAF, Fixed and Tiered, 1+2 bp execution allowances and doubled 2+4 bp, each price-only and gross paid-income with receivables. Same five controls including original equal target. Follow Phase 1B Decimal replay for FX, splits, fees, settlement and distributions. Size integer quantities at signal close using book cash plus holdings excluding receivables. Initial orders next regular open proxy. Later sales next open, buys fourth session following signal to allow settlement. Adjust pending quantities for intervening splits. Skip new instructions while prior orders remain pending. Universe order within a day. Reject insufficient settled funds. No auction fills assumed, forced liquidation, borrowing or shorting. Hard violations include negative settled cash, negative or fractional holdings, leverage, noncausal execution or spending receivables. Abort on invariant breach.

## Decision procedure

Fixed gross normal costs primary. Pair all nine against five controls across eight accounting scenarios (360 hypotheses in one Holm family). Primary significance and lower bound against monthly mix. All other contrasts reported. Paired daily arithmetic excess, synchronized overlapping moving blocks, length 20, 10,000 draws seed 20261222, truncate last block, one-sided 5th percentile lower limit and centered upper-tail p with plus-one correction. Require positive mean bootstrap excess at lengths 10 and 40 as well. Annualized Sharpe sqrt(252), sample SD, zero yield. CAGR actual days from funding. Drawdown includes initial capital. Turnover is gross traded fill value over average marked wealth. No inference from diagnostic period.

Apply all original gates cumulatively. At least 100 completed flat-to-flat instrument trips, 20 per full year by exit, 50 completed nonoverlapping portfolio exposure episodes (merge same-day transitions), 1,000 sessions. Insufficient counts take precedence as inconclusive. Sharpe ≥0.75, drawdown ≤15%, CAGR ≥2 percentage points above monthly and cash, positive excess compounded return in ≥4 full years and under doubled execution costs, positive lower bound, adjusted p <0.05, block direction as above, zero hard violations. Sufficient but failing means rejected. No activation or reserve access under any outcome.
