"""Summarize pre-trade screens separately from stateful portfolio results."""
import csv, gzip, json, statistics, sys
from pathlib import Path
from collections import Counter
root=Path(".local/economics")
def save(name,rows):
    with (root/name).open("w",newline="") as out:
        w=csv.DictWriter(out,fieldnames=rows[0])
        w.writeheader()
        for row in rows:
            w.writerow({k:round(v,8) if isinstance(v,float) else v for k,v in row.items()})
def ratio(a,b):
    return a/b if b else None
def median(xs):
    return statistics.median(xs) if xs else None
def getkey(x):
    return "-".join(str(x[k]) for k in ("capital","model","kind","scale"))
screen=json.loads((root/"screen.json").read_text())
save("feasibility.csv",screen)
allrows=[x for x in screen if x["split"]==0]
assert len(allrows)==96
bands=[]
signals=json.loads((root/"signals.json").read_text())
valid=[x for x in signals if x["price"]>max(x["level"],x["stop"])]
widths=[10000*(x["price"]-x["stop"])/x["price"] for x in valid]
cuts=statistics.quantiles(widths,n=4)
print("stop quartiles (bp)",cuts)
print("liquidity sources",Counter(x["liquidity"]["source"] if x["liquidity"] else "none" for x in valid))
for a in allrows:
    assert a["total"]==sum(a[k] for k in ("lost","invalid","missing","noShare","costs","positive"))
    if a["scale"]!=1:continue
    with gzip.open(root/"screens"/(getkey(a)+".csv.gz"),"rt") as f:
        rows=list(csv.DictReader(f))
    assert len(rows)==11511
    eligible=[r for r in rows if r["shares"]]
    groups=[[] for _ in range(4)]
    for r in eligible:
        price,stop=map(float,(r["entry"],r["stop"]))
        width=(price-stop)/price*10000
        assert price>stop and float(r["target"])>price
        groups[sum(width>cut for cut in cuts)].append(r)
    for idx,group in enumerate(groups):
        positive=[x for x in group if x["reason"]=="positive"]
        bands.append(dict(scenario=getkey(a),quartile=idx+1,valid=len(group),positive=len(positive),
            R1=sum(float(x["netR"])>=1 for x in group),medianRiskUsed=median([float(x["riskUsed"]) for x in group]),
            shares=median([int(x["shares"]) for x in group]),medianR=median([float(x["netR"]) for x in group]),
            costShare=median([float(x["stopCost"])/float(x["risk"]) for x in group])))
save("stop-bands.csv",bands)
if "--screen" in sys.argv:
    sys.exit(0)
