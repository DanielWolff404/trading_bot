"""Offline summaries. No data fetching or model calls."""
import csv
import json
import random
from collections import Counter
from pathlib import Path
from statistics import mean

root = Path(".local/v3-experiments")
names = "baseline wait1 wait2 BOS IFVG previous15 R1 R1.5 R2 flat macro sweepBOS".split()
arms = {k: json.loads((root/(k+".json")).read_text()) for k in names}
dates = [d["date"] for d in arms["baseline"]["days"]]
assert len(dates)==180 and dates==sorted(set(dates))
assert len({a["archive"] for a in arms.values()})==1

def save(file, rows):
    with (root/file).open("w", newline="") as out:
        w=csv.DictWriter(out,fieldnames=rows[0])
        w.writeheader()
        for row in rows:
            w.writerow({k:round(v,7) if isinstance(v,float) else v for k,v in row.items()})

def ratio(x,y):
    return x/y if y else None

def metric(name, first, last):
    data=arms[name]
    days=data["days"][first:last]
    trades=[t for t in data["trades"] if dates[first]<=t["exit"][:10].replace("-","")<=dates[last-1]]
    peak=days[0]["start"]
    dd=0
    counts=Counter()
    for d in days:
        dd=max(dd,d["dd"],1-d["low"]/peak)
        peak=max(peak,d["peak"])
        counts.update(d["counts"])
        assert sum(d["counts"].values())+d["entered"]==d["opportunities"]
    wins=[t["net"] for t in trades if t["net"]>1e-7]
    loss=[-t["net"] for t in trades if t["net"]< -1e-7]
    known=[t["failed"] for t in trades if t["failed"] is not None]
    net=days[-1]["end"]-days[0]["start"]
    if first==0 and last==180:
        assert abs(sum(t["net"] for t in trades)-net)<1e-6
        assert len(trades)==sum(d["entered"] for d in days)
    return dict(arm=name,start=dates[first],end=dates[last-1],trades=len(trades),net=net,
        delta=net-(arms["baseline"]["days"][last-1]["end"]-arms["baseline"]["days"][first]["start"]),
        profitFactor=ratio(sum(wins),sum(loss)),winRate=ratio(len(wins),len(trades)),maxDD=dd,
        avgPlannedR=mean(t["planned"] for t in trades) if trades else None,
        avgRealizedR=mean(t["realized"] for t in trades) if trades else None,
        costs=sum(t["cost"] for t in trades),failed=sum(known),eligible=len(known),
        falseRate=ratio(sum(known),len(known)),overPlan=sum(t["excess"] for t in trades),
        nonGap=sum(t["excess"] and not t["gap"] for t in trades),
        locks=sum(d["locked"] for d in days),below=sum(d["end"]<.99*d["start"]-1e-7 for d in days),
        carried=sum(d["overnight"] for d in days),rejected=sum(counts.values())), counts

summary=[]
rejections=[]
splits=[]
blocks={}
for name,a in arms.items():
    m,c=metric(name,0,180)
    summary.append(m)
    print(name, *(round(x,4) if type(x)==float else x for x in list(m.values())[3:]))
    print(dict(c))
    for k,n in c.most_common():
        rejections.append(dict(arm=name,reason=k,count=n))
    for j in (0,60,120):
        splits.append(metric(name,j,j+60)[0])
    ds=a["days"]
    blocks[name]=[round(100*(ds[j+4]["end"]-ds[j]["start"])) for j in range(0,180,5)]
    assert sum(blocks[name])==round(100*m["net"])
save("metrics.csv",summary)
save("rejections.csv",rejections)
save("splits.csv",splits)
save("trades.csv",[dict(arm=k,**t) for k,a in arms.items() for t in a["trades"]])
save("sessions.csv",[dict(arm=k,**{x:v for x,v in d.items() if x!="counts"}) for k,a in arms.items() for d in a["days"]])
blocks["cash"]=[0]*36
rng=random.Random(381006)
draws=[rng.getrandbits(36) for _ in range(99999)]
tests=[]
for against in ("baseline","cash"):
    for name in names:
        if name==against:continue
        diff=[x-y for x,y in zip(blocks[name],blocks[against])]
        # Six chunks of six bits reuse the same 36 independent block signs in all tests.
        table=[[sum((1 if mask>>j&1 else -1)*diff[i+j] for j in range(6)) for mask in range(64)] for i in range(0,36,6)]
        observed=abs(sum(diff))
        n=sum(abs(sum(t[(bits>>(6*i))&63] for i,t in enumerate(table)))>=observed for bits in draws)
        tests.append(dict(arm=name,vs=against,delta=sum(diff)/100,p=(1+n)/100000))
