# GHØST historical data readiness · 22 December 2026

**Decision — restricted development use.** The active queue ended at 10:32 Copenhagen time. The scheduler and dashboard both returned zero eligible requests. MySQL contained 4,392 stored batches and one deferred request. No complete-universe or total-return approval is granted. The manifest retains `ready=false`. The decisions below apply only to the named price series and periods. No model or trading rule is approved.

| Series | Scope | Candles | Audit decision |
|---|---|---:|---|
| Native daily | All 15, 2017-08-03 through 2026-12-18 | 35,370 | Eligible for descriptive price returns over 2,358 common dates |
| Native daily | 14 excluding SHY, 2016-12-19 through 2026-12-18 | 35,196 | Eligible as a separate, fixed-universe sensitivity panel |
| SHY daily before 2017-08-03 | 156 uncovered sessions | 0 | Excluded |
| Native four-hour | Original six, full development window | 35,232 | Eligible for same-series price research |
| Native hourly | Original six, full development window | 105,210 | Same restriction |
| Native fifteen-minute | Original six, full development window | 390,672 | Same restriction |
| Total returns and mixed-close execution | All | — | Blocked |

The two daily panels overlap. Unique stored daily count is 37,554 and total candles are 568,668. The original six are SPY, QQQ, AAPL, NVDA, MSFT and TSLA. IWM, EFA, EEM, SHY, TLT, LQD, GLD, VNQ and DBC have daily data only. No replacement data was generated. Begin common close-to-close returns on 2017-08-04 using August 3 as the base. This gives 2,357 intervals before any additional warm-up.

## Integrity and calendar

The MySQL verifier reread and hashed the pages. A second freeze produced the same SHA-256 manifest. The offline checker verified referenced objects and recalculated FX. A separate Python pass checked every bar for valid positive OHLC, range consistency, nonnegative finite volume, unique timestamps, exact UTC slots, page cursor continuity and session boundaries. No corrupt batches, stored duplicates, off-grid bars, missing volume fields or unexplained gaps within the named spans. The adapter deduplicates timestamps before storage, so this cannot establish raw feed uniqueness or economic accuracy.

