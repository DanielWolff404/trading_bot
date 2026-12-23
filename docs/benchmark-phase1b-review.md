# Independent benchmark and methodology review • 22 December 2026

**Decision for development review only.** The five frozen calculations reproduce. The two NVIDIA differences are explained at published return precision. Full independent source certification of every corporate action remains open. No strategy testing or validation release follows from this report.

[Original preregistration](benchmark-preregistration.md) SHA-256 `964ce278f4d6f4efc7f684e690c9e1cf639e30a662a3c9aa3df4ff5b8a2cd747` remains unchanged. [Proposed amendments](benchmark-phase1b-proposals.md) await review. [Phase 1](benchmark-methodology.md) retains the original results and source register.

## Approval matrix

All values in DKK from 10,000 starting wealth, August 3, 2017 through December 18, 2026. Ending marks include residual cash and outstanding income where applicable. Gross means before tax, after modeled costs. Stress doubles spread and slippage. Drawdown uses daily gross-income wealth. Decisions apply only to the stated conventions.

| Portfolio | Price only | Gross Fixed | Gross drawdown | Stress | Review disposition |
|---|---:|---:|---:|---:|---|
| Cash | 10,000.00 | 10,000.00 | 0% | 10,000.00 | Pass as zero-yield DKK control |
| SPY | 31,168.41 | 33,678.54 | 30.24% | 33,675.61 | Pass as single holding with cash distributions |
| QQQ | 52,089.34 | 53,600.23 | 30.07% | 53,597.16 | Pass as single holding with cash distributions |
| Equal target | 14,855.31 | 15,823.35 | 12.87% | 15,822.51 | Restricted to whole-share feasibility. Reject as realized 15-way equal weight |
| Monthly mix | 16,669.36 | 20,289.52 | 19.36% | 20,139.84 | Conditional primary comparator pending fee and inception review |

These are full development histories. They include previously examined dates and cannot establish out-of-sample performance. Price-only omits distributions. Reinvested indices use ex-date reinvestment and are separate mathematical series. No terminal liquidation, tax, borrowing or cash interest. No inference of survivorship-free coverage for this retrospectively selected universe.

## NVIDIA discrepancy attribution