out=[];reasons=[];costrows=[];buckets=[]
for a in allrows:
    key=getkey(a)
    data=json.loads((root/"replays"/(key+".json")).read_text())
    days=data["days"]
    assert len(days)==180 and all(abs(x["end"]-y["start"])<1e-6 for x,y in zip(days,days[1:]))
    assert data["open"]==len(data.get("positions",[]))
    # Decompose original execution friction on unadjusted notional. Keep
    # adverse rounding separate from the ticket and modeled pass-throughs.
    trades=data["trades"]
    turnover=sum((t["price"]+t["fill"])*t["quantity"]*7 for t in trades)
    turnover+=sum((p["entry"]+p["mark"])*p["quantity"]*7 for p in data.get("positions",[]))
    spread=turnover*.00005*a["scale"]
    slippage=turnover*.0001*a["scale"]
    fxAllowance=turnover*.0001 if a["model"]=="original" else 0
    import math
    commission=fees=0
    for t in trades+[dict(price=p["entry"],fill=p["mark"],quantity=p["quantity"]) for p in data.get("positions",[])]:
        q=t["quantity"]
        for buy in [True,False]:
            friction=(1.5*a["scale"]+(a["model"]=="original"))/10000
            fill=(math.ceil(t["price"]*(1+friction)*100) if buy else math.floor(t["fill"]*(1-friction)*100))/100
            tier=a["model"]=="tiered"
            base=1
            if a["model"] in ("fixed","tiered"):
                base=min(fill*q*.01,max(.35 if tier else 1,q*(.0035 if tier else .005)))
                reg=(0 if buy else fill*q*.0000206)+q*.000003
                extra=q*(.003+.0002)+base*.000735 if tier else 0
                fees+=7*(math.ceil((base+reg+extra)*100-1e-9)/100-base)
            commission+=7*base
    for label,lo,hi in [("under 1R",0,1),("1 to under 1.5R",1,1.5),("1.5 to under 2R",1.5,2),("2R or more",2,float("inf"))]:
        selection=[t for t in trades if lo<=t["planned"]+1e-10<hi]
        buckets.append(dict(scenario=key,band=label,closed=len(selection),net=sum(t["net"] for t in selection),targets=sum(t["reason"]=="Profit target" for t in selection),wins=sum(t["net"]>1e-7 for t in selection),medianBE=median([1/(1+t["planned"]) for t in selection])))
    count=Counter()
    for d in days:count.update(d["reasons"])
    for k,n in count.items():reasons.append(dict(scenario=key,reason=k,count=n))
    assert sum(count.values())+len(data["trades"])+data["open"]==11511
    for block in range(4):
        ds=days if not block else days[60*(block-1):60*block]
        ts=[t for t in data["trades"] if ds[0]["date"]<=t["exit"][:10].replace("-","")<=ds[-1]["date"]]
        peak=ds[0]["start"];dd=0
        for d in ds:
            dd=max(dd,d["dd"],1-d["low"]/peak)
            peak=max(peak,d["peak"])
        wins=[t["net"] for t in ts if t["net"]>1e-7]
        losses=[-t["net"] for t in ts if t["net"]< -1e-7]
        fx=data["fx"] if block in (0,1) else 0
        gross=sum(t["net"]+t["cost"] for t in ts)
        costs=sum(t["cost"] for t in ts)+fx
        terminal=block in (0,3)
        terminalGross=sum((p["mark"]-p["entry"])*p["quantity"]*7 for p in data.get("positions",[])) if terminal else 0
        terminalCost=terminalGross-data["unrealized"] if terminal else 0
        gross+=terminalGross
        costs+=terminalCost
        pnl=ds[-1]["end"]-ds[0]["start"]
        if not block:
            assert abs(pnl-gross+costs)<1e-5
            rounding=costs-commission-fees-fxAllowance-fx-spread-slippage
            assert rounding>=-1e-6
            costrows.append(dict(scenario=key,commission=commission,fees=fees,spread=spread,slippage=slippage,fxAllowance=fxAllowance,conversion=fx,rounding=rounding,total=costs))
        out.append(dict(**data["a"],split=block,first=ds[0]["date"],last=ds[-1]["date"],start=ds[0]["start"],end=ds[-1]["end"],trades=len(ts),
          gross=gross,costs=costs,terminalOpen=data["open"] if terminal else None,terminalCost=terminalCost,funding=fx,net=pnl,returnRate=pnl/ds[0]["start"],DD=dd,win=ratio(len(wins),len(ts)),PF=ratio(sum(wins),sum(losses)),
          medianPlanR=median([t["planned"] for t in ts]),medianBE=median([1/(1+t["planned"]) for t in ts]),realizedR=ratio(sum(t["realized"] for t in ts),len(ts)),
          targets=sum(t["reason"]=="Profit target" for t in ts),stops=sum(t["reason"]=="Protective stop" for t in ts),
          over=sum(t["over"] for t in ts),below=sum(d["below"] for d in ds),cashNet=0))
save("costs.csv",costrows)
save("reward-bands.csv",buckets)
save("portfolios.csv",out)
save("rejections.csv",reasons)
print("runs",len(out)//4,"trades",sum(x["trades"] for x in out if not x["split"]))
for x in out:
    if x["scale"]==1 and not x["split"]:print(getkey(x),x["trades"],round(x["gross"]),round(x["costs"]),round(x["net"],2),round(x["returnRate"]*100,2),round(x["DD"]*100,1),round(x["PF"],3),x["over"])

def index(rows):
    return {getkey(x)+"-"+str(x["split"]):x for x in rows}
fs,rs=index(screen),index(out)
assert fs.keys()==rs.keys()
payload=dict(items={k:dict(f=f,r=rs[k]) for k,f in fs.items()},bands=bands,
    curves={getkey(a):[round(d["end"],2) for d in json.loads((root/"replays"/(getkey(a)+".json")).read_text())["days"]] for a in allrows})
template=Path("scripts/economic-dashboard.html").read_text()
(root/"report.html").write_text(template.replace("DATA_PLACEHOLDER",json.dumps(payload,separators=(",",":"),allow_nan=False)))
