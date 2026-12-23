"""Render only the frozen run. No selection or further testing."""

import json, csv
from pathlib import Path

out = Path(".local/discovery/run")
a = json.loads((out / "results.json").read_text())
m = a["results"]
primary = m["fixed-gross-base"]
with (out / "comparisons.csv").open("w", newline="") as f:
    w = csv.writer(f)
    w.writerow(
        "scenario strategy control net_difference cagr_difference lower95_daily raw_p holm mean10 mean20 mean40".split()
    )
    for mode, rows in m.items():
        for s in a["rules"]:
            for b, t in rows[s]["tests"].items():
                w.writerow(
                    [
                        mode,
                        s,
                        b,
                        rows[s]["net"] - rows[b]["net"],
                        rows[s]["cagr"] - rows[b]["cagr"],
                        *[
                            t[k]
                            for k in [
                                "lower",
                                "p",
                                "holm",
                                "mean10",
                                "mean20",
                                "mean40",
                            ]
                        ],
                    ]
                )
with Path("docs/discovery-results.md").open("w") as f:

    def line(s=""):
        print(s, file=f)

    line(
        """# GHØST Phase 2 • 22 December 2026

**Stop. No reliable economic advantage was established.** Zero accepted, seven inconclusive and two rejected. All 360 adjusted p-values were 1. No candidate qualifies for independent evaluation. This outcome leaves open the possibility of effects too small or infrequent for this design to resolve.

## Fixed gross income, normal execution

Synchronized 10,000 DKK wallets funded December 31, 2020. The first open was January 4, 2021. Primary results end April 2, 2026 after 1,318 sessions. All costs in DKK. Turnover is cumulative one-way traded notional summed across purchases and sales divided by mean equity. Trips count completed flat-to-flat instrument positions and episodes require a return to portfolio cash.

| Portfolio | Net | CAGR | Max DD | Sharpe | Trips | Episodes | Turnover | Costs | Decision |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|"""
    )
    for k, r in primary.items():
        line(
            f"| {k} | {r['net']:.2%} | {r['cagr']:.2%} | {r['dd']:.2%} | {r['sharpe']:.2f} | {r['trips']} | {r['episodes']} | {r['turnover']:.2f}× | {r['cost']:.2f} | {a['decisions'].get(k,{}).get('status','Control')} |"
        )
    line(
        """
## Turnover and uncertainty

The matched relative-strength comparison used identical six-month ranking and three slots. Monthly turnover was 27.93× versus 68.53× weekly. Fixed costs fell by about 1,257 DKK and monthly net return was higher across all eight scenarios. Timing, holdings and integer sizing also changed. The result supports lower observed costs in this comparison. It cannot isolate a causal return benefit. Both frequencies exceeded the drawdown cap and lacked independent episodes.

Swing and reversal met activity requirements and lost money. Several slower rules had positive returns but too few independent exposures. Whole shares left some targeted allocations empty. The equal-target control remains a sizing diagnostic. The preselected survivors, overlapping instruments and previously inspected history constrain generalization.

Paired daily excess against Monthly mix, one-sided 95% lower bound in basis points. A failed annualTrips gate means fewer than 20 exits in at least one full year. A failed years gate means fewer than four positive full-year excess returns.

| Rule | Lower bp | Raw p | Holm | Failed gates |
|---|---:|---:|---:|---|"""
    )
    for k, v in a["decisions"].items():
        t = primary[k]["tests"]["Monthly mix"]
        line(
            f"| {k} | {t['lower']*10000:.3f} | {t['p']:.5f} | {t['holm']:.5f} | {', '.join(v['failed'])} |"
        )
    line(
        """
## Continuous walk-forward returns

History begins August 3, 2017. Fixed rules use expanding available history with trailing lookbacks. No models, training labels or annual resets. The final column is April 6–December 18, 2026 diagnostic continuation and contributes to no gate.

| Portfolio | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 through Apr 2 | Exposed |
|---|---:|---:|---:|---:|---:|---:|---:|"""
    )
    for k, r in primary.items():
        line(
            "| "
            + k
            + " | "
            + " | ".join(f"{v:.2%}" for v in r["annual"] + [r["diagnostic"]])
            + " |"
        )
    line(
        """
## Net return sensitivity

F and T refer to Fixed and Tiered, G and P to conditional gross income and price only. The second column in each pair doubles spread and slippage. Fees and FX remain modeled. Actual pricing is unverified. Only the registered primary decides classification.

| Portfolio | FG | FG stress | FP | FP stress | TG | TG stress | TP | TP stress |
|---|---:|---:|---:|---:|---:|---:|---:|---:|"""
    )
    for k in primary:
        line(
            "| "
            + k
            + " | "
            + " | ".join(f"{r[k]['net']:.2%}" for r in m.values())
            + " |"
        )
    line(
        """
## Reproduction and limits

See the [frozen protocol and research sources](discovery-freeze.md), [original gates](benchmark-preregistration.md) and [economic conventions](benchmark-phase1c.md). Read-only MySQL checks confirmed 4,392 stored batches and 568,668 development bars. Computations use hash-checked daily pages from snapshot e2bb35f157e84ec74dfb7c61a37ae4b68f689bca61d88d35cbef6db999f465ac and the 650-event ledger. The original freeze digest starts d0fa4287. The local checksum is an integrity record without independent timestamp attestation.

Whole shares only. No detected hard violations. Funding includes FX friction, dividends become spendable strictly after payable date, sales settle before reuse, and rejected purchases remain logged. Price-only omits income. Neither tax, interest nor terminal liquidation is modeled. Opening proxies cannot certify execution. Reported costs include funding, commissions and adverse execution. The Dec 31 ledger row is post-funding while the curve starts at 10,000 DKK before friction.

From the project root run `.local/quant-env/bin/python scripts/discovery_tests.py -v` with NumPy 1.26.4. The tests replay in temporary storage and compare exact ledger and results hashes. Run `python3 scripts/discovery_report.py` to regenerate this summary and comparisons. Run `shasum -a 256 -c .local/discovery/checksums.sha256` for artifact integrity.

The local directory `.local/discovery/run` contains transactions.csv (all scheduled attempts reaching execution, including cash rejections), daily.csv (post-close balances, cumulative costs, positions count and settlements), comparisons.csv (360 benchmark contrasts) and results.json (all scenarios, annual counts, curves, statistics and decisions). The ledger includes diagnostic dates. Filter through April 2 for primary analysis. No parameters were changed after evaluation.
"""
    )
