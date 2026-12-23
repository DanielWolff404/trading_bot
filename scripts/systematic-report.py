"""Frozen paired comparisons and read-only reports for experiment A."""
from pathlib import Path
import hashlib
import csv
import json
import numpy as np

ROOT=Path('.local/systematic')
ledger=json.loads((ROOT/'ledger.json').read_text())
assert ledger['frozen']==hashlib.sha256(Path('docs/systematic-freeze.md').read_bytes()).hexdigest()
runs=ledger['runs']
names=[r['stats']['name'] for r in runs]
assert len(set(names))==21 and names[:7]==['Cash','SPY','QQQ','AAPL','NVDA','MSFT','TSLA']
dates=[x['date'] for x in runs[0]['daily']]
assert len(set(dates))==120 and dates==sorted(dates)
for r in runs:
    assert dates==[x['date'] for x in r['daily']]
    assert np.isclose(np.prod([1+d['ret'] for d in r['daily']])-1,r['stats']['ret'])
    assert np.isclose(np.prod(1+np.array(r['folds']))-1,r['stats']['ret'])
    assert np.isclose(sum(t['gross']-t['cost'] for t in r['trades']),r['stats']['net'])
    assert all(t['n']>0 and int(t['n'])==t['n'] for t in r['trades'])
    assert all(a['to']<b['from'] for a,b in zip(r['trades'],r['trades'][1:]))


def save(name,rows):
    with (ROOT/(name+'.csv')).open('w') as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def f(n,fmt='.2f'):
    return '—' if n is None else format(n,fmt)


def interval(v):
    lo,hi=np.percentile(v[draws].mean(axis=1),[2.5,97.5])
    return dict(mean_bp=v.mean(),lower_bp=lo,upper_bp=hi)


blocks=np.array([[d['ret'] for d in r['daily']] for r in runs]).reshape(21,24,5).mean(axis=2)*10000
signs=np.random.default_rng(381006).choice([-1,1],(99999,24))
draws=np.random.default_rng(381006).integers(0,24,(10000,24))
tests=[]
for i in range(7,21):
    for j in range(7):
        delta=blocks[i]-blocks[j]
        scaled=np.rint(delta*1e9).astype(np.int64)
        p=(1+np.count_nonzero(np.abs(signs@scaled)>=abs(scaled.sum())))/100000
        tests.append(dict(name=names[i],benchmark=names[j],**interval(delta),p=p))
assert len(tests)==98
adj=0
for i,t in enumerate(sorted(tests,key=lambda x:x['p'])):
    adj=max(adj,min(1,t['p']*(len(tests)-i)))
    t['holm']=adj
save('comparisons',tests)
metrics=[]
for i,r in enumerate(runs):
    s=r['stats']
    conditions={k:round(sum(d['pnl'] for d in r['daily'] if d['condition']==k),2)
                for k in ('down','sideways','up')}
    primary=[t for t in tests if t['name']==names[i] and t['benchmark'] in names[:3]]
    passed=i>=7 and s['count']>=20 and s['positive']>=4 and all(
        t['mean_bp']>0 and t['holm']<.05 and s['net']>runs[names.index(t['benchmark'])]['stats']['net']
        for t in primary)
    metrics.append(dict(**s,**interval(blocks[i]),**conditions,
                        decision='benchmark' if i<7 else 'review' if passed else 'reject'))
save('metrics',metrics)
for k in ('trades','daily'):
    save(k,[dict(name=r['stats']['name'],**d) for r in runs for d in r[k]])
save('folds',[dict(name=r['stats']['name'],**{dates[j*20]:v for j,v in enumerate(r['folds'])}) for r in runs])
audit=[json.loads(path.read_text()) for path in sorted((ROOT/'audit').glob('*.json'))]
assert len(audit)==28
save('availability',audit)
print('reject',sum(s['decision']=='reject' for s in metrics),'significant',sum(t['holm']<.05 for t in tests))
print('gross positive',[s['name'] for s in metrics[7:] if s['net']+s['cost']>0])
print([(x['name'],x['benchmark'],x['holm']) for x in tests if x['holm']<.05])
out=['# GHØST systematic discovery · 21 December 2026','',
     '[Frozen rules](systematic-freeze.md) · SHA-256 `'+ledger['frozen']+'`','',
     'All 14 active variants lost money and failed the frozen screen. No candidate advances. No new parameter search. The 120 evaluation sessions ran from 1 July through 18 December 2026 after 60 history sessions. Each variant used a separate shared 10,000 DKK cash wallet across six instruments.','',
     '## Net performance','',
     '1D is same-session open to last close. 5D spans five regular sessions, including four overnight gaps. Both variants use the previous completed session for signals. While occupied the five-day variant ignores subsequent signals, so the pairs differ in signal selection and costs as well as overnight exposure. Passive instruments each use a standalone wallet. Drawdown includes opening and minute-close marks net of estimated liquidation. Sharpe is annualized with zero cash yield. A dash indicates an undefined ratio or holding period.','',
     '| Portfolio | Net DKK | Return | PF | Max DD | Sharpe | Trades | Per 20 days | Cost DKK | Mean days held | Gross gap DKK |','|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|']
