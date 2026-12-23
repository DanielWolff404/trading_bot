import random
import unittest
from collections import Counter, defaultdict
from prediction_score import Metrics, forecasts, paired
from prediction_pair import compare


class ForecastTests(unittest.TestCase):
    def test_metrics(self):
        m = Metrics(2)
        for y in [0, 0, 1]:
            m.add(y, 1, [0.5, 0.5], 5)
        self.assertEqual(m.summary()['balanced_accuracy'], 0.5)
        self.assertEqual(m.summary()['brier'], 0.25)
        self.assertEqual(list(m.classes())[1]['fp'], 2)
        self.assertAlmostEqual(m.summary()['ece'], 1/6)

    def test_outcome_blind(self):
        history = defaultdict(Counter)
        history['dir5', 'majority', None][1] = 4
        def predict(y):
            return list(forecasts(dict(task='dir5', y=y), history, random.Random(1)))
        self.assertEqual(predict(0), predict(1))
        self.assertEqual(predict(1)[1], ('majority', 1, [1/6, 5/6]))

    def test_blocks(self):
        self.assertEqual(paired([0]*24, range(50)), 1)
        self.assertEqual(paired([1]*24, [0, 1, 2**24-1]), 0.75)

    def test_pairs(self):
        packets = {'a': dict(context=dict(id='x'), evidence=[dict(id='e')])}
        key = {'x': [1, 0, [1, 0, 0], 4]}
        r = dict(digest='a', probabilities=[0, 1, 0], support='s', conflict='c',
                 uncertainty='u', citations=['e'])
        self.assertEqual(compare(packets, [r], key)['grok']['summary']['brier'], 0)
        for replies in [[], [r, r], [dict(r, probabilities=[0, 1, 1])], [dict(r, citations=['z'])]]:
            with self.assertRaises(ValueError):
                compare(packets, replies, key)


if __name__ == '__main__':
    unittest.main()
