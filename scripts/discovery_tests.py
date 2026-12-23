"""Offline regression and exact reproducibility checks against the sealed Phase 2 output."""

import unittest, tempfile, shutil, csv, json
from pathlib import Path
from unittest.mock import patch
import discovery as d
from decimal import Decimal as D
import numpy as np


class DiscoveryTests(unittest.TestCase):
    def test_holm(self):
        np.testing.assert_allclose(
            d.holm([0.05, 0.001, 0.04, 0.5]), [0.12, 0.004, 0.12, 0.5]
        )

    def test_causal(self):
        bars, days, fx = d.p.inputs()
        full = d.schedule(bars, days)
        for year in range(2021, 2027):
            prefix = [
                x for x in days if x < str(year + 1) + "-01-01" and x <= "2026-04-02"
            ]
            short = d.schedule(bars, prefix)
            for k in full:
                self.assertEqual(
                    short[k], {x: w for x, w in full[k].items() if x < prefix[-1]}
                )

    def test_event_timing(self):
        days = ["2020-12-31", "2021-01-04", "2021-01-05", "2021-01-06", "2021-01-07"]
        bars = {"SPY": {x: [D(99), D(99)] for x in days}}
        events = {("SPY", days[1]): (days[2], D(5)), ("SPY", days[2]): (days[3], D(2))}
        nav, orders = d.replay(
            "SPY", "fixed-gross-base", bars, days, dict.fromkeys(days, D(5)), events, {}
        )
        self.assertEqual(nav[1][4], 0)
        self.assertEqual(nav[3][4], orders[0][3] * 2)
        self.assertEqual(nav[4][2], nav[3][2] + nav[3][4])
        self.assertEqual(nav[4][4], 0)

    def test_gap_rejection(self):
        days = ["2020-12-31", "2021-01-04"]
        nav, orders = d.replay(
            "SPY",
            "fixed-price-base",
            {"SPY": {x: [D(120), D(100)] for x in days}},
            days,
            dict.fromkeys(days, D(5)),
            {},
            {},
        )
        self.assertEqual(orders[0][-1], "insufficient settled cash")
        self.assertEqual(nav[-1][-1], 0)
        self.assertEqual(nav[-1][2], nav[0][2])

    def test_frozen_trials(self):
        a = json.loads((d.root / "run/results.json").read_text())
        self.assertEqual(len(a["results"]), 8)
        self.assertEqual(
            sum(
                len(x.get("tests", {}))
                for m in a["results"].values()
                for x in m.values()
            ),
            360,
        )
        self.assertEqual(len(a["decisions"]), 9)
        with (d.root / "run/transactions.csv").open() as f:
            for row in csv.DictReader(f):
                self.assertLess(row["signal"], row["execution"])
                self.assertGreaterEqual(D(row["settled_usd"]), 0)
                self.assertGreaterEqual(int(row["holding_after"]), 0)

    def test_reproduce(self):
        original = d.root
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp)
            shutil.copy(original / "freeze.sha256", target)
            with patch.object(d, "root", target):
                d.main()
            for f in ("daily.csv", "transactions.csv", "results.json"):
                self.assertEqual(
                    d.hashlib.sha256((original / "run" / f).read_bytes()).digest(),
                    d.hashlib.sha256((target / "run" / f).read_bytes()).digest(),
                )


if __name__ == "__main__":
    unittest.main()