for s in metrics:
    out.append(f"| {s['name']} | {s['net']:.2f} | {s['ret']:.2%} | {f(s['pf'])} | {s['drawdown']:.2%} | {f(s['sharpe'])} | {s['count']} | {s['frequency']:.2f} | {s['cost']:.2f} | {f(s['holding'],'.1f')} | {s['gap']:.2f} |")
out+=['','## Market conditions and uncertainty','',
      'Condition columns are marked daily P&L in DKK grouped by the preceding 20-session SPY return. Down is below −2% (26 days), up above +2% (24 days), sideways otherwise (70 days). Gap P&L is already included. The intervals are marginal paired block-bootstrap intervals for arithmetic mean daily returns in basis points. They do not correct for multiple comparisons. The Holm column tests paired returns against cash, SPY and QQQ in that order, corrected over the full 98 tests.','',
      '| Portfolio | Down | Sideways | Up | Positive folds / 6 | Mean daily bp | 95% interval bp | Holm p vs cash / SPY / QQQ |','|---|---:|---:|---:|---:|---:|---|---|']
for s in metrics:
    h=' / '.join(f"{t['holm']:.4f}" for t in tests if t['name']==s['name'] and t['benchmark'] in names[:3])
    out.append(f"| {s['name']} | {s['down']:.2f} | {s['sideways']:.2f} | {s['up']:.2f} | {s['positive']} | {s['mean_bp']:.2f} | [{s['lower_bp']:.2f}, {s['upper_bp']:.2f}] | {h or '—'} |")
out+=['','## IBKR coverage','',
      'Read-only paper worker probes ended 18 December 2026 for all six symbols and 20 December 2019 for SPY only. Counts below describe actual responses. Older probes were kept separate from evaluation. The archive had 179 regular-length sessions and one shortened session. The last column counts complete open-anchored buckets plus short terminal buckets per instrument. Native broker bar boundaries may differ.','',
      '| Interval | Request | Native bars per instrument | Sessions | Older SPY bars | Final-close discrepancies | Derived buckets |','|---|---|---:|---:|---:|---:|---|']
for tf,duration,c in zip(['15m','1h','4h','1d'],['1 week','1 month','3 months','1 year'],ledger['coverage']):
    recent=[r for r in audit if r['timeframe']==tf and r['end'].startswith('2026')]
    old=next(r for r in audit if r['timeframe']==tf and r['end'].startswith('2019'))
    counts='–'.join(map(str,sorted(set(r['count'] for r in recent))))
    sessions='–'.join(map(str,sorted(set(r['sessions'] for r in recent))))
    out.append(f"| {tf} | {duration} | {counts} | {sessions} | {old['count']} | {sum(r['mismatches'] for r in recent)}/{sum(r['overlap'] for r in recent)} | {c['complete']} + {c['partial']} |")
out+=['','The one-day aggregation includes the shortened session as a valid daily candle. Native daily prices disagree with final-minute closes for most dates. Cause unresolved. Native series were never mixed into the test. The availability audit verifies sample windows, not continuous history, entitlement for every date or an earliest supported date. No reserved future sessions were requested.','',
      '## Decision','',
      'Every active return fell below cash, SPY and QQQ. Neither the 98 corrected tests nor the six folds support advancement. The only two significant differences were adverse. Intraday momentum underperformed SPY (adjusted p = 0.00294) and QQQ (0.01164). A lack of significance elsewhere does not establish equivalence.','',
      'Intraday relative strength was the only positive gross variant. Its 699.44 DKK gain before costs became a 1,384.53 DKK loss after 2,083.97 DKK of friction. Five-day holding reduced transaction costs for every family but improved net results in only three. Five-day trend lost 2,083.41 DKK on overnight gaps alone. All 14 variants lost money during sideways sessions. Intraday swing had the smallest overall loss, with just three positive folds.','',
      '## Interpretation limits','',
      'These selected survivors include correlated large-cap stocks and ETFs holding overlapping exposures. Day-block pairing preserves common moves but cannot correct selection bias, dependence beyond five sessions or previous research exposure. A longer, independently sourced development history across multiple cycles is needed. A practical research target is at least 5–10 years with point-in-time membership, delisted constituents, distributions, historical FX, aligned sessions and verified opening and closing conventions. The duration is a planning estimate, not a statistical guarantee.','',
      'The model uses [IBKR US fixed pricing](https://www.interactivebrokers.com/en/pricing/commissions-stocks.php) and a [currency fee estimate](https://www.interactivebrokers.com/en/pricing/commissions-spot-currencies.php). Execution assumptions and the fixed exchange rate are estimates. [IBKR TRADES history](https://www.interactivebrokers.com/docs/tws-api/doc/md/historical-bars) omits dividends. Comparisons are price-only, with potential understatement of passive returns. There are no live execution claims.','',
      ' · '.join(f'[{x.title()}](../.local/systematic/{x}.csv)' for x in ['availability','metrics','comparisons','folds','daily','trades'])]
Path('docs/systematic-results.md').write_text('\n'.join(out)+'\n')
