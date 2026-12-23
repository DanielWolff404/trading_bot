"""Read-only replay of the original forecast stream plus cutoff-only fitted scores."""
import csv
import json
import math
import random
import sys
from collections import Counter, defaultdict
from itertools import groupby
from pathlib import Path
from prediction_score import ROOT, Metrics, forecasts, SEED, MODELS, largest, paired
from prediction_pair import prepare, compare

OUT = Path('.local/advantage')


def save(name, rows):
    with (OUT/(name+'.csv')).open('w') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def cohort(replies=None, *, allow_uncited=False):
    key = json.loads((ROOT/'pair-key.json').read_text())
    packets = prepare()
    assert list(packets.values()) == list(map(json.loads, (ROOT/'blind.ndjson').read_text().splitlines()))
    ai = {}
    if replies is not None:
        compare(packets, replies, key, allow_uncited=allow_uncited)
        ai = {packets[r['digest']]['context']['id']:r['probabilities'] for r in replies}
    fits = defaultdict(dict)
    for r in json.loads((OUT/'fits.json').read_text()):
        fits[r['task'], r['id']][r['model']] = r['p']
    rng = random.Random(SEED)
    history = defaultdict(Counter)
    with (ROOT/'observations.ndjson').open() as f:
        for day, rows in groupby(map(json.loads, f), lambda r:r['day']):
            batch = list(rows)
            for r in batch:
                if day < 60 or r['y'] is None:
                    continue
                calls = {m:(c,p) for m,c,p in forecasts(r,history,rng) if m!='reversion'}
                t, uid = r['task'], r['id']
                if t != 'first' and not (t == 'regime' and uid in key):
                    continue
                if t == 'regime':
                    assert [r['y'], *calls['intelligence'], r['ret']] == key[uid]
                    if ai:
                        calls['grok'] = largest(ai[uid]), ai[uid]
                for m,p in fits[t,uid].items():
                    assert abs(sum(p)-1)<1e-8
                    calls[m] = largest(p),p
                yield t, day, r['y'], r['ret'], calls
            for r in batch:
                if r['y'] is not None:
                    for m in MODELS[1:]:
                        history[r['task'],m,r.get(m)][r['y']] += 1


def run(replies=None, *, allow_uncited=False, writer=save):
    stats, entropy, losses = {}, Counter(), Counter()
    for task,day,y,move,calls in cohort(replies, allow_uncited=allow_uncited):
        for model,(call,p) in calls.items():
            for split in ('all','early' if day<120 else 'late'):
                k = task,split,model
                if k not in stats:
                    stats[k] = Metrics(len(p))
                stats[k].add(y,call,p,move)
                entropy[k] -= sum(v*math.log2(v) for v in p if v)
            losses[task,model,(day-60)//5] += sum((v-int(j==y))**2 for j,v in enumerate(p))/len(p)
    metrics, classes = [], []
    for (t,s,m),v in stats.items():
        if s=='all':
            assert v.n == (8077 if t=='first' else 120)
        meta = dict(task=t,split=s,model=m)
        metrics.append(dict(**meta,**v.summary(),accuracy=sum(v.hits.values())/v.n,
                            entropy_bits=entropy[t,s,m]/v.n))
        classes.extend(dict(**meta,**x) for x in v.classes())
    assert round(stats['first','all','momentum'].summary()['balanced_accuracy'],4)==.6124
    rng = random.Random(SEED)
    draws = [rng.getrandbits(24) for _ in range(99999)]
    tests = []
    groups = [('first',m,m+'+m') for m in ('geometry','controlled')]
    if replies is not None:
        groups += [('regime',m,'grok') for m in ('random','majority','momentum','geometry','intelligence')]
    for t,a,b in groups:
        d = [round(1e10*(losses[t,a,i]-losses[t,b,i])) for i in range(24)]
        new,old = [stats[t,'all',m].summary() for m in (b,a)]
        tests.append(dict(task=t,base=a,added=b,brier_gain=old['brier']-new['brier'],
                          ba_gain=new['balanced_accuracy']-old['balanced_accuracy'],p=paired(d,draws)))
    for t in ('first','regime'):
        family = sorted([r for r in tests if r['task']==t],key=lambda x:x['p'])
        adj = 0
        for i,r in enumerate(family):
            adj = max(adj,min(1,r['p']*(len(family)-i)))
            r['holm'] = adj
    prefix = 'paired-' if replies is not None else ''
    writer(prefix+'metrics',metrics)
    writer(prefix+'classes',classes)
    writer(prefix+'increments',tests)


if __name__ == '__main__':
    run(json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv)>1 else None)
