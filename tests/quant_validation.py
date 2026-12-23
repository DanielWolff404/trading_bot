"""Integration checks with local, development-only study artifacts."""
import unittest
import json
import numpy as np
import quant as q


class WalkForward(unittest.TestCase):
    def test_purge(self):
        days=np.arange(180)
        times=days*q.HORIZON
        for train,test in q.windows(days,times):
            self.assertLess(max(times[train])+q.HORIZON,min(times[test]))
            self.assertFalse(train[np.where(test)[0][0]-1])
            self.assertEqual(test.sum(),20)

    def test_development(self):
        rows=q.load()
        seen=set()
        for task in q.TASKS:
            eligible=[r for r in rows if r[task] is not None]
            days=np.array([r['day'] for r in eligible])
            times=np.array([r['cutoff'] for r in eligible])
            for train,test in q.windows(days,times):
                self.assertFalse(set(days[train]) & set(days[test]))
                for i in np.flatnonzero(test):
                    key=task,eligible[i]['id']
                    self.assertNotIn(key,seen)
                    seen.add(key)
            self.assertTrue(all(r['gross']>r['net'] and r['n']>0 for r in eligible))
        self.assertEqual(len(seen),16681)

    def test_inputs(self):
        rows=q.load()[:30]
        for group in q.GROUPS:
            x,names=q.matrix(rows,group)
            modified=[dict(r,net=99,gross=12,first=0,regime=2,n=222) for r in rows]
            np.testing.assert_equal(x,q.matrix(modified,group)[0])
            self.assertEqual('targetDistance' in names,group!='Statistics')
            self.assertEqual('mss' in names,group=='Full')

    def test_fold_imputation(self):
        x=np.array([[1,np.nan],[3,2],[5,4],[7,6]],float)
        model=q.estimator('Logistic regression').fit(x,[0,0,1,1])
        model.predict_proba([[10000,5000]])
        np.testing.assert_equal(model[0].statistics_,[4,4])

    def test_scoring(self):
        data=json.loads((q.ROOT/'results.json').read_text())
        self.assertEqual(len(data['scores']),36)
        self.assertEqual(len(data['tests']),72)
        for t in data['tests']:
            self.assertLessEqual(t['p'],t['holm'])
            self.assertLessEqual(t['holm'],1)
            def score(label):
                return next(r['brier'] for r in data['scores'] if r['task']==t['task']
                            and ((r['model']==t['model'] and r['group']==label) or r['model']==label))
            self.assertAlmostEqual(t['gain'],score(t['base'])-score(t['group']))
        for r in data['scores']:
            self.assertEqual(sum(c['support'] for c in r['classes']),r['n'])
            self.assertEqual(sum(b['n'] for b in r['reliability']),r['n']*len(r['classes']))
            if not r['positive']:
                self.assertIsNone(r['net'])
            if r['model']=='geometry' and r['task']=='first':
                self.assertAlmostEqual(r['balanced_accuracy'],.6922737160757831)


if __name__=='__main__':
    unittest.main()
