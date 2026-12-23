"""Reconcile and render the frozen 2af91e1d development comparison, offline."""
from collections import Counter
import csv
from html import escape
import io
import json
import math
from pathlib import Path

root = Path('.local/ghost-v2')
digest = '2af91e1df8a04b7ee602d2399456a9c1357aaa86ffe183fd069365259f40a78e'

def load(name):
    return json.loads((root / (name+'.json')).read_text())

def preserve(name, body):
    path = root / ('comparison.'+name)
    if path.exists():
        assert path.read_text() == body
    else:
        with path.open('x') as out:
            out.write(body)

runs = [load(x) for x in (digest,'stress-1.5','stress-2')]
assert all(r['digest']==digest and len(r['results'])==36 for r in runs)
days = [d['refDate'] for d in load('SPY-schedule')['data']['sessions'] if d['refDate']<='20261218'][-180:]
assert len(days)==180
symbols = ['SPY','QQQ','AAPL','NVDA','MSFT','TSLA']
rows, ledger, curves = [],[],{}
def marks(symbol, f):
    date = f['entryAt'][:10].replace('-','')
    bars = load(symbol+'-'+date)['data']
    assert f['exitAt'][:10]==f['entryAt'][:10]
    ix = {b['time']:i for i,b in enumerate(bars)}
    i,j = ix[f['entryAt']], ix[f['exitAt']]
    assert i<=j and f['entry']==bars[i]['open']
    buy = math.ceil(f['entry']*1.00025*100)/100
    def mark(p):
        return round(10000+7*((math.floor(p*0.99975*100)/100-buy)*f['quantity']-2),2)
    assert abs(mark(f['exit'])-10000-f['net'])<0.001
    return [(b['time'],mark(b['close'])) for b in bars[i:j]]+[(f['exitAt'],mark(f['exit']))]

for k,r in enumerate(runs[0]['results']):
    v = r['variant']
    assert all(a['results'][k]['variant']==v for a in runs)
    for symbol in symbols:
        z,s1,s2 = [a['results'][k]['instruments'][symbol] for a in runs]
        m,c,fs = z['metrics'],z['counts'],z['fills']
        assert m['trades']==len(fs)<=1 and m['status']=='inconclusive'
        assert c['confirmed']==len(fs)+sum(c[a] for a in ['missingTarget','rewardRisk','risk','missed','invalidStop','sizing'])
        c=dict(c); c["expired"]=c.pop("expiry")
        net=m['netDKK']
        assert all(f['net']<0 and f['plannedRisk']<=50 for f in fs)
        ident='V%02d'%(k+1)
        parts=[0.,0.,0.]
        peak=10000
        dd=pct=0
        for f in fs:
            ledger.append(dict(id=ident,symbol=symbol,**f))
            parts[days.index(f['entryAt'][:10].replace('-',''))//60]+=f['net']
            curve=marks(symbol,f)
            key=symbol+' '+f['entryAt']
            assert curves.setdefault(key,curve)==curve
            for _,equity in curve:
                peak=max(peak,equity)
                dd=max(dd,peak-equity)
                pct=max(pct,100*(peak-equity)/peak)
        assert abs(sum(parts)-net)<.001 and dd+.001>=m['maxClosedDrawdownDKK']
        wilson=m['winWilson95']
        rows.append(dict(id=ident,symbol=symbol,**v,start=10000,end=round(10000+net,2),net=net,returnPct=net/100,
            trades=len(fs),winPct=None if not fs else m['winRate']*100,profitFactor=m['profitFactor'],expectancy=m['expectancyDKK'],
            meanR=m['averageR'],markedDD=round(dd,2),markedDDPct=round(pct,4),closedDD=m['maxClosedDrawdownDKK'],
            streak=len(fs),cost=m['costDKK'],weeks=m['activeWeeks'],wilsonLowPct=0 if fs else None,
            wilsonHighPct=round(100*wilson[1],3) if fs else None,adjustedExactUpperPct=round(100*(1-.025/216),5) if fs else None,
            status=m['status'],**c,first60=parts[0],middle60=parts[1],last60=parts[2],
            stress150=s1['metrics']['netDKK'],fills150=len(s1['fills']),stress200=s2['metrics']['netDKK'],fills200=len(s2['fills'])))
rows.sort(key=lambda r:(-r['net'],r['id'],r['symbol']))
assert len(rows)==len(set((r['id'],r['symbol']) for r in rows))==216
assert len(ledger)==15 and len(curves)==2
for i,r in enumerate(rows):
    if not i or r['net']!=rows[i-1]['net']:
        rank=i+1
    r['rank']=rank
def export(name,records,columns):
    out=io.StringIO()
    w=csv.DictWriter(out,fieldnames=columns,lineterminator='\n')
    w.writeheader()
    w.writerows(records)
    preserve(name,out.getvalue())
cols=['rank']+list(rows[0])[:-1]
export('csv',rows,cols)
export('trades.csv',ledger,list(ledger[0]))
preserve('json',json.dumps(dict(digest=digest,dates=days,rows=rows,ledger=ledger,markedCurves=curves),indent=2))
def table(headers,records,cls=''):
    def value(x):
        if x is None:return '—'
        if isinstance(x,float):return f'{x:.5f}'.rstrip('0').rstrip('.')
        return escape(str(x))
    return '<div class="scroll '+cls+'"><table><thead><tr>'+''.join('<th>'+escape(h)+'</th>' for h in headers)+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+value(x)+'</td>' for x in row)+'</tr>' for row in records)+'</tbody></table></div>'