assert len(tests)==23
bound=0
for i,r in enumerate(sorted(tests,key=lambda x:x["p"])):
    bound=max(bound,min(1,(len(tests)-i)*r["p"]))
    r["holm"]=bound
save("comparisons.csv",tests)

# Standalone report. All charts and tables are local.
labels = ["Control","Wait one close","Wait two closes","BOS continuation","IFVG continuation","Previous 15m","Minimum 1R","Minimum 1.5R","Minimum 2R","Session close","09:50–10:10","Sweep + BOS"]
titles=dict(zip(names,labels))
def cell(k,v):
    if v is None:return "—"
    if k=="arm":return titles[v]
    if k=="vs":return titles.get(v,"Cash")
    if k in ["winRate","maxDD","falseRate"]:return f"{100*v:.2f}%"
    if k in ["delta","net","costs"]:return f"{v:,.2f}"
    if k in ["p","holm"]:return f"{v:.5f}"
    if isinstance(v,float):return f"{v:.3f}"
    return str(v)
def table(rows,fields,headers):
    assert len(fields.split())==len(headers.split("|"))
    return ('<div class="scroll"><table><thead><tr>'+''.join(f'<th>{k}</th>' for k in headers.split('|'))+'</tr></thead><tbody>'+
        ''.join('<tr>'+''.join(f'<td>{cell(k,row[k])}</td>' for k in fields.split())+'</tr>' for row in rows)+'</tbody></table></div>')
def results(rows):
    return table(rows,"arm trades net delta profitFactor winRate maxDD avgPlannedR avgRealizedR costs","Experiment|Trades|Net DKK|Δ control|PF|Win|Max DD|Plan R|Real R|Costs")
def risk(rows):
    return table(rows,"arm failed eligible falseRate overPlan nonGap locks below carried rejected","Experiment|Failed|Known|Rate|Over plan|Non-gap|Locks|Days >1% loss|Carries|Rejected")
def chart():
    out='<svg viewBox="0 0 980 310" role="img" aria-label="Daily closing equity in Danish kroner">'
    for v in (4000,6000,8000,10000):
        y=24+(10000-v)/25
        out+=f'<path d="M75 {y}h880" stroke="#bccad4"/><text x="5" y="{y+4}">{v:,}</text>'
    for i,tag in [(0,"Apr 6"),(60,"Jun 30"),(120,"Sep 24"),(180,"Dec 18")]:
        x=75+i*880/180
        out+=f'<path d="M{x} 24v240" stroke="#ccd6da" stroke-dasharray="4 4"/><text x="{x}" y="290" text-anchor="middle">{tag}</text>'
    for k,color in [("R1","#475569"),("baseline","#ac362a"),("IFVG","#00796b"),("macro","#5759b1")]:
        pts=" ".join(f"{75+i*880/180:.2f},{24+(10000-v)/25:.2f}" for i,v in enumerate([10000]+[d["end"] for d in arms[k]["days"]]))
        out+=f'<polyline stroke="{color}" stroke-width="2.8" fill="none" points="{pts}"><title>{titles[k]}</title></polyline>'
    return out+"</svg>"
