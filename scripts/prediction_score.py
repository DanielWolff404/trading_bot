"""Offline forecast evaluation. No broker, network or trading dependencies."""
import csv
import json
import math
import random
from collections import Counter, defaultdict
from itertools import groupby
from pathlib import Path

ROOT = Path('.local/prediction')
MODELS = ['random', 'majority', 'momentum', 'reversion', 'intelligence']
SEED = 381006


def save(name, rows):
    with (ROOT / (name + '.csv')).open('w') as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def largest(values):
    return max(range(len(values)), key=values.__getitem__)


class Metrics:
    def __init__(self, k):
        self.k = k
        self.actual, self.calls, self.hits = Counter(), Counter(), Counter()
        self.moves = Counter()
        self.bins = defaultdict(Counter)
        self.n = self.loss = self.signed = 0

    def add(self, y, call, probs, move):
        self.n += 1
        self.actual[y] += 1
        self.calls[call] += 1
        self.hits[y] += int(y == call)
        self.moves[call] += move
        self.signed += move * (2 * call / (self.k - 1) - 1)
        for j, p in enumerate(probs):
            b = self.bins[j, min(9, int(p * 10))]
            b['n'] += 1
            b['sum'] += p
            b['yes'] += int(y == j)
            self.loss += (p - int(y == j)) ** 2

    def classes(self):
        for j in range(self.k):
            tp, n, calls = self.hits[j], self.actual[j], self.calls[j]
            fp = calls - tp
            yield dict(label=j, support=n, calls=calls, tp=tp, fp=fp, fn=n-tp,
                       tn=self.n-n-fp, precision=tp/calls if calls else None,
                       recall=tp/n if n else None, fpr=fp/(self.n-n) if self.n > n else None,
                       mean_bps=self.moves[j]/calls if calls else None)

    def summary(self):
        classes = list(self.classes())
        ba = (sum(x['recall'] for x in classes)/self.k
              if all(x['support'] for x in classes) else None)
        return dict(n=self.n, balanced_accuracy=ba,
                    macro_precision=sum(x['precision'] or 0 for x in classes)/self.k,
                    macro_recall=ba, fp=sum(x['fp'] for x in classes),
                    brier=self.loss/(self.k*self.n),
                    ece=sum(abs(b['sum']-b['yes']) for b in self.bins.values())/(self.k*self.n),
                    signed_bps=self.signed/self.n)


def forecasts(row, history, rng):
    task = row['task']
    k = 3 if task == 'regime' else 2
    base = history[task, 'majority', None]
    for model in MODELS:
        signal = row.get(model)
        counts = history[task, model, signal]
        dist = [counts[j]+1 for j in range(k)]
        call = largest([base[j] for j in range(k)]) if signal is None else signal
        if model == 'random':
            yield model, rng.randrange(k), [1/k]*k
        else:
            yield model, call, [v/sum(dist) for v in dist]


def paired(diffs, draws):
    tables = [[sum(d if bits >> j & 1 else -d for j, d in enumerate(diffs[i:i+6]))
               for bits in range(64)] for i in range(0, 24, 6)]
    threshold = abs(sum(diffs))
    extreme = sum(abs(sum(t[(bits >> (6*i)) & 63] for i, t in enumerate(tables)))
                  >= threshold for bits in draws)
    return (1+extreme)/(1+len(draws))


def comparisons(stats, blocks):
    rng = random.Random(SEED)
    draws = [rng.getrandbits(24) for _ in range(99999)]
    rows = []
    for (split, task, model), m in stats.items():
        if split != 'all' or model == 'intelligence':
            continue
        intel = stats[split, task, 'intelligence']
        scale = math.prod(m.actual.values())
        diffs = [sum((blocks[task, 'intelligence', i, j]-blocks[task, model, i, j])
                     * (scale//m.actual[j]) for j in range(m.k)) for i in range(24)]
        rows.append(dict(task=task, benchmark=model, delta=sum(diffs)/(scale*m.k),
                         p=paired(diffs, draws)))
        assert abs(intel.summary()['balanced_accuracy']-m.summary()['balanced_accuracy']
                   - rows[-1]['delta']) < 1e-10
    assert len(rows) == 32
    adjusted = 0
    for i, row in enumerate(sorted(rows, key=lambda x: x['p'])):
        adjusted = max(adjusted, min(1, (len(rows)-i)*row['p']))
        row['holm'] = adjusted
    save('comparisons', rows)


def run():
    rng = random.Random(SEED)
    ids = {x['id'] for x in json.loads((ROOT/'contexts.json').read_text())}
    stats, key, ends = {}, {}, {}
    history, blocks, diagnostics = defaultdict(Counter), Counter(), Counter()
    with (ROOT/'observations.ndjson').open() as f:
        for index, (day, rows) in enumerate(groupby(map(json.loads, f), lambda r: r['day'])):
            assert day == index
            batch = list(rows)
            for r in batch:
                t, y = r['task'], r['y']
                pair = t, r['symbol']
                assert ends.get(pair, 0) <= r['cutoff']
                ends[pair] = r['cutoff'] + r['h']*60000
                if day < 60:
                    continue
                split = 'early' if day < 120 else 'late'
                diagnostics[split, t, str(y), r.get('detail', '')] += 1
                if y is None:
                    continue
                for model, call, probs in forecasts(r, history, rng):
                    if model == 'intelligence' and t == 'regime' and r['id'] in ids:
                        key[r['id']] = [y, call, probs, r['ret']]
                    blocks[t, model, (day-60)//5, y] += int(call == y)
                    for group in ('all', split):
                        k = group, t, model
                        if k not in stats:
                            stats[k] = Metrics(len(probs))
                        stats[k].add(y, call, probs, r['ret'])
            for r in batch:
                if r['y'] is not None:
                    for m in MODELS[1:]:
                        history[r['task'], m, r.get(m)][r['y']] += 1
    assert day == 179 and len(key) == len(ids) == 120
    (ROOT/'pair-key.json').write_text(json.dumps(key))
    metrics, classes, calibration = [], [], []
    for (split, task, model), m in sorted(stats.items()):
        meta = dict(split=split, task=task, model=model)
        metrics.append(dict(**meta, **m.summary()))
        classes.extend(dict(**meta, **x) for x in m.classes())
        for (j, b), v in sorted(m.bins.items()):
            calibration.append(dict(**meta, label=j, bin_index=b, n=v['n'],
                                    forecast=v['sum']/v['n'], actual=v['yes']/v['n']))
    save('metrics', metrics)
    save('classes', classes)
    save('calibration', calibration)
    save('counts', [dict(split=s, task=t, label=y, detail=d, n=n)
                    for (s, t, y, d), n in diagnostics.items()])
    comparisons(stats, blocks)


if __name__ == '__main__':
    run()
