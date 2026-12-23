"""Independent development-only checks of causal target eligibility and fill accounting."""
import json, sys, math
from pathlib import Path
from collections import defaultdict

root=Path(".local/economics")
def read(file):
    return json.loads(file.read_text())
signals=read(root/"signals.json")
lookup={(s["symbol"],s["time"]):s for s in signals}
assert len(lookup)==len(signals)==11511
days=[x["date"] for x in read(Path(".local/shadow-repair/original.json"))["daily"]]
assert len(days)==180 and days==sorted(set(days)) and days[0]=="20260406" and days[-1]=="20261218"
prior={}
seen=0
for day in days:
    for symbol in "SPY QQQ AAPL NVDA MSFT TSLA".split():
        bars=read(Path(f".local/ghost-v2/{symbol}-{day}.json"))["data"]
        highs=[x["high"] for x in bars]
        for i in range(21,len(bars)):
            if bars[i-1]["low"]<=highs[i-3] or bars[i-1]["close"]<=max(highs[i-21:i-1]):
                continue
            s=lookup[symbol,bars[i]["time"]]
            assert s["price"]==bars[i]["open"] and s["stop"]==bars[i-1]["low"]
            assert s["level"]==max(highs[i-21:i-1])
            # An untouched high must exceed every subsequent high at the cutoff.
            above=max(highs[i-2:i]+[s["price"]])
            targets=[]
            for j in range(i-3,1,-1):
                if highs[j]>above and highs[j]>max(highs[j-2:j]):
                    targets.append(highs[j])
                above=max(above,highs[j])
            if symbol in prior and prior[symbol]>max(highs[:i]+[s["price"]]):
                targets.append(prior[symbol])
            assert (min(targets) if targets else None)==(s["liquidity"] or {}).get("price")
            seen+=1
        prior[symbol]=max(highs)
assert seen==len(lookup)
print(seen,"target selections verified")
if "--screen" in sys.argv:sys.exit(0)

def fill(price,q,buy,a):
    model=a["model"]
    friction=(1.5*a["scale"]+(model=="original"))/10000
    px=(math.ceil(price*(1+friction)*100) if buy else math.floor(price*(1-friction)*100))/100
    fee=1
    if model in ("fixed","tiered"):
        tier=model=="tiered"
        commission=min(.01*px*q,max(.35 if tier else 1,q*(.0035 if tier else .005)))
        reg=(0 if buy else px*q*.0000206)+q*.000003
        extra=q*(.003+.0002)+commission*.000735 if tier else 0
        fee=math.ceil((commission+reg+extra)*100-1e-9)/100
    return (px*q+(fee if buy else -fee))*7

files=list((root/"replays").glob("*.json"))
assert len(files)==96
checked=0
for file in files:
    d=read(file)
    a=d["a"]
    assert d["fx"]==(0 if a["model"]=="original" else 14)
    cash=a["capital"]-d["fx"]
    for t in d["trades"]:
        s=lookup[t["symbol"],t["entry"]]
        price,stop,q=t["price"],t["stop"],t["quantity"]
        assert price==s["price"] and stop==s["stop"] and q>=1 and type(q)==int
        assert t["target"]==(price+2*(price-stop) if a["kind"]=="2R" else s["liquidity"]["price"])
        debit=fill(price,q,True,a)
        risk=debit-fill(stop,q,False,a)
        reward=fill(t["target"],q,False,a)-debit
        net=fill(t["fill"],q,False,a)-debit
        assert reward>0 and risk>0 and abs(reward/risk-t["planned"])<1e-7
        assert abs(net-t["net"])<1e-6 and abs(net/risk-t["realized"])<1e-6
        if net < -risk-1e-7:
            assert t["gap"] and t["fill"]<stop
        cash+=net
        checked+=1
    assert abs(cash+d["unrealized"]-d["days"][-1]["end"])<1e-5
print(checked,"trade economics reconciled")