Three contemporaneous SEC-hosted filings report year-end closes of [USD 133.50 in 2018](https://www.sec.gov/Archives/edgar/data/1114446/000111444619000975/tc5097962i_0fwp.htm), [235.30 in 2019](https://www.sec.gov/Archives/edgar/data/1114446/000111444619005584/tc5597455f_1fwp.htm) and [522.20 in 2020](https://www.sec.gov/Archives/edgar/data/1114446/000091412121000038/ub55591065-424b2.htm). These are secondary observations. Dividing by 40 gives 3.3375, 5.8825 and 13.055. Frozen USD closes of 3.34, 5.88 and 13.06 reconstruct to 133.60, 235.20 and 522.40. The shared 2019 boundary affects the adjacent returns in opposite directions.

For attribution only, multiply the independently reported end/start ratio by the unchanged product of one plus dividend divided by contemporaneous ex-day close, then subtract one. Both years retain four USD 0.16 events. Compare with [published calendar returns](https://totalrealreturns.com/n/NVDA).

| Year | Frozen | Reference | Original bp | Endpoint diagnostic | Residual bp |
|---|---:|---:|---:|---:|---:|
| 2019 | 76.737404% | 76.94% | −20.25965 | 76.944991% | +0.49908 |
| 2020 | 122.481536% | 122.30% | +18.15356 | 122.301843% | +0.18428 |

Both diagnostics round to the published values. Exact unrounded returns and auction prices remain unknown. All 120 original annual differences reproduced, 118 within 10 bp. No price or income adjustment was applied. None of the five portfolios acquired NVIDIA.

## Distribution and action evidence

The separate extractor matched all 650 unique symbol/ex-date keys, payment dates and amounts at ledger precision with zero unmatched extracted rows. See `.local/phase1b/event-checks.json` for amounts, dates, source labels and tolerances. Matching a bounded extract cannot exclude omissions shared by sources.

- IWM 38, EFA and EEM 20 each, SHY, TLT and LQD 113 each. Reparsed 417 iShares records from the original issuer captures and checked income, capital gains and capital returns against totals within USD 0.000002. Reparsed 38 [Microsoft](https://www.microsoft.com/en-us/investor/dividends-and-stock-history) workbook rows. Of these 455 records, 121 also had StockAnalysis matches. **334 relied solely on reprocessing the same issuer material in this audit.**
- [State Street](https://www.ssga.com/library-content/products/fund-data/etfs/us/spdr-etf-historical-distributions.xlsx) supplied 38 SPY payments. Retain four decimals despite additional source precision. [Apple](https://investor.apple.com/dividend-history/) and NVIDIA releases supplied 38 each, including [timing](https://nvidianews.nvidia.com/news/nvidia-announces-quarterly-cash-dividend-timing) and [split terms](https://investor.nvidia.com/news/press-release-details/2024/NVIDIA-Announces-Financial-Results-for-First-Quarter-Fiscal-2025/).
- Aggregated components for [QQQ](https://companiesmarketcap.com/invesco-qqq-trust/distributions/) 38 and [VNQ](https://companiesmarketcap.com/vanguard-real-estate-index-fund-etf-shares/distributions/) 37. VNQ December 21, 2017 rounded components sum to 1.2635. The [declaration](https://www.dividendinvestor.com/dividend-news/20171219/vanguard-index-funds-nyse-vnq-declared-a-dividend-of-%241.2636-per-share/) supports 1.2636 payable December 27. DBC uses [2018](https://www.sec.gov/Archives/edgar/data/1328237/000156459019005072/dbc-10k_20181231.htm) and [2019](https://www.sec.gov/Archives/edgar/data/1328237/000156459020007544/dbc-10k_20191231.htm) filings plus four [later records](https://stockanalysis.com/etf/dbc/dividend/). No cash events recorded for GLD or TSLA.
- Some ex-dates derive from record dates using settlement regimes and holiday exceptions. Secondary publishers may share feeds. Full sign-off requires independent exchange ex-date and security-master coverage including reorganizations, rights and cancellations. [QQQ modernization](https://www.invesco.com/hk/en/insights/press-and-media/2025/invesco-qqq-shareholders-vote-to-approve-modernization.html) is treated as continuity.
- Rechecked [split histories](https://chartexchange.com/symbol/nasdaq-nvda/historical/splits/) across all 15. AAPL 4:1 and TSLA 5:1 on 2020-08-31, NVDA 4:1 on 2021-07-20, TSLA 3:1 on 2022-08-25 and NVDA 10:1 on 2024-06-10 passed a 5% split-neutral overnight continuity screen. Restore contemporaneous prices before sizing and multiply carried shares on effective dates. The benchmark holdings never exercised these five splits directly.

## Accounting and costs

Independent Decimal replay from frozen daily bars, issuer extracts and ECB files matched all 356 order records and 35,370 daily observations across five portfolios and three original modes. Maximum absolute daily wealth or cash difference was below 2.06 × 10⁻¹¹. Dates, holding counts, order outcomes and fees matched within numeric precision. Drawdown differences were below 10⁻¹⁰ and aggregate costs agreed to reported cents.

- Rebuilt all 2,358 DKK/USD marks from prior common ECB DKK/EUR divided by USD/EUR. Dates matched, ages at most seven calendar days and differences below 10⁻¹². One [manual conversion](https://www.interactivebrokers.com/en/pricing/commissions-spot-currencies.php) at funding costs 0.20 bp with USD 2 minimum plus estimated 2 bp spread. Retain USD, including sale proceeds and distributions.
- Entitle carried holdings before ex-day trading. Recognize receivables until the first trading session strictly after payable date. SPY, NVDA, SHY, LQD and TLT have payments beyond cutoff. No early credits. Separate sale proceeds from available cash using exchange-session lags of three, two from September 5, 2017 and one from May 28, 2024. No negative settled balances. Bank holidays and exact broker posting timestamps remain unverified.
- Size from August 3 marks for August 4 regular opening proxies. Monthly equal sleeves in SPY, EFA, TLT, GLD and DBC use month-end marks, next-open sales and purchases three sessions after sales. Reject unaffordable purchases. Assume 1 bp half-spread plus 2 bp slippage and round adversely to cents. No auction fills assumed.
- [IBKR US stock schedule](https://www.interactivebrokers.com/en/pricing/commissions-stocks.php) informs sensitivities. Fixed USD 0.005/share with USD 1 minimum, Tiered 0.0035 with 0.35 minimum, both base charges capped at 1% of value. Tiered models exchange and clearing at 0.0032/share combined plus 0.000735 times base. Both reserve 0.000003/share on both sides and 0.206 bp on sales, rounding total fees up to cents. The original sell-side wording merits clarification. Adding modeled FINRA TAF of 0.000195 per sold share reduces monthly Fixed wealth to 20,289.38 and increases costs to 451.17. Other endings including Tiered remain unchanged to cents. Historical routing, rates and account plan remain unverified. No configuration change.

| Gross income | Fixed orders | Fixed costs | Tiered orders | Tiered costs | Tiered ending DKK |
|---|---:|---:|---:|---:|---:|
| Cash | 0 | 0 | 0 | 0 | 10,000.00 |
| SPY | 1 | 23.92 | 1 | 19.91 | 33,683.01 |
| QQQ | 1 | 24.36 | 1 | 20.47 | 53,604.56 |
| Equal target | 6 | 47.31 | 6 | 29.69 | 15,842.96 |
| Monthly mix | 121 | 451.04 | 113 | 254.09 | 20,561.14 |

Monthly Tiered costs fell 196.95 DKK and wealth increased 271.62 DKK. Different available cash changed subsequent quantities. The wealth difference includes that path effect.

At USD 105.86 per initial equal sleeve, the portfolio bought MSFT 1, EFA 1, EEM 2, SHY 1, VNQ 1 and DBC 7. Cash represented 68.41% of first execution-day wealth versus 6.39% SPY, 0.39% QQQ and 16.68% monthly. One share per sleeve required at least 32,759.03 DKK at prior marks before stock fees and gaps. This is sizing arithmetic only. A theoretical fractional, frictionless equal-initial-weight index reinvesting on ex-dates ended at 68,019.03 DKK. Its different start, execution and reinvestment conventions prevent attribution of the entire gap to share rounding.

## Chronology and decision gates

Expanding development history begins August 3, 2017. For each test start i and horizon h from 1 through 252 sessions, the last allowed training origin is i−2h−1. Its label matures before the h-session gap. All 1,512 boundary checks passed. Last origins below illustrate 20 sessions.

| Last training origin | First test | Last test | Sessions |
|---|---|---|---:|
| 2020-11-03 | 2021-01-04 | 2021-12-31 | 252 |
| 2021-11-03 | 2022-01-03 | 2022-12-30 | 251 |
| 2022-11-02 | 2023-01-03 | 2023-12-29 | 250 |
| 2023-11-01 | 2024-01-02 | 2024-12-31 | 252 |
| 2024-11-01 | 2025-01-02 | 2025-12-31 | 250 |
| 2025-11-03 | 2026-01-02 | 2026-04-02 | 63 |

All 30 gross portfolio replays truncated before these starts matched earlier orders and NAV. No leakage detected in these checks. Split normalization, revised data vintages and later implementation choices preclude a general guarantee. April 6–December 18, 2026 overlaps prior shadow, economic, prediction, ML and systematic development. Exclude it from primary inference. The independent reserve remains sealed.

Retain the original 100 trips, 20 per full year, 50 nonoverlapping episodes and 1,000 sessions. Low turnover can be inconclusive. High turnover cannot establish independence through fill counts. Keep synchronized 20-session blocks, 10,000 draws, seed 20261222, positive lower 95% bound, Holm-adjusted one-sided p below 0.05 and positive direction under 10/40-session blocks. Retain the two-point CAGR requirement, Sharpe ≥0.75, drawdown ≤15%, positive excess in four of five full years and under doubled execution costs, and zero hard risk violations. These apply to future candidates. The primary benchmark itself exceeded 15% drawdown over the full history. See the separate proposals for review before testing.

## Reproduction

Use the original local captures and Phase 1B raw files. Run from repository root with Python assertions enabled. Outputs under `.local/phase1b` include event checks, summary and per-mode CSVs. NAV columns are session, DKK wealth, USD book cash, USD receivable, occupied sleeves, USD available and USD unsettled. Orders contain decision date, execution date, symbol, signed shares, opening proxy, fill proxy, fee and status.

```sh
shasum -a 256 -c .local/benchmark/protocol.sha256
node -r ts-node/register/transpile-only scripts/archive-check.ts e2bb35f157e84ec74dfb7c61a37ae4b68f689bca61d88d35cbef6db999f465ac
python3 scripts/review_portfolios.py
python3 scripts/review_windows.py
python3 scripts/benchmark_tests.py
```

The replay checks Phase 1 manifest 5fc9cd498403b54df6503862208ecacf5cf9f09b1bc51dde5c4af1270120853c and its listed source and result hashes. This is independent implementation review using shared frozen inputs. It does not constitute external auditor attestation.
