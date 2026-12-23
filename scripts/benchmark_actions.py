"""Offline cross-checks. Keep only common-period ex dates in the panel."""

import datetime as dt, json, hashlib, re
from pathlib import Path
from math import prod

root = Path(".local/benchmark")
sources = root / "sources"
start, end = "2017-08-03", "2026-12-18"
tickers = "SPY QQQ AAPL NVDA MSFT TSLA IWM EFA EEM SHY TLT LQD GLD VNQ DBC".split()


def read(file):
    return (sources / file).read_text()


def rows(file):
    for line in re.findall("<tr.*?</tr>", read(file), re.S):
        yield " ".join(re.sub("<.*?>", " ", line).split())


def iso(n):
    return dt.datetime.strptime(str(n), "%Y%m%d").date().isoformat()


def build():
    h = "4a032ecc87f55c9eb7de8bf5859717f74fcc2a9e4905e1036c285ab0cfa19210"
    raw = Path(".local/history-center/audit", h + ".events.json").read_bytes()
    assert hashlib.sha256(raw).hexdigest() == h
    primary = json.loads(raw)
    splits = json.load(open("docs/archive-actions.json"))["splits"]
    events = {}
    issues = []
    for t in tickers:
        observed = {
            r.split()[0]: int(r.split()[1])
            for r in rows(t + ".split")
            if start <= r.split()[0] <= end
        }
        assert observed == {d: f for s, d, f, _ in splits if t == s}
        assert "No stock splits on record" in read(t + ".split") or "Ex-Date" in read(
            t + ".split"
        )
        ce = {}
        for line in rows(t + ".ce"):
            fields = line.split()
            d = fields[0]
            if len(d) == 10 and start <= d <= end:
                assert d not in ce and fields[1] == "$"
                ce[d] = (float(fields[2]), fields[-1])
        ref = {}
        if t in primary:
            for r in primary[t]:
                d = iso(r["exDate"])
                if len(d) == 10 and start <= d <= end:
                    ref[d] = (float(r["totalDistribution"]), iso(r["payableDate"]))
        elif t in ("AAPL", "NVDA"):
            for line in rows(t + ".cmc"):
                d = line.split()[0]
                if len(d) == 10 and start <= d <= end:
                    amount = float(line.split()[1].strip("$"))
                    ref[d] = (
                        amount * prod(f for s, x, f, _ in splits if s == t and x > d),
                        None,
                    )
        elif t not in ("TSLA", "GLD"):
            for line in rows(t.lower() + ".mf"):
                match = re.match(r"(\w+ \d+, \d{4}) \$([\d.]+)", line)
                if match:
                    d = dt.datetime.strptime(match[1], "%b %d, %Y").date().isoformat()
                    if start <= d <= end:
                        ref[d] = (float(match[2]), None)
        else:
            assert not ce and "No dividends" in read(t + ".ce")
        events[t] = {}
        for d in sorted(ce.keys() | ref.keys()):
            if d not in ce or d not in ref:
                issues.append((t, d, ce.get(d), ref.get(d)))
                continue
            c, p = ce[d]
            a, b = ref[d]
            factor = prod(f for s, x, f, _ in splits if s == t and x > d)
            if abs(a - c) > (0.005001 * factor if t == "AAPL" else 0.000551) or (
                b and b != p
            ):
                issues.append((t, d, (c, p), (a, b)))
            events[t][d] = dict(amount=c if t in ("AAPL", "NVDA") else a, pay=b or p)
        print(t, len(events[t]))
    print("issues", len(issues), issues[:15])
    return events, issues


if __name__ == "__main__":
    build()
