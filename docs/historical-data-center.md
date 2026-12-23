# GHØST Historical Data Center

Development only. No strategy consumes these tables. Review coverage, adjustments, execution price conventions and data rights before any experiment. The window is fixed at 2016-12-19 through 2026-12-18 inclusive. Never move the upper boundary into the independent reserve.

## First audit · 2026-12-21 10:24 UTC

140 stored pages including schedules. The six US listings are SPY, QQQ, AAPL, NVDA, MSFT and TSLA. All streams end on 2026-12-18. Counts below cover downloaded intervals only.

| Regular hours | Earliest session | Bars | Missing within span | Native daily discrepancies / terminal bars |
| --- | --- | ---: | ---: | ---: |
| Daily | 2016-12-19 | 15,084 | 0 | — |
| Four hours | 2026-06-22 SPY and QQQ, 2026-09-21 others | 1,218 | 0 | 489 / 510 |
| Hourly | 2026-11-19 | 864 | 0 | 123 / 126 |
| Fifteen minutes | 2026-12-14 | 780 | 0 | 29 / 30 |

No stored duplicates, off-grid bars, missing volume fields or failed batch hashes. The broker adapter collapses timestamps before ingestion, so raw duplicate counts are unknown. Missing earlier intraday history remains pending. Schedules matched independent XNYS hours on all 2,514 sessions per symbol. The reference calendar's extra 2025-01-09 was a [confirmed closure](https://ir.theice.com/press/news-details/2024/The-New-York-Stock-Exchange-Will-Close-Markets-on-January-9-to-Honor-the-Passing-of-Former-President-Jimmy-Carter-on-National-Day-of-Mourning/default.aspx).

The pinned 180-session minute archive disagreed with native daily closes in 1,015 of 1,080 comparisons. Mean absolute difference across all pairs was USD 0.10054 and maximum USD 2.24. All 666 overlapping terminal intraday comparisons agreed with the final minute. The cause of daily differences remains unconfirmed. Keep both series. Never substitute the native daily value for an observable final intraday trade. Daily midnight UTC is a session label. Intraday UTC bar starts are checked against Eastern session hours, daylight saving, early closes and partial edge bars.

## Operation