All 37,710 schedule rows matched the corrected exchange_calendars XNYS reference across 2,514 sessions per symbol including 21 shortened days. The calendar exception was the [January 9, 2025 closure](https://ir.theice.com/press/news-details/2024/The-New-York-Stock-Exchange-Will-Close-Markets-on-January-9-to-Honor-the-Passing-of-Former-President-Jimmy-Carter-on-National-Day-of-Mourning/default.aspx). XNYS is a cross-check for shared US sessions, not a venue-specific halt tape. Preserve partial opening and closing bars, Eastern daylight saving and UTC timestamps. A daily date label is not an execution timestamp.

SHY has 2,358 bars against 2,514 scheduled dates. The through-2017-08-02 SMART TRADES request returned HMDS 162 no data on attempt four. The [Nasdaq transfer circular](https://www.nasdaqtrader.com/content/newsalerts/2017/infocircular/iShares%20Circular%20August%202017.pdf) and [IBKR historical limitations](https://www.interactivebrokers.com/docs/tws-api/doc/md/market-data-limitations) support a possible venue-history boundary. They do not prove the missing dates are unavailable elsewhere. Keep the request deferred.

All 2,560 joint [ECB reference observations](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) and the December 16, 2016 seed were checked against the cached source files. Divide DKK per EUR by USD per EUR. The independent calculation uses 1e-12 absolute tolerance for floating-point conversion. All 2,514 valuations used the latest strictly previous observation, age one to five calendar days, with a seven-day maximum. The 24 missing same-day pairs remain missing. Valuation does not establish a realizable FX quote or vintage availability.

## Closing-price audit

Across the six symbols, terminal 15-minute, hourly and four-hour prices agreed on every instrument-session to USD 0.00001. Native daily differed on 11,110 of 15,084 (73.65%). Count each instrument-session once. The separate original minute comparison found 1,015 daily differences in 1,080 and zero differences for each intraday interval.

| Symbol | Differences | Mean absolute USD across all dates | Maximum USD | Maximum date |
|---|---:|---:|---:|---|
| SPY | 2,353 | 0.0484 | 5.25 | 2025-04-09 |
| QQQ | 2,238 | 0.0533 | 1.62 | 2020-03-13 |
| AAPL | 1,751 | 0.0350 | 2.24 | 2026-06-26 |
| NVDA | 1,040 | 0.0192 | 0.80 | 2026-06-26 |
| MSFT | 2,012 | 0.0639 | 2.86 | 2025-04-30 |
| TSLA | 1,716 | 0.0476 | 10.01 | 2020-12-18 |

Only AAPL 2018-06-29, MSFT 2020-03-18 and TSLA 2020-12-18 exceeded 1% of daily close. Flag these dates for sensitivity review without deleting observations. The [reported Tesla auction](https://www.latimes.com/business/story/2020-12-18/tesla-shares-sp-500) at USD 695 agrees with the daily bar within a cent after reversing the subsequent 3-for-1 split. Four [previous filing checks](historical-data-center.md#close-interpretation) also favored the native daily close. [Nasdaq closing auctions](https://www.nasdaqtrader.com/content/ETFs/closing_cross_faqs.pdf), [Arca fallback rules](https://www.nyse.com/data-insights/product-innovation-nyse-arca-official-closing-price-calculation) and broker trade filters can explain differences. Individual causes remain unverified without a primary auction and trade-condition history. Preserve both series. Use native daily to daily for marks and intraday to intraday for intraday changes. Never infer a fill at a closing price using information from that close.

## Corporate actions

[IBKR TRADES](https://www.interactivebrokers.com/docs/tws-api/doc/md/historical-bars) includes split adjustments and excludes dividends. [Apple](https://investor.apple.com/dividend-history/default.aspx) 4:1 in 2020, [NVIDIA](https://investor.nvidia.com/investor-resources/faqs/) 4:1 in 2021 and 10:1 in 2024, and Tesla [5:1 in 2020](https://ir.tesla.com/press-release/tesla-announces-five-one-stock-split) and [3:1 in 2022](https://ir.tesla.com/press-release/tesla-announces-three-one-stock-split) are consistent with the observed adjusted series. Split-date open divided by previous close ranged from 0.9955 to 1.0225. Do not adjust twice. See [event dates](archive-actions.json).

A separate bounded issuer audit checked 488 disclosed events with unique ex-dates on trading sessions, positive amounts and ordered payment dates. [Microsoft](https://www.microsoft.com/en-us/investor/dividends-and-stock-history) supplied 40 dividends. Six iShares tables supplied 448 distributions from [IWM](https://www.ishares.com/us/products/239710/ishares-russell-2000-etf) (41), [EFA](https://www.ishares.com/us/products/239623/ishares-msci-eafe-etf) (22), [EEM](https://www.ishares.com/us/products/239637/ishares-msci-emerging-markets-etf) (22), [SHY](https://www.ishares.com/us/products/239452/shy-ishares-1-3-year-treasury-bond-etf), [TLT](https://www.ishares.com/us/products/239454/ishares-20-year-treasury-bond-etf) and [LQD](https://www.ishares.com/us/products/239566/ishares-iboxx-investment-grade-corporate-bond-etf) (121 each). All ETF components reconciled within USD 0.000002. Three December 18 distributions had payment dates after cutoff. No future payment was credited. No dividends were applied to prices.

Issuer records are evidence, not a complete point-in-time action ledger. The other eight instruments lack equivalent verification. Do not assume zero distributions. Reconcile historical share basis, special distributions, rights, mergers, spin-offs, identifier changes, delistings, taxes, payment timing and reinvestment against independent total-return references before allowing total-return comparisons.

## Reproduction and next phase

Private manifest ID is `e2bb35f157e84ec74dfb7c61a37ae4b68f689bca61d88d35cbef6db999f465ac`. Keep the full git-ignored .local/history-center/versions directory. The manifest references compressed page objects. Issuer events are a separate audit artifact under .local/history-center/audit, SHA-256 `4a032ecc87f55c9eb7de8bf5859717f74fcc2a9e4905e1036c285ab0cfa19210`. Keep the six issuer HTML captures and Microsoft workbook with that artifact. Run from the repository root with the frozen version selected.

```sh
node -r ts-node/register/transpile-only scripts/archive-check.ts e2bb35f157e84ec74dfb7c61a37ae4b68f689bca61d88d35cbef6db999f465ac
python3 scripts/archive-readiness.py
python3 scripts/archive-distributions.py
```

This universe was selected retrospectively from surviving US listings. It lacks failed or closed funds, delisted stocks and point-in-time index constituents. Overlapping ETF and equity exposures reduce independence. Results cannot establish a market-wide edge. Earlier research reused part of this history. The development window ends 2026-12-18. Keep the independent reserve sealed.

Next, preregister a benchmark and data-convention study. Freeze the 15-instrument panel and the separate 14-instrument sensitivity panel, define cash and passive comparisons, chronological folds, correlated exposure controls, costs, and decision timestamps before measuring results. Reconcile income and passive total returns before economic ranking. No strategy testing, tuning or deployment is authorized by this audit.
