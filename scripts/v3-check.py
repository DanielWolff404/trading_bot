"""Independently verify corrected fills against archived development bars."""
import csv
import json
from datetime import datetime, timedelta
from pathlib import Path
from functools import lru_cache

root = Path(".local/v3-experiments")
original = json.loads(Path(".local/shadow-development/audit.json").read_text())
dates = [d["date"] for d in original["daily"]]
assert len(dates) == 180 and dates == sorted(set(dates))
assert dates[0] == "20260406" and dates[-1] == "20261218"


@lru_cache(maxsize=24)
def history(symbol, date):
    assert date in dates and symbol in ("SPY","QQQ","AAPL","NVDA","MSFT","TSLA")
    return json.loads(Path(f".local/ghost-v2/{symbol}-{date}.json").read_text())["data"]


def check(trade,delay):
    symbol, entry, exit_at = trade["symbol"], trade["entry"], trade["exit"]
    first = dates.index(entry[:10].replace("-", ""))
    last = dates.index(exit_at[:10].replace("-", ""))
    bars = history(symbol, dates[first])
    index = next(i for i, x in enumerate(bars) if x["time"] == entry)
    actual=index
    index-=delay
    assert index >= 21
    price, stop = bars[actual]["open"], bars[index-1]["low"]
    high = max(x["high"] for x in bars[index-21:index-1])
    assert price == trade["price"] and price > high and bars[index-1]["close"] > high
    assert stop > bars[index-3]["high"]
    assert all(x["close"]>high for x in bars[index:actual])
    horizon=bars[index:index+5]
    assert trade["failed"]==(any(x["close"]<=high for x in horizon) if len(horizon)==5 else None)
    target = price + 2 * (price - stop)
    for date in dates[first:last+1]:
        for bar in history(symbol, date):
            start = bar["time"]
            if start < entry:
                continue
            if start > exit_at:
                break
            opening = bar["open"]
            boundary = opening <= stop or opening >= target
            if not boundary and start == exit_at:
                break
            if boundary or bar["low"] <= stop or bar["high"] >= target:
                stopped = opening <= stop if boundary else bar["low"] <= stop
                fill = opening if boundary else (stop if stopped else target)
                when = datetime.fromisoformat(start[:-1]) + timedelta(minutes=int(not boundary))
                assert when == datetime.fromisoformat(exit_at[:-1]), trade
                assert fill == trade["fill"], trade
                assert trade["reason"] == ("Protective stop" if stopped else "Profit target")
                if trade["excess"]:
                    assert boundary and opening < stop
                return
    assert trade["reason"] in ("Bearish BOS","Daily loss limit","Scheduled session close"), trade
    assert not trade["excess"]


def run():
    from math import ceil, floor
    total=0
    for name in "baseline wait1 wait2 BOS IFVG previous15 R1 R1.5 R2 flat macro sweepBOS".split():
        a=json.loads((root/(name+".json")).read_text())
        assert a["archive"]==original["archive"]
        assert [x["date"] for x in a["days"]]==dates
        assert all(abs(d["start"]-p["end"])<1e-6 for p,d in zip(a["days"],a["days"][1:]))
        delayed={"wait1":1,"wait2":2}.get(name,0)
        known=failed=0
        for t in a["trades"]:
            check(t,delayed)
            total+=1
            date=t["entry"][:10].replace("-","")
            bars=history(t["symbol"],date)
            i=next(i for i,b in enumerate(bars) if b["time"]==t["entry"])
            if name=="macro":
                assert 20<=i<40
            if name=="flat":
                assert t["entry"][:10]==t["exit"][:10]
            if name=="previous15":
                assert dates.index(date)>0
                prev=history(t["symbol"],dates[dates.index(date)-1])
                for key,op in [("low",min),("high",max)]:
                    levels=[op(z[key] for z in prev[k:k+15]) for k in range(0,len(prev),15)]
                    points=[levels[j] for j in range(2,len(levels)-2) if levels[j]==op(levels[j-2:j+3]) and levels[j-2:j+3].count(levels[j])==1]
                    assert points[-1]>points[-2]
            j=i-delayed
            high=max(x["high"] for x in bars[j-21:j-1])
            after=bars[i:i+5]
            if len(after)==5:
                known+=1
                failed+=any(b["close"]<=high for b in after)
            entry,stop,q=t["price"],bars[j-1]["low"],t["quantity"]
            target=entry+2*(entry-stop)
            def pnl(price):
                return ((floor(price*.99975*100)/100-ceil(entry*1.00025*100)/100)*q-2)*7
            assert abs(t["net"]-pnl(t["fill"]))<1e-6
            assert abs(t["planned"]-pnl(target)/-pnl(stop))<1e-6
            assert abs(t["realized"]-pnl(t["fill"])/-pnl(stop))<1e-6
        if name in ("wait1","wait2","baseline"):
            print(name,"post-entry five-bar diagnostic",failed,known)
    print(total,"fills independently verified")
run()