def total(rs,key):
    return sum(r[key] for r in rs)
def plot(curve):
    points=' '.join(f'{54+486*i/(len(curve)-1):.1f},{15+(10020-eq)*1.6:.1f}' for i,(_,eq) in enumerate(curve))
    return f'<svg viewBox="0 0 550 175" role="img" aria-label="Marked equity during open trade in DKK"><path d="M54 47H540 M54 127H540" stroke="#435775"/><polyline points="{points}" fill="none" stroke="#fabc75" stroke-width="2"/><text y="50">10000</text><text y="130">9950</text><text x="54" y="160">{curve[0][0][11:16]} UTC</text><text x="540" y="160" text-anchor="end">{curve[-1][0][11:16]} UTC</text></svg>'
html="""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>GHØST v2 · Development study</title>
<style>*{box-sizing:border-box}body{margin:0;background:#091322;color:#edf3ff;font:14px/1.5 system-ui}main{max-width:1550px;margin:auto;padding:18px}h1{font-size:23px;margin:6px 0}h2{font-size:18px;margin:22px 0 8px}p,text{color:#bac9dc;fill:#bac9dc}b,a,summary{color:#56e2ce}a{margin-right:16px}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:12px}section{border:1px solid #2c4157;border-radius:12px;background:#101d31;padding:14px;min-width:0}svg{width:100%}.scroll{overflow:auto;max-height:430px;border:1px solid #263953;border-radius:8px}table{border-spacing:0;width:100%;font-size:13px;font-variant-numeric:tabular-nums}th,td{padding:7px 10px;text-align:right;white-space:nowrap;border-bottom:1px solid #22354c}tr:hover td{background:#1b334d}th{position:sticky;top:0;background:#21354e;z-index:2}td:first-child{position:sticky;left:0;background:#11243b}th:first-child{left:0;z-index:3}summary{cursor:pointer;padding:12px 0}em{font-style:normal;color:#ffbd79}</style>
<main><b>GHØST STRATEGY V2 &nbsp; / &nbsp; 2af91e1d &nbsp; / &nbsp; DEVELOPMENT ONLY</b>
<h1>Inconclusive · No candidate ready for validation</h1>
<p>April 6 – December 18, 2026 · 180 sessions · Six symbols · 36 variants · Independent 10,000 DKK starts</p>
<article><section><b>201 / 216</b> stayed in cash</section><section><em>15 / 216</em> lost on one trade each</section><section><b>2 distinct entries</b> · No winning trades</section></article>
<p><a href="#rank">Rankings</a><a href="#risk">Risk &amp; rejections</a><a href="#curve">Equity</a><a href="#trades">Trades</a><a href="#stress">Robustness</a></p>
<h2>Instrument comparison</h2>"""
html+=table(['Symbol','No trade','Losses','Best active DKK','Confirmations','No target','R/R','Risk','Missed open','Max marked DD'],[
 [s,36-total(g,'trades'),total(g,'trades'),max((r['net'] for r in g if r['trades']),default=None),*[total(g,k) for k in ('confirmed','missingTarget','rewardRisk','risk','missed')],max(r['markedDD'] for r in g)]
 for s in symbols for g in [[r for r in rows if r['symbol']==s]]])
