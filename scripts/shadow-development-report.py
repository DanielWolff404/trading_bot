"""Summarize the offline shadow replay. No external connections or strategy calls."""
from pathlib import Path
from statistics import median, mean
from collections import Counter
import csv, json

root = Path(".local/shadow-development")
audit = json.loads((root / "audit.json").read_text())
days, trades = audit["daily"], audit["trades"]
dates = {d["date"] for d in days}
assert len(dates) == 180 and min(dates) == "20260406" and max(dates) == "20261218"
with (root / "marks.csv").open() as f:
    marks = list(csv.DictReader(f))
assert len(marks) == sum(d["minutes"] for d in days)
assert not audit["issues"] and not audit["positions"]
assert abs(sum(t["net"] for t in trades) + 10000 - audit["equity"]) < 1e-6

def save(name, rows):
    with (root / (name + ".csv")).open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=rows[0])
        writer.writeheader()
        for row in rows:
            writer.writerow({k: round(v, 6) if isinstance(v, float) else v for k,v in row.items()})

def stats(rows):
    wins = [x["net"] for x in rows if x["net"] > 1e-7]
    losses = [x["net"] for x in rows if x["net"] < -1e-7]
    return dict(trades=len(rows), wins=len(wins), losses=len(losses),
                winPct=100*len(wins)/len(rows) if rows else None,
                factor=-sum(wins)/sum(losses) if losses else None,
                avgWin=mean(wins) if wins else None, avgLoss=mean(losses) if losses else None,
                gross=sum(x["gross"] for x in rows), costs=sum(x["cost"] for x in rows),
                net=sum(x["net"] for x in rows))

def total(rows):
    start, end = rows[0]["start"], rows[-1]["end"]
    return dict(start=start, end=end, pnl=end-start, returnPct=100*(end/start-1))

overnight = []
streak, longest = [], []
for t in trades:
    streak = streak+[t] if t["net"] < -1e-7 else []
    if len(streak)>len(longest):
        longest=streak
    if t["entry"][:10] != t["exit"][:10]:
        path=[]
        for stamp in ("entry","exit"):
            date = t[stamp][:10].replace("-","")
            assert date in dates
            bars=json.loads(Path(f".local/ghost-v2/{t['symbol']}-{date}.json").read_text())["data"]
            path.extend(b for b in bars if t["entry"]<=b["time"]<t["exit"])
        hit=next((x for x in path if x["low"]<=t["stop"] or x["high"]>=t["target"]),None)
        overnight.append(dict(symbol=t["symbol"], entry=t["entry"],exit=t["exit"], stop=t["stop"],
                              target=t["target"],nextOpen=bars[0]["open"],firstTouch=hit["time"] if hit else "",
                              touched=("stop" if hit["low"]<=t["stop"] else "target") if hit else "",
                              actual=t["reason"],risk=t["risk"],net=t["net"]))
for d in days:
    d.update(total([d]))
    d["floor"]=.99*d["engineStart"]
    d["overshoot"]=max(0,d["floor"]-d["end"])
    d["exitCosts"]=sum(t["cost"] for t in trades if t["exit"][:10].replace("-","")==d["date"])
monthly=[]
for month in sorted({d["date"][:6] for d in days}):
    ds=[d for d in days if d["date"].startswith(month)]
    ts=[t for t in trades if t["exit"][:7].replace("-","")==month]
    monthly.append(dict(month=month,sessions=len(ds),**total(ds),**stats(ts)))
instruments=[dict(symbol=s,**stats([t for t in trades if t["symbol"]==s])) for s in ("SPY","QQQ","AAPL","NVDA","MSFT","TSLA")]
exits=[dict(reason=r,**stats([t for t in trades if t["reason"]==r])) for r in sorted({t["reason"] for t in trades})]
for name,rows in [("daily",days),("monthly",monthly),("instruments",instruments),("exits",exits),("trades",trades),("overnight",overnight)]:
    save(name,rows)
exposure=[float(x["exposure"])/float(x["equity"]) for x in marks]
turn=sum(t["turnover"] for t in trades)
out=[stats(trades),dict(streak=len(longest),first=longest[0]["exit"],last=longest[-1]["exit"],
    positive=sum(d["pnl"]>1e-6 for d in days),negative=sum(d["pnl"]< -1e-6 for d in days),
    commission=14*len(trades),spread=turn*.00005,slippage=turn*.0001,fx=turn*.0001,
    rounding=stats(trades)["costs"]-14*len(trades)-turn*.00025,
    exposure=mean(exposure),maxExposure=max(exposure),counts=Counter(x["positions"] for x in marks),
    timeInMarket=mean(v>0 for v in exposure),maxRisk=max(t["risk"] for t in trades),
    preBreach=sum(d["preLow"]<=d["floor"] for d in days),endBreach=sum(d["overshoot"]>0 for d in days))]
for reason in ("Protective stop","Profit target"):
    ts=[t for t in trades if t["reason"]==reason]
    out.append(dict(reason=reason,medianMinutes=median(t["minutes"] for t in ts),within5=sum(t["minutes"]<=5 for t in ts),
                    medianStopBps=median(t["stopBps"] for t in ts),prior1R=sum(t["prior1R"] for t in ts)))