Open [Historical Data Center](http://127.0.0.1:3001/?page=historical-data-center). The local endpoint /api/history-center serves aggregates. Compare live progress with the last completed audit. A finished queue can include blocked streams. Check warnings and gaps before accepting any interval.

- MySQL migration 20261221000100_development_archive adds DevBatch, DevSession, DevBar and DevFx. Keep MySQL and the private .local/history-center directory together across restarts. Never delete pacing or cooldown records to accelerate collection.
- The development launcher starts the singleton collector when .local/history-center/enabled contains exactly 2026-12-18. For a controlled pause rename that marker and allow the in-flight page to finish. Restore it and restart the launcher to resume. Keep TWS read-only with the configured paper account verified, orders disabled and kill switch on. A guard also requires over 5 GiB free locally.
- Stored pages commit atomically with their checkpoints. Interrupted fetches may be requested again after their lease expires. Unique keys prevent duplicate storage. The collector limits itself to 54 requests per rolling ten minutes alongside shared broker pacing. Temporary failures back off. Inspect blocked pages and permissions before any manual recovery. Never purchase data automatically.
- Ten years at roughly 252 sessions annually and about 36–37 bars per symbol per full day across resolutions gives about 560,000 bars. Budget 0.3–0.6 GB including indexes and audit overhead before expanding. Initial MySQL table and index allocation was about 10.9 MiB. This excludes backups and server logs.
- The automatic verifier rereads stored pages and compares SHA-256 digests. With collection idle run `node -r ts-node/register/transpile-only scripts/archive-verify.ts`. Review quality.json and gaps.json under .local/history-center. Re-run scripts/archive-reconcile.ts with the same runner to refresh the minute comparison. Generate the offline reference with scripts/archive-calendar.py using scripts/archive-requirements.txt, then run scripts/archive-calendar.ts for calendar-comparison.json. Recheck after collection ends.

## Outstanding research gates

[IBKR TRADES](https://www.interactivebrokers.com/docs/tws-api/doc/md/historical-bars) adjusts for splits and excludes dividend adjustments. Five split transitions in [Apple](https://investor.apple.com/dividend-history/), [NVIDIA](https://investor.nvidia.com/investor-resources/faqs/) and [Tesla](https://ir.tesla.com/press-release/tesla-announces-three-one-stock-split) showed continuity consistent with adjustment. Do not apply a second split factor. Require an effective-dated ledger of dividends, distributions, symbol changes, mergers, spin-offs and delistings before total-return analysis. Record dates alone cannot establish ex-dates.

The ECB EXR series D.USD.EUR.SP00.A and D.DKK.EUR.SP00.A were bounded to the development window. scripts/archive-fx.ts joins USD.csv and DKK.csv on date and divides DKK per EUR by USD per EUR. There are 2,560 common observations. Leave 24 US trading dates without same-day pairs unresolved. [Reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) require publication-time checks and separate executable spreads.

Broker symbol lookup found IWM, EFA, EEM, SHY, TLT, LQD, GLD, VNQ and DBC as candidates covering small caps, overseas equities, Treasuries, corporate credit, gold, real estate and commodities. No expansion candles were requested. Verify contract identity, inception, [API permissions](https://www.interactivebrokers.com/docs/market-data/tws-data-vs-api-data) and retention rights before expansion. Keep data local. The current universe is survivor-selected. [IBKR historical limitations](https://www.interactivebrokers.com/docs/tws-api/doc/md/market-data-limitations) prevent relying on current listings to reconstruct delistings. Obtain point-in-time constituent histories and delisted securities before making historical index claims.

## Phase 2 · private development versions

The original six retain all four resolutions. The nine additional USD contracts are pinned by IBKR ID in src/lib/archive/universe.ts and receive daily TRADES and SCHEDULE only. They are isolated from the strategy universe. A successful response proves access for that page only. [IBKR's API FAQ](https://www.interactivebrokers.com/docs/market-data/faq) restricts historical and live data use. Keep the database, raw files and snapshots confidential on the user's own machine. No redistribution, third-party ingestion, subscription changes or assumption of transferable or perpetual rights. Account-specific agreements remain controlling.

Run each script with `node -r ts-node/register/transpile-only scripts/NAME.ts`. After collection, refresh archive-calendar, archive-reconcile and archive-close-audit, then run archive-version and archive-check. The latter also accepts a historical 64-character version ID. It needs no database or network. Keep the private versions directory and the manifest ID together. Each gzip file is named by SHA-256 of its uncompressed JSON. version.json points to the latest snapshot. Snapshots freeze a committed page list before reading page rows. Calendar pages reconstruct sessions and bar pages reconstruct the source series by symbol and timeframe. Repeated pages deduplicate across versions. The checker recomputes page hashes and FX mappings. Versioning preserves incomplete observations and never approves research.

Use the most recent **strictly previous** ECB publication date for every session, including days with an ECB observation. Reject ages above seven calendar days. A separate [DKK](https://data-api.ecb.europa.eu/service/data/EXR/D.DKK.EUR.SP00.A?startPeriod=2016-12-16&endPeriod=2016-12-16&format=csvdata) and [USD](https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?startPeriod=2016-12-16&endPeriod=2016-12-16&format=csvdata) seed pair dated 2016-12-16 initializes the first Monday. Files are seed-DKK.csv and seed-USD.csv. Raw same-day rates remain unchanged. The reference series is a valuation convention with no same-session lookahead. Historical revisions and publication delays cannot be ruled out without vintage data. Never present these rates as executable currency quotes.

### Close interpretation

Of 1,080 daily minus terminal minute differences, 543 were positive, 472 negative and 65 zero. Four non-random reported closes in SEC filings matched the daily price and differed from the minute close. See [AAPL](https://www.sec.gov/Archives/edgar/data/1665650/000191870426017919/form424b2.htm), [MSFT](https://www.sec.gov/Archives/edgar/data/19617/000121390026075713/ea0297145-01_424b2.htm), [TSLA](https://www.sec.gov/Archives/edgar/data/1665650/000121390026093552/ea0303313-01_424b2.htm) and [NVDA](https://www.sec.gov/Archives/edgar/data/895421/000183988226056482/ms20063_424b2-38632.htm). These reports are secondary checks. The final minute close is a filtered trade proxy. No independent trade-condition flags or auction tape were available.

The [Nasdaq Closing Cross](https://classic.nasdaqtrader.com/content/ProductsServices/Trading/Crosses/openclose_faqs.pdf) normally sets the official close. [Arca](https://www.nyse.com/network/article/nyse-arca-closing-auction-enhancements) can use a fallback for ETPs without an auction. [IBKR](https://www.interactivebrokers.com/docs/tws-api/doc/md/market-data-limitations) filters historical trades. Do not infer the closing auction print or its availability for execution from either bar. Reconcile against a licensed primary-market close and time-stamped trade conditions before attributing the differences. No synthetic adjustments.

See archive-actions.json for the limited split and cash distribution evidence. The Apple cash dividend sample has a record and payable date. Neither is used as an inferred ex-date. ETF distributions, return of capital, delisting proceeds and changes in share classes require a full effective-dated source. All versions remain price-only.

The worker runs the five audit and version scripts when all daily and schedule streams reach the floor and again at queue exhaustion. daily-complete.json pins the first milestone. If an intermediate freeze fails, inspect snapshot-error.json and repeat the scripts after correcting the cause. The archive remains blocked for research even when every page passes. ETA uses nominal request durations and 54 pages per ten minutes. It excludes interruptions, truncated responses and per-batch audit overhead.

### Phase 2 checkpoint · 2026-12-21 10:32 UTC

Version `ef02485af07cd51a31db6c17e5d97958825f4eb1cf79f294d04a5e9ef03e907f` reproduced identically twice and passed offline verification. The nine additions each have 1,255 sessions from 2021-12-20 through 2026-12-18 and 251 broker schedule rows. All 15 daily spans agree with the corrected reference calendar. 9,036 daily rows still await broker schedules. The 194 pages contain 26,379 daily and 2,862 intraday candles plus schedule rows. Intraday coverage is unchanged from the first audit during the priority daily backfill.

### HMDS error 162 and deferred pages

At 2026-12-21 11:12:37 UTC, SHY daily TRADES through 2017-08-02 returned 162 with “Historical Market Data Service error message:HMDS query returned no data: SHY@SMART Trades”. This establishes no results for that SMART request. The [Nasdaq listing notice](https://www.nasdaqtrader.com/TraderNews.aspx?id=ETA2017-175) and [IBKR transfer limitations](https://www.interactivebrokers.com/docs/tws-api/doc/md/market-data-limitations) suggest a venue boundary, without proving causation. The first stored SHY date is 2017-08-03. The earlier 156 reference sessions remain uncovered.

Only explicit pacing responses start a 610-second global cooldown. No-data errors wait 610 seconds for a second attempt on that page, then defer. Transient errors back off exponentially with five total attempts at most. Invalid requests, integrity failures and permissions block the affected stream. The original checkpoint is retained in MySQL. Detailed broker responses from the repair onward are appended to private .local/history-center/failures.jsonl. Earlier code discarded message text.

Deferred pages stay out of automatic scheduling. Before any manual retry, verify the cause or changed availability and preserve the original checkpoint and attempt history. Never advance the cursor past an unresolved page. The dashboard excludes deferred and blocked streams from the active queue estimate only. They remain in coverage totals. Daily pages retain priority, followed by alternating calendars and intraday intervals.