html="""<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>GHØST • Controlled development experiments</title><style>
body{margin:auto;max-width:1220px;padding:3vw;background:#f4f7f9;color:#142d40;font:16px/1.5 system-ui}
p{max-width:90ch}h1,h2{letter-spacing:-.03em}h2{margin-top:2em}small{letter-spacing:.1em}
svg{max-width:100%;font-size:13px;background:white}b{margin-right:1em}.scroll{overflow:auto}table{width:100%;border-collapse:collapse;font:14px/1.5 system-ui;font-variant-numeric:tabular-nums;background:white}th,td{padding:8px;white-space:nowrap;text-align:right;border-bottom:1px solid #dfe7ed}th{background:#19384a;color:white}td:first-child,th:first-child{text-align:left}tr:hover{background:#e5f4f2}summary{cursor:pointer;padding:12px;background:#dfe9ee;margin:8px 0;font-weight:600}a{color:#006961}</style>
<small>GHØST / OFFLINE RESEARCH / 6 APR – 18 DEC 2026</small>
<h1>Every variant that traded lost money in all three periods</h1>
<p>180 development sessions · 6 instruments · 11,511 raw opportunities · 12 independent portfolio paths sharing the same market observations. Each starts at 10,000 DKK across the full universe. The first 60 sessions, middle 60 and last 60 are chronological diagnostics. None was unseen.</p>
<h2>Selected daily equity paths · DKK</h2>
<b style="color:#475569">Cash / minimum R arms</b><b style="color:#ac362a">Control</b><b style="color:#00796b">IFVG</b><b style="color:#5759b1">Lesson window</b>
"""+chart()+"""
<h2>Full-period metrics</h2>
<p>PF divides net winners by absolute net losses. Plan R averages net target reward divided by planned stop loss. Real R averages net trade results divided by the same planned loss. Both include costs. Drawdown uses post-decision minute opens and session closes with liquidation costs. Dashes indicate no eligible observations.</p>"""+results(summary)+"""
<p>The account retained the repaired control's original economics across all arms. These are modeled costs at 7 DKK/USD, $1 per side, 0.5 bp half-spread, 1 bp slippage, 1 bp FX per side and adverse cent rounding. The previous FX audit identified this as a sensitivity. No pricing changes were mixed into these experiments.</p>
<h2>Breakout failures and risk</h2>"""+risk(summary)+"""
<p>Failure means a close at or below the original prior 20-bar high during the next five minutes. Known excludes truncated horizons. Waiting removes possible failures during the wait. In a separate descriptive check measuring a fresh five minutes after actual entry, failures were 149/364 for the control, 100/338 after one close and 85/332 after two. The delayed arms nevertheless lost more per unit of planned risk and had more gap overruns.</p>
<p>All excess losses occurred on gaps through stops. Daily loss locks can prevent new entries but cannot guarantee a maximum realized loss. Carries count open positions at session ends. No cash, position count, daily lock or aggregate stop budget assertion failed. Rejections count one first reason per original opportunity.</p>
<h2>Chronological splits</h2><p>No resets. Trades and costs follow exit dates. Equity changes include open positions across boundaries. Drawdown starts at each block's opening equity.</p>"""
for i,label in enumerate(["Apr 6 – Jun 30","Jul 1 – Sep 24","Sep 25 – Dec 18"]):
    rows=splits[i::3]
    html+=f'<details><summary>Block {i+1} · {label}</summary>'+results(rows)+risk(rows)+'</details>'
html+='<h2>Why opportunities were rejected</h2><p>Filter tests precede portfolio checks. The first reason suppresses later reasons. The three net-R arms were identical. Even with full capital, all 2,987 otherwise eligible signals fell short of 1R after costs. A gross 2R target cannot return 2R net with positive friction.</p>'
for k in names:
    html+=f'<details><summary>{titles[k]}</summary>'+table([r for r in rejections if r["arm"]==k],"reason count","First reason|Count")+'</details>'
html+='<h2>Multiple comparisons</h2><p>Two-sided paired sign randomization on 36 consecutive five-session blocks of portfolio changes, 99,999 common draws, seed 381006. Holm adjustment covers all 23 tests. Outcomes share observations, and portfolio state creates dependence across blocks. These exploratory p values rely on approximate block independence and symmetry. Reduced losses relative to a losing baseline cannot establish a profitable edge.</p>'+table(tests,"arm vs delta p holm","Experiment|Reference|Δ DKK|Raw p|Holm p")
html+="""
<h2>Teaching evidence and experimental limits</h2>
<p>Time Theory 5:17 describes the 09:50–10:10 New York example and 9:28 qualifies it. Strategy Explained 32:37–34:26 and 35:52–36:52 illustrates a reaction after a touch and alternative change signals. Advanced Liquidity 53:29 discusses sweeps and opposing draws. How To Find Daily Bias 2:21 combines direction with draws. These sources do not establish the performance of the quantitative rules.</p>
<p>The strict time gate, two-sided pivots, 20-bar lookbacks, 15-minute prior-session trend, long-only mirroring, close confirmation, frozen levels, minimum R, session closure and order of conditions are research assumptions. Both continuation arms require the baseline signal and independently test a preceding change, midpoint or gap retracement and confirming response. No universal indicator checklist is implied.</p>
<p><a href="../../docs/v3-controlled-protocol.md">Protocol</a> · <a href="../../docs/strategy-v3-research.md">Evidence map</a> · <a href="trades.csv">Every fill</a> · <a href="sessions.csv">Daily portfolio paths</a> · <a href="comparisons.csv">Tests</a></p>
"""
(root/"report.html").write_text(html,encoding="utf-8")
