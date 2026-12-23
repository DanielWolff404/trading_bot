"""Measure rule-definition differences without simulating entries."""
from pathlib import Path
import json
from collections import Counter
p=Path('.local/market-audit')
cases=json.loads((p/'cases.json').read_text())
results=json.loads((p/'comparison.json').read_text())
def pivots(a,k):
    return [r[k] for i,r in enumerate(a) if 2<=i<len(a)-2 and all((r[k]-a[j][k])*(1 if k==1 else -1)>0 for j in (i-2,i-1,i+1,i+2))]
def audit(c,r):
    assert c['id']==r['id'] and c['expected']==r['observed']
    m=c['market'];a=m['one'];f=m['five'];closing=a[-1][3]
    h,l=pivots(a[:-1],1),pivots(a[:-1],2)
    both=bool(h and l)
    swing=bool((h and closing>h[-1]) or (l and closing<l[-1]))
    fresh=bool((h and a[-2][3]<=h[-1]<closing) or (l and a[-2][3]>=l[-1]>closing))
    mid=(h[-1]+l[-1])/2 if both else None
    x=c['expected'];q=m['peerHL']
    cross=sum(f[i][2]>f[i-2][1] or f[i][1]<f[i-2][2] for i in [70,71])
    stale=0
    for z in x['ifvg']:
        for row in a[z['index']+1:-1]:
            if (z['side']=='down' and row[2]<=z['lo']) or (z['side']=='up' and row[1]>=z['hi']):
                stale+=1;break
    return dict(id=c['id'],stratum=c['group'],swingPair=both,
      rangeVsLatestPivotBreak=both and swing!=(x['rangeBreak']!='none'),
      freshPivotVsRange=both and fresh!=(x['rangeBreak']!='none'),
      differentMidpoint=both and abs(mid-x['mid'])>1e-5,
      sweepDisagreement=r['legacyFiveSweep']!=r['sweep'],
      smtTie=(x['bullSMT'] and (a[-1][2]==x['low'] or q[-1][1]==min(b[1] for b in q[:-1]))) or
             (x['bearSMT'] and (a[-1][1]==x['high'] or q[-1][0]==max(b[0] for b in q[:-1]))),
      crossingSessionGaps=cross,priorFullWickBeforeInversion=stale)
rows=[audit(c,r) for c,r in zip(cases,results)]
assert len(rows)==len(set(c['date'] for c in cases))==100
for k in list(rows[0])[2:]:
    print(k,sum(r[k] for r in rows),[r['id'] for r in rows if r[k]][:3])
(p/'differences.json').write_text(json.dumps(rows,indent=2))
