# GHØST systematic research · Benchmark and methodology review
22 December 2026 · Phase 1 · Development only

**Decision.** The price-return panel and five benchmark ledgers passed the reproducibility and accounting checks. The gross-income series is a research reconstruction. Hold universal total-return approval pending reconciliation of two NVIDIA annual discrepancies, partial years and corporate-action coverage. No trading rule, model or independent evaluation has been approved. The [frozen protocol](benchmark-preregistration.md) governs any later proposal.

## What 10,000 DKK could buy

All results below are simulated from 3 August 2017 through 18 December 2026. Amounts are DKK. Income columns include gross entitlement, estimated trading and conversion expenses, and unsold positions marked at the final native close. CAGR and drawdown use the gross-income wallet, with no tax. Stress doubles spread and slippage while retaining the other assumptions.

| Portfolio | Price only, end | With income, end | Cumulative | CAGR | Max drawdown | Fills | Costs | Stress end |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Uninvested DKK | 10,000.00 | 10,000.00 | 0% | 0% | 0% | 0 | 0 | 10,000.00 |
| SPY | 31,168.41 | 33,678.54 | 236.79% | 13.83% | 30.24% | 1 | 23.92 | 33,675.61 |
| QQQ | 52,089.34 | 53,600.23 | 436.00% | 19.61% | 30.07% | 1 | 24.36 | 53,597.16 |
| Equal targets | 14,855.31 | 15,823.35 | 58.23% | 5.02% | 12.87% | 6 | 47.31 | 15,822.51 |
| Monthly mix | 16,669.36 | 20,289.52 | 102.90% | 7.84% | 19.36% | 121 | 451.04 | 20,139.84 |

The equal-target portfolio could afford only MSFT 1, EFA 1, EEM 2, SHY 1, VNQ 1 and DBC 7. About 68% of starting USD remained idle. It is an implementability test of 15 equal budgets, not a fully invested equal-weight index. No unused allocation was reassigned. SPY bought six shares and QQQ eleven. The monthly sleeve started with SPY 1, EFA 4, TLT 2, GLD 2 and DBC 21 and ended holding four instruments. Each target was 20%. The mix incurred DKK 413.00 in order charges, 23.47 in spread, slippage and rounding, and 14.58 in funding costs. Stress changes integer allocations and resulted in 118 fills. All base orders submitted to the simulator were affordable. Zero-share targets never became orders. These are passive reference outcomes on a selected history. No winner was selected.

## Data and verification

The [archive audit](historical-readiness-2026-12-22.md) covers 568,668 candles and 4,392 committed batches. This run selects 35,370 daily observations, 15 instruments × 2,358 common sessions, with 35,355 single-period returns per panel. SHY's 156 earlier missing dates remain excluded. All instruments share the same 2,357 intervals. The first date is a valuation base. No intraday close was substituted for a native daily close.