(root/"summary.json").write_text(json.dumps(out,indent=2))
print((root/"summary.json").read_text())

def table(rows,fields):
    keys=fields.split()
    def fmt(x):
        if x is None:return "—"
        if isinstance(x,float):return f"{x:,.3f}" if abs(x)>0.0005 else "0"
        return str(x)
    return ('<div><table><thead><tr>'+''.join(f'<th>{k}</th>' for k in keys)+'</tr></thead><tbody>'+
        ''.join('<tr>'+''.join(f'<td>{fmt(row[k])}</td>' for k in keys)+'</tr>' for row in rows)+'</tbody></table></div>')

points=" ".join(f"{i*5},{(10000-v)/25+12:.2f}" for i,v in enumerate([10000]+[d["end"] for d in days]))
html=f"""<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>GHØST • 180-session shadow assessment</title>
<style>body{{font:16px/1.5 system-ui;color:#162636;background:#f5f7fa;margin:auto;max-width:1100px;padding:3vw}}
h1,h2{{letter-spacing:-.03em}}h2{{margin-top:2em}}p{{max-width:85ch}}strong{{color:#ac3532}}
div{{overflow:auto;max-height:68vh}}table{{font:14px/1.6 monospace;background:white;border-collapse:collapse;min-width:100%}}
td,th{{text-align:right;padding:6px 10px;white-space:nowrap;border-bottom:1px solid #e1e6eb}}th{{position:sticky;top:0;background:#16364c;color:white}}tr:hover{{background:#ddf0ed}}
svg{{background:white;width:100%}}summary{{cursor:pointer;padding:1em 0}}</style>
<small>GHØST &nbsp; / &nbsp; DEVELOPMENT ONLY &nbsp; / &nbsp; 6 APR – 18 DEC 2026</small>
<h1>One shared portfolio lost {100*(1-audit['equity']/10000):.2f}%</h1>
<p>10,000 DKK → <strong>{audit['equity']:,.2f} DKK</strong> · {len(trades)} completed longs · no open positions.
Maximum liquidation drawdown {audit['dd']*100:.2f}% using post-decision minute opens and session closes, including morning warmup. Intraminute extremes are excluded.</p>
<svg viewBox="0 0 900 262"><polyline fill="none" stroke="#b53a44" stroke-width="3" points="{points}"/><text x="12" y="249">April 6 · 10,000 DKK</text><text x="885" y="249" text-anchor="end">December 18 · {audit['equity']:,.2f} DKK</text></svg>
<h2>Trade economics · DKK</h2>{table(out[:1],"trades wins losses winPct factor avgWin avgLoss gross costs net")}
<p>Each entry required a bullish break of the prior 20-bar high and a new bullish fair value gap. The next open had to remain above the high. The stop was the signal bar low and the target twice the stop distance. Whole shares only. The 7 DKK/USD assumption, $1 per side, half-spread of 0.5 bp, slippage of 1 bp, FX allowance of 1 bp and adverse cent rounding are unchanged.</p>
{table(out[1:2],"commission spread slippage fx rounding")}
<h2>Monthly portfolio performance</h2><p>Returns use marked starting equity. Trades and wins count exits. Positions crossing month boundaries explain differences between monthly changes and realized profits.</p>
{table(monthly,"month sessions start end pnl returnPct trades wins")}
<h2>Instrument contribution</h2>{table(instruments,"symbol trades wins winPct factor gross costs net")}
<h2>Exit analysis</h2>{table(exits,"reason trades avgWin avgLoss gross costs net")}
<p>118 of 202 stops occurred within five minutes. Median elapsed time was four minutes to stop and eight to target. The target required twice the price move. Costs consumed most of the gross target proceeds. These observations cannot establish the cause of an individual reversal.</p>
<h2>Risk audit</h2><p>No entry size, cash, combined planned loss, position count or lock-state mismatches. Maximum concurrency was two. Nine sessions triggered the 1% lock. Three ended below the engine floor. Four exceeded 1% loss measured from the preceding actual close. The engine starts from its last processed mark. Its 21-bar warmup can delay protective exits until 09:51 Eastern. The final session bar is also excluded from exit processing. Four overnight exits disagree with the first observed boundary. Results retain the original fills.</p>
{table(overnight,"symbol entry firstTouch touched actual risk net")}
<h2>Daily ledger · 180 sessions</h2><p>Dates are YYYYMMDD. Times are UTC. Low uses post-decision marks. PreLow uses engine marks before exits. Floor is 99% of the engine starting value. Overnight counts positions held at close.</p>
{table(days,"date start end pnl returnPct entries exits overnight low preLow floor locked")}
<details><summary>All trades</summary>{table(trades,"symbol entry exit quantity price stop target fill reason gross cost net risk")}</details>
<details><summary>Decision counts</summary>{table([dict(reason=k,count=v) for k,v in audit['reasons'].items()],"reason count")}</details>
<p>Input archive SHA-256 <code>{audit['archive']}</code></p>"""
(root/"report.html").write_text(html,encoding="utf-8")
