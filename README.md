# GHØST Trading

**Systematic strategy discovery · Completed · NO-GO · 23 December 2026**

No statistically reliable trading advantage has been established. Phase 2B is closed. Of nine candidates, zero were accepted, two rejected and seven inconclusive. All strategies are inactive. Independent validation remains sealed. No successor research is scheduled.

GHØST is a local Next.js dashboard for reviewing historical research, educational evidence, portfolio diagnostics and paper trading safeguards. The closed baseline starts the dashboard alone. Provider workers and automatic research are offline. Existing screens and historical performance figures confer no trading authority.

## Review the baseline locally

Use the existing installation with Node.js, npm, local MySQL, the approved local environment and preserved research artifacts. The dependency versions are pinned by the lockfile. A source checkout alone lacks the private datasets, MySQL contents and frozen result files.

- Keep `TRADING_MODE=paper` and `ENABLE_ORDERS=false`. Verify the Emergency Kill Switch is enabled in Risk Management and no strategy is approved in Strategy Library.
- Use `npm run dev` for development on loopback port 3001. For a production check, stop the development server before running `npm run build` and `PORT=3001 npm start`. Production defaults to 3000 without a port override.
- Open [Quantitative Intelligence](http://127.0.0.1:3001/?page=quantitative-intelligence). Confirm the NO-GO decision, 112 paths, 360 comparisons and zero accepted. Scenario and comparator changes affect the historical view only.
- Check `/api/health` for server liveness and `/api/status/database` for MySQL connectivity. Disconnected broker and AI indicators are expected in this baseline.
- Keep secrets, market data, usage ledgers, provider responses, transcripts, screenshots and database backups outside Git. Never regenerate studies to repair missing files. Restore verified local copies.

## Verification

Run from the repository root with no workers running. The Jest integration suite requires a separate, empty, migrated MySQL schema whose name starts with `ghost_youtube_test`. Set `YOUTUBE_TEST_DATABASE_URL` only for that disposable schema. Without it four integration tests are skipped. The context fixture test also needs the existing local development packet file.

```sh
npm test -- --runInBand
npm run type-check
npm run lint
npm run build
shasum -a 256 -c .local/discovery/freeze.sha256
shasum -a 256 -c .local/discovery/checksums.sha256
shasum -a 256 -c .local/phase2b/checksums.sha256
```

## Decision record

- [Current architecture, operating controls and limitations](docs/research-baseline.md)
- [Roadmap](ROADMAP.md)
- [Preregistration](docs/benchmark-preregistration.md) and [Phase 2 freeze](docs/discovery-freeze.md)
- [Original results](docs/discovery-results.md), [diagnostics](docs/discovery-phase2b.md) and [independent review](docs/discovery-phase2b-final.md)

Earlier implementation guides describe historical configurations. Follow this baseline for current operations.
