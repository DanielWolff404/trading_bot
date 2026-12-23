# Adaptive Learning

The supervised worker starts with `npm run dev`. Learning Center → Adaptive Learning displays its heartbeat. Select the paid learning checkbox and Start to authorize a bounded job. The worker continues with the browser closed and resumes saved work after restart. Legacy jobs require explicit Resume. Daily budget and request limits defer work until the ledger reset. Pause persists through resets. Pause and Stop take effect between requests. Interrupted requests retain their cost reservation. Interrupted exams retire the exposed form.

The worker caches local screening in `.grok-usage/adaptive-screen.json` per audit. It checks partial citations and looks for instructional language near keywords in previously empty sections. This heuristic can miss instructions. It never repeats extraction. Each cycle prioritizes failed concepts and then checks up to eight previously unreviewed partial claims, favoring missed lessons and reserving request slots for the exam. Manual findings remain outside the queue.

The engine reads completed full exams, excluding failed-only retests and invalid mixed-format runs. It groups errors by lesson or practical skill. Study prompts contain the concept, lesson and surrounding transcript text. Questions, student answers and grading keys stay out of those prompts. A proposed educational note needs an exact excerpt, a unique source timestamp and a second model check. The model check is fallible. Notes are local study aids for the open-book exam and never enter strategy approval or order execution.

Two fixed held-out forms each contain ten theory questions and ten synthetic scenarios. The engine reserves a form before dispatch and refuses previously seen questions. After both forms are exposed, add independently keyed material to adaptive-bank.ts before further assessment. Keep existing forms and their order. The 120-question baseline and smaller focused tests have different coverage and weights. Percentage-point differences guide the loop but do not establish a causal improvement. Every missed practical question, including a citation miss, is conservatively counted as critical. The educational gate requires at least 90% overall, theory and practical with zero critical errors.

## Local records

Keep the private .grok-usage directory with this installation. adaptive.json holds run checkpoints, proposals, evidence, assessment keys and receipts. Deleting it would lose the record of used forms. The existing Grok usage ledger enforces shared limits. The per-job estimate keeps a conservative reservation when no usage receipt is available.

Refresh the read-only MySQL audit from the project root after evidence changes.

```sh
node -r dotenv/config -r ts-node/register/transpile-only scripts/adaptive-audit.ts
```

Each run writes a separate audit-*.json file and refreshes adaptive-audit.json for the dashboard. No findings, logs or approvals are rewritten.

## 19 December 2026 audit

All 507 saved findings were checked against stored transcript sections. 419 effective citations matched quotation and timestamp. The 88 remaining citations need reconciliation or lack usable timestamps. The classification also considers prior educational reviews, provenance, exact repeats and recorded relation reviews.

| Classification | Count |
| --- | ---: |
| Verified | 37 |
| Partially verified | 339 |
| Requires manual review | 106 |
| Duplicate | 22 |
| Unsupported | 3 |
| Contradictory | 0 |

Partial means the citation matched but the claim still needs review. Duplicate groups retain a preferred representative, prioritizing verified records. All eight recorded contradiction pairs had existing contextual resolutions. This screen cannot rule out new semantic conflicts.

All 2,623 sections had analysis checkpoints. Strategy Explained sections 1–8 had no corresponding completion log rows. The checkpoints for sections 1 and 4 each held one finding and the other six were empty. Section 9 had a completed log. The records do not establish why logging was absent earlier. No logs were reconstructed.

Of 2,202 empty analyses, 348 matched the audit's trading vocabulary. The full audit lists their section numbers and terms. This is a review queue. Keyword presence cannot establish an omitted claim, and absence cannot exclude one.

The last valid course assessment scored 92/120, including 79/100 theory and 13/20 practical. No adaptive provider request or independent reassessment was run during implementation.
