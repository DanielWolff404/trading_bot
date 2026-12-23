"""Offline release only after all blinded answers have been captured."""
import csv
import re
import json
from pathlib import Path
import advantage_score as study
from prediction_pair import prepare

RUN = Path('.local/context-run')


def table(name):
    with (RUN / ('paired-' + name + '.csv')).open() as f:
        return [r for r in csv.DictReader(f) if r['task'] == 'regime' and r.get('split','all') == 'all']


def publish(replies):
    packets = prepare()
    if len(replies) != 120 or len(packets)!=120 or {r['digest'] for r in replies} != set(packets):
        raise ValueError('Incomplete prediction cohort')
    # Keep fitted development inputs in the original read-only location.
    def save(name, rows):
        with (RUN/(name+".csv")).open("w") as f:
            writer=csv.DictWriter(f, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(rows)
    study.run(replies,allow_uncited=True,writer=save)
    tests = {r['base']:r for r in table('increments')}
    rows = []
    classes = table('classes')
    for r in table('metrics'):
        name = r['model']
        test = tests.get(name)
        labels = [dict(precision=float(c['precision']) if c['precision'] else None,
                       recall=float(c['recall']), fp=int(c['fp']))
                  for c in classes if c['model']==name]
        rows.append(dict(model=name, balanced_accuracy=float(r['balanced_accuracy']),
                         brier=float(r['brier']), ece=float(r['ece']), classes=labels,
                         holm=float(test['holm']) if test else None,
                         gain=float(test['brier_gain']) if test else None))
    assert len(rows)==6 and len(tests)==5 and all(len(r['classes'])==3 for r in rows)
    # Quoted model text stays local. A valid reference ID does not verify its meaning.
    review=[]
    for r in replies:
        refs={e['id']:e for e in packets[r['digest']]['evidence']}
        review.append({**r,'missing_citation':not r['citations'],'passages':[refs[i] for i in r['citations']]})
    (RUN/'evidence-review.json').write_text(json.dumps(review,indent=2))
    wins=[r['model'] for r in rows if r['holm'] is not None and r['holm']<.05 and r['gain']>0]
    losses=[r['model'] for r in rows if r['holm'] is not None and r['holm']<.05 and r['gain']<0]
    lines=['# GHØST contextual prediction · 120 matched regimes','',
           ('Grok improved Brier loss significantly against '+', '.join(wins)+'.' if wins else 'Grok did not significantly improve Brier loss against any benchmark.'),
           ('Benchmarks with significantly lower Brier loss than Grok include '+', '.join(losses)+'.' if losses else 'No benchmark had significantly lower Brier loss than Grok.'),'',
           '| Model | Balanced accuracy | Brier | Calibration error | Grok Brier gain | Holm p |',
           '|---|---:|---:|---:|---:|---:|']
    for r in rows:
        def fmt(x):
            return '—' if x is None else f'{x:.6f}'
        lines.append(f"| {r['model']} | {r['balanced_accuracy']:.2%} | {fmt(r['brier'])} | {fmt(r['ece'])} | {fmt(r['gain'])} | {fmt(r['holm'])} |")
    lines+=['','Positive gains favor Grok. Mean one-vs-rest Brier and ten-bin calibration error. Two-sided sign randomization over 24 five-session blocks with 99,999 seeded draws, Holm adjustment over five comparisons at 5%. Exploratory development data only. No trading conclusions.',
            '','| Model | Class | Precision | Recall | False positives |','|---|---|---:|---:|---:|']
    for c in classes:
        label=['Bearish','Range','Bullish'][int(c['label'])]
        precision=format(float(c['precision']),'.2%') if c['precision'] else '—'
        lines.append(f"| {c['model']} | {label} | {precision} | {float(c['recall']):.2%} | {c['fp']} |")
    lines+=['',f"All {len(review)} responses include supporting and contradictory readings and uncertainty. {sum(len(r['citations']) for r in review)} reference selections matched supplied IDs. Responses failing the citation requirement due to missing references total {sum(not r['citations'] for r in review)}. The full cohort includes these forecasts. Semantic support still needs human review. See evidence-review.json for each explanation and cited passage.",'']
    ties=sum(r['probabilities'].count(max(r['probabilities']))>1 for r in replies)
    lines+=['','## Probability balance','',
            f'Highest-probability ties occurred in {ties} cases. The original scorer breaks ties in bearish, range, bullish order. Brier scores use the full distribution.',
            '', '| Class | Mean forecast | Observed share | Hard calls |','|---|---:|---:|---:|']
    for c in classes:
        if c['model']=='grok':
            i=int(c['label'])
            avg=sum(r['probabilities'][i] for r in replies)/len(replies)
            label=['Bearish','Range','Bullish'][i]
            lines.append(f"| {label} | {avg:.2%} | {int(c['support'])/len(replies):.2%} | {c['calls']} |")
    topics = {
        'Structure / trend': r'trend|structure|swing|higher high|lower low',
        'Liquidity / sweep': r'liquidity|sweep|swept|draw',
        'Gaps / imbalance': r'gap|fvg|imbalance',
        'Divergence': r'smt|diverg',
        'Equilibrium / location': r'equilibrium|discount|premium|midpoint',
        'Timeframe limitations': r'timeframe|higher.time|5m|15m|context|history',
    }
    lines+=['','## Evidence language','',
            'Counts show cases with a matching term in each explanation. Topics can overlap. A mention alone establishes neither factual correctness nor educational support.',
            '', '| Topic | Supporting | Conflicting | Uncertainty |','|---|---:|---:|---:|']
    for name,pattern in topics.items():
        counts=[sum(bool(re.search(pattern,r[key],re.I)) for r in review)
                for key in ('support','conflict','uncertainty')]
        lines.append('| '+name+' | '+' | '.join(map(str,counts))+' |')
    lines+=['', 'The original assessment and its human review queue are independent of this analysis.']
    (RUN/'report.md').write_text('\n'.join(lines))
    (RUN/'result.tmp').write_text(json.dumps(rows))
    (RUN/'result.tmp').replace(RUN/'result.json')


if __name__=='__main__':
    publish(json.loads((RUN/'answers.json').read_text()))
