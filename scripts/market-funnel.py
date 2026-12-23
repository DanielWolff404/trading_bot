"""One observation per symbol and eligible close. No positions, signals or replays."""
import json
from pathlib import Path
from collections import Counter
p=Path('.local/ghost-v2')
def read(key):return json.loads((p/(key+'.json')).read_text())['data']
def swings(rows,side):
    return [(i,x[side]) for i,x in enumerate(rows) if 2<=i<len(rows)-2 and all(x[side]>rows[j][side] for j in (i-2,i-1,i+1,i+2))]
def available(rows,side):
    return next((price for i,price in reversed(swings(rows,side)) if max(x[side] for x in rows[i+1:])<price),None)
def bar(a):
    return max(b['high'] for b in a),-min(b['low'] for b in a),a[-1]['close']
result={}
for symbol in ['SPY','QQQ','AAPL','NVDA','MSFT','TSLA']:
    five=[];higher=[];r=Counter()
    for d in [x['refDate'] for x in read(symbol+'-schedule')['sessions'] if x['refDate']<='20261218'][-180:]:
        assert '20260406'<=d<='20261218'
        a=read(symbol+'-'+d)
        for t in range(5,len(a)+1,5):
            if t%15==0:higher.append(bar(a[t-15:t]))
            b=bar(a[t-5:t]);history=five[-78:];five.append(b)
            if t>=60:continue
            r['timestamps']+=1
            h,l=swings(higher[-52:],0),swings(higher[-52:],1)
            rising=len(h)>1 and len(l)>1 and h[-1][1]>h[-2][1] and l[-1][1]<l[-2][1]
            lo,hi=available(history,1),available(history,0)
            reclaim=lo is not None and b[1]>lo and b[2]>-lo
            if reclaim:r['reclaimsBeforeBias']+=1
            if not rising:r['biasFail']+=1;continue
            if lo is None:r['noLow']+=1;continue
            if not hi:r['noHigh']+=1;continue
            if b[1]<=lo:r['noBreach']+=1;continue
            if not reclaim:r['noReclaim']+=1;continue
            if b[0]>=hi:r['triggerTouched']+=1;continue
            r['jointPass']+=1
            if t%15:r['unaligned15']+=1
            if t>=45:r['tooLateForFull15']+=1
    assert r['timestamps']==sum(r[k] for k in ('biasFail','noLow','noHigh','noBreach','noReclaim','triggerTouched','jointPass'))==1980
    result[symbol]=r
result['total']=sum(result.values(),Counter())
print(result)
Path('.local/market-audit/funnel.json').write_text(json.dumps(result,indent=2))