html+='<h2 id="rank">216 results · Ranked by net DKK with shared ranks</h2><p>Cash ties first. No variant earned a profit on any symbol. Rank is descriptive. All 216 fall below 30 trades and eight active weeks. Scroll across for every metric. Blank estimates (—) have no sample. Amounts in DKK, confirmation and expiry in minutes.</p>'
html+=table(['ID · symbol']+cols,[[r['id']+' '+r['symbol']]+[r[k] for k in cols] for r in rows],'rank')
html+='<h2 id="risk">Risk and signal diagnostics</h2><p>Counts repeat across variants. Bias and sweep are five-minute checks. Structure, expiry, cutoff and bias loss end setups. Only the remaining 96 confirmations reached planning. Each rejection has one primary reason. No risk breaches or daily halts. Stops can gap beyond budget.</p>'
html+=table(['Stage','Checks / events'],[[k,total(rows,"expired" if k=="expiry" else k)] for k in runs[0]['results'][0]['instruments']['SPY']['counts']])
html+='<h2 id="curve">Marked equity · Two distinct paths with open positions</h2><p>201 accounts stayed at 10,000. Active accounts were flat before the chart and stayed at the final balance afterward. Each point marks liquidation after costs at a minute close, with the recorded fill replacing the exit minute. Intraminute drawdown can be larger. A 5% drawdown review flag uses the local risk setting and is separate from the 1% daily threshold.</p><article>'
for key,curve in curves.items():
    rs=[r for r in rows if r['symbol']==key.split()[0] and r['trades']]
    print(key,len(rs),rs[0]['markedDD'],rs[0]['markedDDPct'],rs[0]['end'])
    html+=f'<section><b>{key[:15]}</b> · {len(rs)} copies · Max DD {rs[0]["markedDD"]} DKK'+plot(curve)+'</section>'
html+='</article><h2 id="trades">Complete trade history · UTC, USD prices, DKK risk and P&L</h2>'
html+=table(list(ledger[0]),[list(f.values()) for f in ledger])
html+='<h2 id="stress">Chronological development checks</h2><p>Three consecutive blocks from the original continuous replay. Capital and indicator history carry forward. The earlier exposed holdout is part of development. No future reserve data used.</p>'
html+=table(['60 sessions','Fills','Distinct entries','Net per active account'],[[days[i]+' – '+days[i+59],sum(r[k]!=0 for r in rows),len(set((f['symbol'],f['entryAt']) for f in ledger if f['entryAt'][:10].replace('-','') in days[i:i+60])),', '.join(map(str,sorted(set(r[k] for r in rows if r[k])))) or '—'] for i,k in zip([0,60,120],['first60','middle60','last60'])])
html+='<h2>Cost and parameter sensitivity</h2><p>All 216 cells were re-simulated per stress with commissions, half-spread and slippage raised together. Recalculate sizing, targets and risk gates. Higher costs prevented entries. Cash outcomes do not show resilience. Baseline per side is USD 1, 0.5 bp spread, 1 bp slippage and 1 bp conversion allowance with adverse cent rounding. Fixed 7 DKK/USD throughout.</p>'
for a in runs:
    counts=Counter()
    for r in a['results']:
        for z in r['instruments'].values():counts.update(z['counts'])
    print(a.get('multiplier',1),counts)
html+=table(['Cost scale','Fills','Risk rejected','Loss per active account'],[[scale,sum(z['metrics']['trades'] for z in cells),sum(z['counts']['risk'] for z in cells),', '.join(map(str,sorted(set(z['metrics']['netDKK'] for z in cells if z['fills'])))) or '—'] for scale,a in zip(['1×','1.5×','2×'],runs) for cells in [[z for r in a['results'] for z in r['instruments'].values()]]])
html+=table(['Parameter','Value','Cells','Fills','Losing cells','Profitable cells'],[[k,x,len(g),total(g,'trades'),sum(r['net']<0 for r in g),sum(r['net']>0 for r in g)] for k in ('minutes','expiry','ratio','target') for x in sorted(set(r[k] for r in rows)) for g in [[r for r in rows if r[k]==x]]])
html+='<h2>Interpretation and controls</h2><p>Long only. Rising 15-minute swings, five-minute sweep, then a completed confirmation above the high before 10:30 ET. Next-minute opening attempt, protective stop two cents below sweep, nearest untouched high or fixed net R. Planned risk capped at 0.5% and remaining daily room above 99% of opening equity. No overnight positions.</p><p>One loss gives a 0–79.35% descriptive 95% Wilson win interval. The two-sided exact interval with Bonferroni correction across 216 cells is 0–99.98843%. No inference from zero fills. Symbols may be correlated and repeated entries share outcomes. No pooled significance, profitability claims, tuning or final selection. The 60 future sessions remain reserved.</p></main></html>'
preserve('html',html)
