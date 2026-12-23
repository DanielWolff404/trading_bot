"""Offline cross-check of a frozen development version. Run archive-check.ts first."""
import collections, csv, datetime as dt, gzip, hashlib, json, math, statistics
from pathlib import Path
if not __debug__:
    raise RuntimeError("Run without -O")
root = Path('.local/history-center')
audit = root/'audit'
key = json.loads((root/'version.json').read_text())['version']
def load(h):
    assert len(h)==64 and all(c in '0123456789abcdef' for c in h)
    data = gzip.decompress((root/'versions'/(h+'.json.gz')).read_bytes())
    assert hashlib.sha256(data).hexdigest()==h
    return json.loads(data)
m = load(key)
assert m['floor']=='2016-12-19' and m['cap']=='2026-12-18' and not m['ready']
cal = load(m['reference'])
del cal['2025-01-09']
days = sorted(cal)
assert days[0]==m['floor'] and days[-1]==m['cap']
def stamp(v):
    return round(dt.datetime.fromisoformat(v.replace('Z','+00:00')).timestamp()*1000)
pages = collections.defaultdict(list)
for p in m['pages']:
    assert p['contract']==m['contracts'][p['symbol']]
    pages[p['symbol'],p['frame']].append(p)
assert len({p['id'] for p in m['pages']})==len(m['pages'])
counts = collections.Counter()
closes = {}
coverage = {}
for (symbol,frame),group in sorted(pages.items()):
    seen = set()
    terminal = {}
    ordered = sorted(group,key=lambda p:p['through'],reverse=True)
    through = m['cap']
    for p in ordered:
        rows=load(p['digest'])
        assert p['through']==through and len(rows)==p['rows'] and rows
        for r in rows:
            d=r['session']
            assert d in cal and d<=through
            start,end=cal[d]
            if frame=='cal':
                assert [stamp(r['opens']),stamp(r['closes'])]==cal[d] and r['zone'] in ('US/Eastern','America/New_York')
                t=start
            else:
                t=stamp(r['stamp'])
                assert all(math.isfinite(r[k]) and r[k]>0 for k in ('open','high','low','close'))
                assert r['low']<=min(r['open'],r['close'])<=max(r['open'],r['close'])<=r['high']
                assert math.isfinite(r['volume']) and r['volume']>=0
                if frame=='1d':
                    assert r['stamp']==d+'T00:00:00.000Z'
                else:
                    assert start<=t<end
                terminal[d]=max(terminal.get(d,(0,0)),(t,r['close']))
            assert t not in seen
            seen.add(t)
        through=(dt.date.fromisoformat(min(x['session'] for x in rows))-dt.timedelta(days=1)).isoformat()
    span=[d for d in days if d>through]
    if frame in ('1d','cal'):
        assert len(span)==len(seen)
    else:
        ms={'4h':240,'1h':60,'15m':15}[frame]*60000
        expected=set()
        for d in span:
            start,end=cal[d]
            expected.add(start)
            expected.update(range((start//ms+1)*ms,end,ms))
        assert expected==seen
    counts[frame]+=len(seen)
    coverage[symbol+'_'+frame]=[span[0],span[-1],len(seen)]
    if frame!='cal':
        assert sorted(terminal)==span
        closes[symbol,frame]={d:x[1] for d,x in terminal.items()}
assert len(pages)==48
for s in m['contracts']:
    assert coverage[s+'_cal']==[days[0],days[-1],len(days)]
    assert sorted(closes[s,'1d'])==[d for d in days if s!='SHY' or d>='2017-08-03']
common=sorted(set.intersection(*(set(c) for c in closes.values())))
metrics={}
for s in ('SPY','QQQ','AAPL','NVDA','MSFT','TSLA'):
    daily=closes[s,'1d']
    diff={d:closes[s,'15m'][d]-daily[d] for d in days}
    peak=max(diff,key=lambda d:abs(diff[d]))
    metrics[s]=dict(different=sum(abs(x)>1e-5 for x in diff.values()),meanAbs=statistics.mean(map(abs,diff.values())),peak=peak,maximum=abs(diff[peak]),over1pct=[d for d,v in diff.items() if abs(v/daily[d])>.01],intradayConflict=sum(max(a)-min(a)>1e-5 for a in ([closes[s,f][d] for f in ['4h','1h','15m']] for d in days)))
fx={}
for code in ['USD','DKK']:
    fx[code]={}
    for path in [root/(code+'.csv'),root/('seed-'+code+'.csv')]:
        for r in csv.DictReader(path.open()):
            if r['OBS_STATUS']!='A' or not r['OBS_VALUE']:continue
            d=r['TIME_PERIOD']
            assert r['KEY']=='EXR.D.'+code+'.EUR.SP00.A' and d not in fx[code] and d<=m['cap']
            fx[code][d]=float(r['OBS_VALUE'])
dates=sorted(fx['USD'].keys() & fx['DKK'].keys())
raw=load(m['raw'])
assert [r['session'] for r in raw]==dates[1:]
for r in [m['seed']]+raw:
    d=r['session']
    assert abs(fx['USD'][d]-r['usdPerEuro'])<1e-12 and abs(fx['DKK'][d]-r['dkkPerEuro'])<1e-12
    if 'dkkPerUsd' in r: assert abs(r['dkkPerUsd']-fx['DKK'][d]/fx['USD'][d])<1e-12
values=load(m['valuation'])
assert [v['session'] for v in values]==days
for v in values:
    d=v['session']
    prior=max(x for x in dates if x<d)
    age=(dt.date.fromisoformat(d)-dt.date.fromisoformat(prior)).days
    assert prior==v['date'] and v['age']==age<=7 and v['missingSameDay']==(d not in dates)
    assert abs(v['dkkPerUsd']-fx['DKK'][prior]/fx['USD'][prior])<1e-12
out=dict(version=key,pages=len(m['pages']),counts=counts,common=[common[0],common[-1],len(common)],coverage=coverage,metrics=metrics,fxAge=collections.Counter(v['age'] for v in values))
(audit/(key+'.json')).write_text(json.dumps(out,indent=2))
del out['coverage']
print(json.dumps(out,indent=1))
