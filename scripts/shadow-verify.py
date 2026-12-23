"""Independently verify corrected fills against archived development bars."""
import csv
import json
from datetime import datetime, timedelta
from pathlib import Path
from functools import lru_cache

root = Path(".local/shadow-repair")
original = json.loads(Path(".local/shadow-development/audit.json").read_text())
dates = [d["date"] for d in original["daily"]]
assert len(dates) == 180 and dates == sorted(set(dates))
assert dates[0] == "20260406" and dates[-1] == "20261218"


@lru_cache(maxsize=24)
def history(symbol, date):
    assert date in dates and symbol in ("SPY","QQQ","AAPL","NVDA","MSFT","TSLA")
    return json.loads(Path(f".local/ghost-v2/{symbol}-{date}.json").read_text())["data"]


def check(trade):
    symbol, entry, exit_at = trade["symbol"], trade["entry"], trade["exit"]
    first = dates.index(entry[:10].replace("-", ""))
    last = dates.index(exit_at[:10].replace("-", ""))
    bars = history(symbol, dates[first])
    index = next(i for i, x in enumerate(bars) if x["time"] == entry)
    assert index >= 21
    price, stop = bars[index]["open"], bars[index-1]["low"]
    high = max(x["high"] for x in bars[index-21:index-1])
    assert price == trade["price"] and price > high and bars[index-1]["close"] > high
    assert stop > bars[index-3]["high"]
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


def save(name, rows):
    with (root/name).open("w",newline="") as file:
        writer=csv.DictWriter(file,fieldnames=rows[0])
        writer.writeheader()
        writer.writerows(rows)


results=[]
for name in ("original","original-flat","usd","fixed","tiered"):
    data = json.loads((root/(name+".json")).read_text())
    assert data["archive"] == original["archive"]
    summary = data["summary"]
    assert summary["open"] == 0 and summary["minutes"] == 70020
    assert [d["date"] for d in data["daily"]] == dates
    for t in data["trades"]:
        check(t)
        day = data["daily"][dates.index(t["entry"][:10].replace("-",""))]
        if day["locked"]:
            assert t["entry"] < datetime.utcfromtimestamp(day["lockTime"]/1000).isoformat(timespec="milliseconds")+"Z"
    assert abs(sum(t["gross"] for t in data["trades"])-summary["costs"]-summary["net"]) < 1e-6
    assert all(not d["below"] or (d["locked"] and d["gapLoss"]>0) for d in data["daily"])
    save(name+"-trades.csv", data["trades"])
    save(name+"-daily.csv", data["daily"])
    print(name,summary["trades"],"checked",summary["violations"],"overruns")
    results.append(dict(scenario=name,**{k:v for k,v in summary.items() if k!="wallet"}))
save("comparison.csv",results)
