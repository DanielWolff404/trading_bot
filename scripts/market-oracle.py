"""Recompute the frozen observation key independently of GHØST TypeScript."""
import json, hashlib
from pathlib import Path
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from decimal import Decimal as D
from collections import Counter
import csv
root=Path('.local/ghost-v2')
out=Path('.local/market-audit')
def read(k):return json.loads((root/(k+'.json')).read_text())
def save(k,data):
    p=out/(k+'.json')
    text=json.dumps(data,separators=(',',':'),default=float)
    if p.exists():assert p.read_text()==text
    else:p.write_text(text)
def key(a,p):
    high=max(x[1] for x in a[:-1]);low=min(x[2] for x in a[:-1])
    _,h,l,c=a[-1]
    result=dict(high=high,low=low,mid=(D(str(high))+D(str(low)))/2,
      rangeBreak='up' if c>high else 'down' if c<low else 'none',
      sweptHigh=h>high>=c,sweptLow=l<low<=c,
      bullSMT=(l<low)!=(p[-1][1]<min(x[1] for x in p[:-1])),
      bearSMT=(h>high)!=(p[-1][0]>max(x[0] for x in p[:-1])),fvg=[],ifvg=[])
    for i in range(2,len(a)):
        up=a[i-2][1]<a[i][2]
        down=a[i-2][2]>a[i][1]
        if not (up or down):continue
        lo,hi=(a[i-2][1],a[i][2]) if up else (a[i][1],a[i-2][2])
        if i==20:result['fvg'].append(dict(index=i,side='up' if up else 'down',lo=lo,hi=hi))
        else:
            breaks=[j for j in range(i+1,21) if (a[j][3]<lo if up else a[j][3]>hi)]
            if breaks and breaks[0]==20:result['ifvg'].append(dict(index=i,side='down' if up else 'up',lo=lo,hi=hi))
    return result
def block(xs,n):
    return [[g[0][0],max(r[1] for r in g),min(r[2] for r in g),g[-1][3]] for i in range(0,len(xs)-n+1,n) for g in [xs[i:i+n]]]
def bars(s,d):
    assert '20260406'<=d<='20261218'
    return read(s+'-'+d)['data']
def prefix(s,d,cutoff):
    a=[b for b in bars(s,d) if datetime.fromisoformat(b['time'].replace('Z','+00:00'))+timedelta(minutes=1)<=cutoff]
    return [[x[k] for k in ('open','high','low','close')] for x in a]
def main():
    days=[s['refDate'] for s in read('SPY-schedule')['data']['sessions'] if s['refDate']<='20261218'][-180:]
    assert days[0]=='20260406'
    options=[]
    for i,d in enumerate(days[3:],3):
        cutoff=datetime.strptime(d+'1015','%Y%m%d%H%M').replace(tzinfo=ZoneInfo('America/New_York'))
        for s in ['SPY','QQQ','AAPL','NVDA','MSFT','TSLA']:
            a=prefix(s,d,cutoff)
            assert len(a)==45
            x=[r[-1] for r in a[-21:]]
            travel=sum(abs(r-l) for l,r in zip(x,x[1:]))
            if not travel:continue
            eff=(x[-1]-x[0])/travel
            group='bullish' if eff>=.35 else 'bearish' if eff<=-.35 else 'ranging' if abs(eff)<=.10 else 'ambiguous'
            options.append((hashlib.sha256((s+d+'auditA').encode()).hexdigest(),i,s,cutoff,group,eff))
    counts=Counter();seen=set();cases=[]
    for _,i,s,t,g,eff in sorted(options):
        if counts[g]>=25 or i in seen:continue
        d=days[i];p='QQQ' if s=='SPY' else 'SPY'
        a=prefix(s,d,t)[-21:];peer=[r[1:3] for r in prefix(p,d,t)[-21:]]
        windows=[prefix(s,k,t) for k in days[i-3:i+1]]
        five=sum((block(x,5) for x in windows),[])[-79:]
        higher=sum((block(x,15) for x in windows),[])[-52:]
        cases.append(dict(id='M%03d'%(len(cases)+1),date=d,symbol=s,peer=p,cutoff=t.isoformat(),group=g,efficiency=eff,
           market=dict(one=a,peerHL=peer,five=five,fifteen=higher),expected=key(a,peer)))
        seen.add(i);counts[g]+=1
    print(counts,len(seen))
    assert len(cases)==100
    save('cases',cases)
if __name__=='__main__':main()
