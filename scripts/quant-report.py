"""Export the saved study. No refit or selection."""
import csv
import json
from pathlib import Path

root=Path('.local/quant')
study=json.loads((root/'results.json').read_text())
tables={name:[] for name in ('metrics','importance','classes','reliability','folds')}
tables['comparisons']=study['tests']
for row in study['scores']:
    key={k:row[k] for k in ('task','model','group')}
    tables['metrics'].append({k:v for k,v in row.items() if not isinstance(v,list)})
    for name in ('importance','classes','reliability'):
        tables[name].extend({**key,**item} for item in row[name])
    tables['folds'].extend(dict(**key,fold=i+1,brier=x) for i,x in enumerate(row['folds']))
for name,rows in tables.items():
    with (root/(name+'.csv')).open('w') as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)

def fmt(n,formula='.5f'):
    return format(n,formula) if n is not None else '—'


report=['# GHØST quantitative intelligence · 21 December 2026','',
        'No full learner significantly improved probability forecasts over the geometry benchmark on either task. No learner showed a reliable benefit from adding the remaining TJR features once geometry was present. Results are exploratory and apply to these labels and configurations.','',
        'The [protocol](quantitative-protocol.md) specifies six expanding chronological folds. Brier and calibration error (ECE) are lower when better. Precision and recall below refer to the positive class. Gross and net returns are conditional forward basis points per isolated cash-funded observation. A dash means no calls.','']
for task,title in [('regime','30-minute regime · bullish class · 8,604 cases'),('first','Target before stop · target first · 8,077 cases')]:
    report+=['## '+title,'','| Model | Balanced accuracy | Precision | Recall | Brier | ECE | Calls | Gross bp | Net bp |',
             '|---|---:|---:|---:|---:|---:|---:|---:|---:|']
    for r in study['scores']:
        if r['task']!=task or r['group'] not in ('Full','Benchmark'):
            continue
        c=r['classes'][-1]
        report.append(f"| {r['model']} | {r['balanced_accuracy']:.2%} | {fmt(c['precision'],'.2%')} | {c['recall']:.2%} | {r['brier']:.5f} | {r['ece']:.2%} | {r['positive']} | {fmt(r['gross'],'.2f')} | {fmt(r['net'],'.2f')} |")
    report+=['','Positive gains favor adding features. Adjusted p-values cover all 72 paired Brier comparisons.','',
             '| Learner | Geometry gain over statistics | Holm p | Further TJR gain | Holm p | Full gain over geometry alone | Holm p |',
             '|---|---:|---:|---:|---:|---:|---:|']
    for r in study['scores']:
        if r['task']!=task or r['group']!='Full':
            continue
        tests=[t for t in study['tests'] if t['task']==task and t['model']==r['model']]
        comparisons=[next(t for t in tests if t['group']=='Statistics + geometry'),
                     next(t for t in tests if t['base']=='Statistics + geometry'),
                     next(t for t in tests if t['base']=='geometry')]
        report.append('| '+r['model']+' | '+' | '.join(f"{t['gain']:+.6f} | {t['holm']:.5f}" for t in comparisons)+' |')
    report+=['','| Full learner | Train Brier | Held-out Brier | Fold range | Top three held-out permutation effects |',
             '|---|---:|---:|---:|---|']
    for r in study['scores']:
        if r['task']==task and r['group']=='Full':
            top=', '.join(f"{i['feature']} ({i['gain']:+.6f})" for i in r['importance'][:3])
            report.append(f"| {r['model']} | {r['train']:.5f} | {r['brier']:.5f} | {min(r['folds']):.5f}–{max(r['folds']):.5f} | {top} |")
    report.append('')
report+=['## Interpretation','',
         'The full regime models predicted range in at least 8,596 of 8,604 cases each. Near-zero directional recall explains the near-chance balanced accuracy. The tiny bullish subsets cannot support robust return estimates.','',
         'Geometry added information about which barrier was likely to be reached first. Once included, the extra TJR features significantly worsened random forest Brier on that endpoint. The remaining incremental tests were inconclusive. The models had lower training loss than held-out loss, particularly random forest. This is compatible with overfitting or distribution changes. No positive-call subset with observations had positive mean returns after estimated costs. The cash benchmark was zero.','',
         'Class codes are bearish, range, bullish (0, 1, 2) or other, target first (0, 1). Calibration bins are 0–9 in steps of 0.1.','',
         ' · '.join(f'[{k.title()}](../.local/quant/{k}.csv)' for k in tables)]
Path('docs/quantitative-results.md').write_text('\n'.join(report)+'\n')
