# Dashboard refactor

## Baseline

The local MySQL database had all 10 migrations applied before the refactor. The read-only snapshot counted one collection, 17 sources (six studied videos, ten queued videos, one playlist), 134 findings (40 directly supported, four inferences, 90 pending), one saved strategy, and 2,125 historical candles. There were 362 analysis checkpoints and 355 section logs. The studied videos had 338 of 338 sections through their saved cursors. The queued videos had 24 of 2,285 through their cursors. The queue was enabled and reported a Grok requests-per-minute limit. There were zero saved simulations, scanner decisions, risk overrides, broker trades, positions, signals, bot activities, and account metric records. The YouTube quota table had one row. Dedicated YouTube playlist, video, transcript, and import-job tables were empty.

## Audit and implementation plan

- The dashboard uses a single client shell with an in-memory page selector. Move navigation and its preferences out of the page and make destinations linkable. Consolidate Grok settings under Settings and share system health queries.
- LearningWorkspace mixes source import and progress, citation review, strategy creation and approval, historical research, scanning, risk controls, and journal views. Move each control to its owning workspace and reuse existing evidence and simulation renderers.
- The learning GET endpoint fetches all dashboard models, computes consolidated summaries, and reads YouTube state for every view. Add scoped reads while preserving the original endpoint for existing callers. Keep polling focused on changing worker state.
- PaperPanels includes an unused moving-average simulator. Use the existing rule-based engine for all dashboard simulations. Keep existing IBKR market IPC and the learning and YouTube workers as the integration points.
- Existing finding revisions, strategy references, simulation snapshots, historical candles, risk settings, and scanner decision records are the persistence boundaries. Extend strategy lifecycle additively and preserve existing records. No broker execution is required.

## Data and execution behavior

The strategy lifecycle migration adds nullable archive, predecessor, and pinned snapshot fields. Existing strategies retain their original revision references. New drafts pin their mapped conditions and evidence. Approval for scanner observation remains a manual action. Backtesting can evaluate a mapped draft before approval. The optional fixed target uses the initial stop distance. A stop takes precedence if an intrabar candle reaches both levels and the open does not establish which level was reached first.

The Learning Center refreshes the worker queue and source progress. Knowledge Base refreshes saved findings independently. Settings owns Grok configuration. Risk Management owns the scanner and risk-sized simulation settings. Trading Journal displays scanner observations and simulation reviews. Trade History displays paper fills from TWS.
