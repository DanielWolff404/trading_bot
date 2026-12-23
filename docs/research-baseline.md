# Closed research baseline · 23 December 2026

**Completed · NO-GO.** No statistically reliable trading advantage has been established. Keep every strategy inactive, the Emergency Kill Switch enabled and the independent reserve sealed. The dashboard reports a closure decision. Its status text does not query or inspect the sealed dataset.

## Runtime architecture

| Layer | Responsibility and state |
|---|---|
| Launcher | npm dev/start use `scripts/dev.cjs`. It sets paper mode and disables orders, binds Next.js to loopback and supervises child processes. With `src/research-baseline.json` closed, it returns after starting Next.js. The server instrumentation also skips the in-process learning poller. |
| Interface | Next.js 15 App Router, React 18, TypeScript, Tailwind and TanStack Query. `src/app/page.tsx` coordinates navigation and watchlist state. DashboardNavigation and LearningWorkspace select views. MarketWorkspace, PaperPanels and workspace components render status, charts, research, strategy and review controls. |
| HTTP boundary | Route handlers under `src/app/api` expose health, database, broker and Grok status, market data, learning, history center, shadow, GHØST reports, assessment, quantitative and discovery views. Input and result schemas use Zod. Keep the server on localhost. Origin checks are not a public authentication layer. |
| Discovery | Quantitative Intelligence renders the closure notice and Discovery independently of the older quantitative query. GET /api/discovery verifies the pinned SHA-256 of local results and validates their shape. The UI selects saved paths. GET /api/quantitative reads local status and scores plus verified benchmark summaries. Neither endpoint runs strategies. |
| Database | Prisma and MySQL persist trading records, signals, metrics, learning collections, sources, evidence, selection state, strategy revisions, backtests, reviews, YouTube jobs and transcripts, candles, risk settings, decisions and development archive records. Schema and migrations live under prisma. Risk row 1 and strategy activation timestamps are operational controls. |
| Market and risk | src/lib/ibkr, indicators, risk, trading and research separate broker access, market observations, deterministic rules and risk checks. The paper broker worker normally supplies local connection and quote state. It is offline. No current balances, permissions, feed entitlements or TWS settings were tested. |
| Education | src/lib/learning handles transcript import, sections, evidence verification, durable findings, reviews, TJR drafts, exams and adaptive work. Selection, approval and execution have different meanings. Learning queues are paused. No assessment auto-ticks or adaptive starts are allowed through the dashboard. |
| AI | src/lib/grok contains the structured client, pricing, limits, reservations and receipt accounting. Closure short-circuits the status probe and rejects structured calls before quota reservation or network dispatch. The existing .grok-usage ledger remains local. |
| Historical research | src/lib/archive and research cover ingestion policy, versioning, coverage, historical bars, deterministic evaluation and readiness. src/lib/shadow separates simulation, costs and persistent local books. scripts contains offline studies, scoring, reconciliation and report tools. Historical implementations remain available for inspection. |
| Storage | .local holds development archives, benchmark ledgers, study outputs, manifests, diagnostics and shadow state. .env contains private configuration. Git stores source, migrations, tests and reports. Source control alone cannot restore the local installation. |

## Execution boundaries

Normal startup skips market and context assessment resumes, adaptive, YouTube, shadow, historical archive and IBKR workers. This deliberately leaves live panels disconnected and imports without a consumer. The learning API rejects activation, kill-switch release, queue resumption, scans, backtests and designated AI actions. Assessment POST handlers reject jobs. Deactivation and risk edits retaining the kill switch remain available. Other local editing operations still exist. The application is not a read-only database.

The closure setting is versioned source, independent of archived results. It is not an operating-system sandbox. Direct scripts, manual worker commands and administrative database writes bypass the launcher. Do not schedule or run them as part of maintenance. No new training, research, trading, paid calls or validation access is authorized. A broker port alone cannot verify a paper account.

## Evidence and limits

The [freeze](discovery-freeze.md) fixes nine rules, five controls and eight accounting scenarios. Fourteen portfolios across those scenarios yield 112 paths. The primary development period has 1,318 daily changes through April 2, 2026 from 10,000 DKK. The displayed continuation was previously exposed. It is excluded from primary inference and separate from the sealed reserve.

- The smallest unadjusted p was 0.00809919 against a first Holm cutoff of 0.00013889. The monotone adjusted sequence caps at one throughout. Shared assets and scenarios do not supply independent replications.
- Moving-block inference depends on the historical blocks representing future conditions. The short sample, endpoint weighting, dependence and low estimated power limit inference. Inconclusive results cannot establish an edge or prove its absence.
- Persistent portfolios rarely close all exposures. The original 100 trips, 20 per full year and 50 completed exposure episodes remain binding. All three highlighted monthly portfolios exceeded the 15% drawdown limit.
- DKK attribution reflects invested capital, SPY proxy exposure, allocation and timing, FX, distributions and modeled costs. It cannot isolate causal skill or guarantee actual fills. Shared winners and 2024 concentration undermine generalization.
- Educational scores, historical decision logs and simulated returns confer no execution approval. Chart downsampling can hide daily extremes. Use the preserved ledger for reconciliation.

See [benchmark methodology](benchmark-methodology.md), [historical coverage](historical-readiness-2026-12-22.md), [shadow audit](shadow-execution-audit.md), [educational audit](tjr-audit-2026-12-19.md) and [independent review](discovery-phase2b-final.md).

## Closure checks

The only intentional operational database change was pausing one unpaused collection. No migrations ran on the application database. MySQL CHECK TABLE QUICK passed for 26 tables, and orphan queries passed for six declared foreign keys. These checks cover storage and declared links, leaving semantic correctness and backup restoration untested. The final state had zero activated strategies, zero unpaused collections, no import jobs and the kill switch enabled.

All 24 entries across the Phase 2 freeze, results and prior Phase 2B manifests verified. These checks cover named files only. The independent reserve was never read. Keep manifests with their original data and preserve separate secure backups. On mismatch, stop using the affected output and compare against a known-good copy. Do not rewrite a digest to match changed evidence.

The regression run passed 232 tests in 34 suites including four tests with disposable migrated MySQL and mocked providers. TypeScript, ESLint and the production build passed. Local production checks exercised health, database, offline Grok, risk, strategy library, quantitative and discovery responses three times each. Desktop Chrome showed the NO-GO notice in both the default momentum view and Tiered price stress rotation versus SPY. Mobile, provider sessions, long-duration stability and disaster recovery were outside the checks. Node emitted a localStorage path warning during startup without preventing these checks.
