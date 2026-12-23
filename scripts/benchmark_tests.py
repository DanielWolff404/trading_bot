"""Small synthetic ledger tests, independent of any historical dataset."""

import unittest
from benchmark_phase1 import simulate, fee


class BenchmarkTests(unittest.TestCase):
    def setUp(self):
        self.days = ["2019-01-02", "2019-01-03", "2019-01-04", "2019-01-07"]
        self.fx = dict.fromkeys(self.days, 7)
        self.data = {"X": {d: dict(mark=100, opening=100, split=1) for d in self.days}}
        self.events = {"X": {}}

    def replay(self):
        return simulate(
            self.data, self.days, self.fx, self.events, ["X"], False, True, 1
        )

    def test_fee(self):
        self.assertAlmostEqual(fee(1, 200), 1.01)
        self.assertAlmostEqual(fee(1, 25), 0.26)

    def test_gap_cannot_force_negative_cash(self):
        self.data["X"][self.days[1]]["opening"] = 110
        result, _, trades = self.replay()
        self.assertEqual(result["rejected"], 1)
        self.assertEqual(trades[0][3], 14)
        self.assertEqual(result["held"], 0)

    def test_entitlement_and_payment(self):
        self.events["X"] = {d: dict(amount=1, pay=self.days[2]) for d in self.days[1:3]}
        _, nav, _ = self.replay()
        self.assertEqual([x[3] for x in nav], [0, 0, 14, 0])
        self.assertAlmostEqual(nav[3][2] - nav[2][2], 14)

    def test_split_is_wealth_neutral(self):
        for d in self.days[2:]:
            self.data["X"][d].update(mark=50, opening=50)
        self.data["X"][self.days[2]]["split"] = 2
        _, nav, _ = self.replay()
        self.assertEqual(nav[1][1], nav[-1][1])


if __name__ == "__main__":
    unittest.main()