- Price return is the ratio of consecutive split-adjusted USD closes less one. Gross return adds the distribution per adjusted share to the ex-date close before dividing by the previous close. Both indices start at 100. Mathematical ex-date reinvestment is an index convention with no orders.
- The separate wallet credits gross receivables to holders entering the ex-date. It holds cash after payment and uses that cash only under the frozen allocation rules. Five events have pay dates beyond cutoff. They contribute no spendable cash within the window. SPY's final DKK 97.85 receivable is included in marked wealth. No future payment confirmation is assumed.
- Restoring contemporaneous units from [IBKR split-adjusted TRADES](https://www.interactivebrokers.com/docs/tws-api/doc/md/historical-bars) prevents fractional historical purchases disguised as whole adjusted shares. On a split, shares increase by the effective ratio. The future split factor serves solely to reverse the provider normalization. Original quotes cannot be recovered exactly after cent rounding.
- Every panel return was recomputed using contemporaneous share units. Every daily wallet balance was checked against a separate cash-flow reconstruction. All quantities were integral and nonnegative. All fills were adverse to the opening reference. The dashboard reads pinned, hash-checked summaries without initiating a simulation.

## Distribution and action evidence

The local event ledger contains 650 cash events on common-period ex-dates. Every symbol was screened against ChartExchange dividend and split histories. The sources include [an example dividend record](https://chartexchange.com/symbol/nyse-spy/historical/dividends/) and [split history](https://chartexchange.com/symbol/nasdaq-nvda/historical/splits/). Reconciliation used the following precedence.

| Instruments | Events per instrument | Evidence and decision |
|---|---|---|
| MSFT | 38 | [Microsoft workbook](https://www.microsoft.com/en-us/investor/dividends-and-stock-history) controls amount and dates |
| IWM, EFA, EEM | 38, 20, 20 | Issuer records from [IWM](https://www.ishares.com/us/products/239710/ishares-russell-2000-etf), [EFA](https://www.ishares.com/us/products/239623/ishares-msci-eafe-etf), [EEM](https://www.ishares.com/us/products/239637/ishares-msci-emerging-markets-etf) |
| SHY, TLT, LQD | 113 each | Issuer records from [SHY](https://www.ishares.com/us/products/239452/shy-ishares-1-3-year-treasury-bond-etf), [TLT](https://www.ishares.com/us/products/239454/ishares-20-year-treasury-bond-etf), [LQD](https://www.ishares.com/us/products/239566/ishares-iboxx-investment-grade-corporate-bond-etf) |
| SPY, QQQ, VNQ, DBC | 38, 38, 37, 6 | Ex-dates and four-decimal amounts from [SPY](https://www.mutualfund.com/etf/spy/dividends), [QQQ](https://www.mutualfund.com/etf/qqq/dividends), [VNQ](https://www.mutualfund.com/etf/vnq/dividends), [DBC](https://www.mutualfund.com/etf/dbc/dividends). ChartExchange supplies payment dates. Secondary-source precision applies |
| AAPL, NVDA | 38 each | As-paid amounts checked against split-normalized [Apple](https://companiesmarketcap.com/apple/dividends/) and [NVIDIA](https://companiesmarketcap.com/nvidia/dividends/) histories. Apple payment dates and amounts also checked against [issuer history](https://investor.apple.com/dividend-history/) |
| TSLA, GLD | 0 each | Explicit no-dividend records from [TSLA](https://chartexchange.com/symbol/nasdaq-tsla/historical/dividends/) and [GLD](https://chartexchange.com/symbol/nyse-gld/historical/dividends/). No fabricated cash flows. Trust expenses are embedded in GLD prices |

Two source conflicts are retained in the run manifest. ChartExchange listed an extra Apple USD 0.167 on 27 December 2022 absent from the issuer and comparison series. It was excluded. For EEM on 16 December 2019 the iShares record of USD 0.929022 takes precedence over USD 0.663. Amount comparisons permit rounding up to USD 0.000551, or half a cent per adjusted Apple share where the comparison table is rounded. External tables can share upstream data.

The five [split records](archive-actions.json) agreed with the 15 ticker screens. Apple split 4:1, NVIDIA 4:1 then 10:1, and Tesla 5:1 then 3:1. The [QQQ restructuring](https://www.invesco.com/hk/en/insights/press-and-media/2025/invesco-qqq-shareholders-vote-to-approve-modernization.html) was treated as continuity, with no invented cash or share conversion. No full point-in-time merger, delisting, spin-off, rights, return-of-capital tax or security-master feed was available. Gross cash includes distributions regardless of tax classification. Never interpret these data as taxable income or investor-specific after-tax wealth.

## Independent comparison and limits

Compared the USD reinvested series with [Total Real Returns nominal histories](https://totalrealreturns.com/n/SPY) for each complete year 2018–2025. The 10 bp tolerance is an audit diagnostic, separate from the preregistered economic gates. 118 of 120 comparisons were within tolerance. [NVIDIA](https://totalrealreturns.com/n/NVDA) differed by −20.26 bp in 2019 and +18.15 bp in 2020. A half-cent sensitivity at both adjusted endpoints spans the reference values in both years. That supports rounding as a plausible explanation without proving it. No price was changed. Verify unrounded vendor endpoints and reinvestment conventions before clearing these exceptions. The partial 2017 and 2026 returns lack equivalent full-year corroboration. No actual benchmark wallet acquired NVDA.

## Execution and statistical controls

The [IBKR US stock schedule](https://www.interactivebrokers.com/en/pricing/commissions-stocks.php) supports the modeled Fixed base. Actual account tier and historical invoices are unverified. Tiered has a different USD 0.35 minimum plus routing charges and was not substituted. The protocol's per-share allowance applies to both sides, the notional surcharge only to sales. These allowances, execution spread, slippage and FX spread are estimates. Market liquidity and partial fills were not reconstructed. Manual [spot FX fees](https://www.interactivebrokers.com/en/pricing/commissions-spot-currencies.php) are applied once. USD proceeds are retained. The strictly previous ECB valuation cross is a proxy for funding and marking. Cash earns zero. No terminal sale, taxes, withholding, final conversion or margin is modeled. Eligibility to purchase US ETFs in a particular jurisdiction is unverified.

Use the [preregistration](benchmark-preregistration.md) for all future comparisons. The initial window ends in 2020. Expanding evaluation covers 2021–2025 and early 2026. April 6–December 18, 2026 was previously used for the 180-session experiments and is excluded from primary inference. The descriptive benchmarks above use the entire requested period. Historical exposure, correlated ETFs and constituent stocks, survivorship, data revisions and repeated inspection preclude treating any of these results as independent validation. No strategy hypothesis or significance test was run.

## Reproduction

Private data stays under .local/benchmark. Preserve sources, the original history-center versions and the issuer audit. The 34 output files include separate price-return.csv and gross-return.csv, events.csv, daily NAV and order ledgers for each scenario, and summary.json. The run is addressed by the hash of manifest.json. The annual cross-check is saved separately as 26fe86d3df2970db7c8bb288ce1cdcf6cf794ab64d9a882dcdb270b83669b046.comparison.json. Reproduce from the project root without network access.

```sh
shasum -a 256 -c .local/benchmark/protocol.sha256
node -r ts-node/register/transpile-only scripts/archive-check.ts e2bb35f157e84ec74dfb7c61a37ae4b68f689bca61d88d35cbef6db999f465ac
python3 scripts/benchmark_tests.py
python3 scripts/benchmark_phase1.py
python3 scripts/benchmark_verify.py 5fc9cd498403b54df6503862208ecacf5cf9f09b1bc51dde5c4af1270120853c
```

The same run ID was reproduced. Four accounting tests and 26 existing tests passed. TypeScript, lint, isolated production build and all three browser views passed. Review the assumptions and exceptions before opening any experiment. The independent reserve remains sealed.
