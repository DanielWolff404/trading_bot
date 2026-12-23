"""Offline development integration checks. No request dispatch."""
import json
import unittest
from collections import Counter
from statistics import median, mean
from advantage_score import cohort, ROOT, OUT


class Advantage(unittest.TestCase):
    def test_alignment(self):
        features = {r['id']:r for r in json.loads((OUT/'features.json').read_text())}
        contexts = json.loads((ROOT/'contexts.json').read_text())
        self.assertEqual(len(contexts),120)
        for c in contexts:
            r = features[c['id']]
            self.assertEqual((r.get('high'),r.get('low'),r['c']), (c['target'],c['stop'],c['observations']['close']))
        bands = [[],[]]
        with (ROOT/'observations.ndjson').open() as f:
            for r in map(json.loads,f):
                if r['task']=='first' and r['day']>=60:
                    v=features[r['id']]
                    bands[r['momentum']].append((v['up'],v['down'],v['up']<v['down'],r['y']))
        for i,band in enumerate(bands):
            print('Momentum',i,len(band),'median distances, target nearer fraction, hit rate',
                  [round((median if j<2 else mean)(x),4) for j,x in enumerate(zip(*band))])
        self.assertEqual(sum(map(len,bands)),8077)

    def test_paired_synthetic(self):
        packets = list(map(json.loads,(ROOT/'blind.ndjson').read_text().splitlines()))
        replies = [dict(digest=p['digest'], probabilities=[.25,.5,.25],support='fixture',
                        conflict='fixture',uncertainty='fixture',citations=[p['evidence'][0]['id']])
                   for p in packets]
        n=Counter()
        for task,day,y,move,calls in cohort(replies):
            self.assertGreaterEqual(day,60)
            self.assertIn('geometry',calls)
            if task=='regime':
                self.assertEqual(len(calls),6)
                self.assertEqual(calls['grok'][0],1)
            else:
                self.assertIn('controlled+m',calls)
                self.assertNotIn('grok',calls)
            n[task]+=1
        self.assertEqual(n,{'first':8077,'regime':120})


if __name__=='__main__':
    unittest.main()
