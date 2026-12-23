"""Re-extract distributions independently. No imports from Phase 1."""

from collections import defaultdict, Counter
from decimal import Decimal as D
from datetime import datetime, timedelta
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as ET
import csv, hashlib, html, json, re

H = Path(".local/history-center")
B = Path(".local/benchmark")
R = Path(".local/phase1b")
raw = R / "raw"
run = B / "5fc9cd498403b54df6503862208ecacf5cf9f09b1bc51dde5c4af1270120853c"
start = "2017-08-03"
end = "2026-12-18"
SPLITS = {
    "AAPL": {"2020-08-31": 4},
    "NVDA": {"2021-07-20": 4, "2024-06-10": 10},
    "TSLA": {"2020-08-31": 5, "2022-08-25": 3},
}


def factor(s, d):
    f = 1
    for date, ratio in SPLITS.get(s, {}).items():
        if date > d:
            f *= ratio
    return f


def text(s):
    return " ".join(html.unescape(re.sub("<[^>]*>", " ", s)).split())


def rows(path):
    return [text(x) for x in re.findall("<tr.*?</tr>", path.read_text(), re.S)]


def date(v):
    v = v.strip().replace(".", "")
    for fmt in ["%b %d, %Y", "%B %d, %Y", "%m/%d/%Y", "%Y%m%d", "%Y-%m-%d"]:
        try:
            return datetime.strptime(v, fmt).date().isoformat()
        except ValueError:
            pass
    raise ValueError(v)


def workbook(path):
    with ZipFile(path) as z:
        strings = [
            "".join(x.itertext()) for x in ET.fromstring(z.read("xl/sharedStrings.xml"))
        ]
        for r in ET.fromstring(z.read("xl/worksheets/sheet1.xml")).findall(".//{*}row")[
            1:
        ]:
            values = []
            for cell in r:
                v = cell.findtext("{*}v")
                values.append(strings[int(v)] if cell.get("t") == "s" else v)
            yield values


def audit():
    days = sorted(
        x
        for x in json.loads((H / "reference.json").read_text())
        if x != "2025-01-09" and x <= end
    )
    evidence = defaultdict(list)

    def add(s, x, p, a, src, precision="0.00005"):
        if start <= x <= end:
            assert x in days and p >= x and D(a) > 0, (s, x, p, a)
            evidence[s, x].append((p, D(a), src, D(precision)))

    def from_record(d):
        # Trading calendars include these Veterans Day settlement holidays.
        # Move the record date to the preceding settling session first.
        if d in ("2018-11-12", "2019-11-11", "2024-11-11"):
            d = days[days.index(d) - 1]
        return days[
            days.index(d) - (2 if d < "2017-09-05" else 1 if d < "2024-05-28" else 0)
        ]

    for f in (H / "audit").glob("*.html"):
        s = f.stem.upper()
        if s not in "IWM EFA EEM TLT SHY LQD".split():
            continue
        cols = {
            a["name"]: a["value"]
            for a in json.JSONDecoder().raw_decode(
                html.unescape(f.read_text()).split('"distributionTableData":', 1)[1]
            )[0]
        }
        for i, k in enumerate(cols["exDate"]):
            if 20170803 <= k <= 20261218:
                amount = sum(
                    D(cols[n][i])
                    for n in (
                        "incomeAmount",
                        "returnOnCapital",
                        "shortTermCapitalGain",
                        "longTermCapitalGain",
                    )
                )
                assert abs(amount - D(cols["totalDistribution"][i])) <= D("0.000002")
                add(
                    s,
                    date(str(k)),
                    date(str(cols["payableDate"][i])),
                    cols["totalDistribution"][i],
                    "iShares",
                    "0",
                )

    def excel(n):
        return (datetime(1899, 12, 30) + timedelta(days=int(n))).date().isoformat()

    for r in workbook(H / "audit/msft.xlsx"):
        if len(r) >= 6 and r[3] and r[3].isdigit():
            add("MSFT", excel(r[3]), excel(r[5]), r[1], "Microsoft", "1e-14")
    for r in workbook(raw / "spy.xlsx"):
        if len(r) >= 9 and r[1] == "SPY":
            add(
                "SPY",
                date(r[3]),
                date(r[5]),
                sum(D(v or "0") for v in r[6:9]),
                "State Street",
            )
    for rec, p, a in json.loads((raw / "apple-pay.json").read_text()):
        add("AAPL", from_record(date(rec)), date(p), a.strip("$"), "Apple", "0")
    for file in raw.glob("release-*"):
        line = re.sub(
            r"per share from \$[0-9.]+ per share", "per share", text(file.read_text())
        )
        rx = r"\$(0\.\d+) per share(?:(?!\$).){0,185}?on (\w+\.? \d+, 20\d\d),? to (?:all )?shareholders of record on (\w+\.? \d+, 20\d\d)"
        for a, p, r in re.findall(rx, line):
            if start <= date(r) <= end:
                add("NVDA", from_record(date(r)), date(p), a, file.name, "0")
    for file in raw.glob("*.sa"):
        s = file.stem
        for line in rows(file):
            m = re.fullmatch(
                r"(\w+ \d+, \d+) \$([\d.]+) (\w+ \d+, \d+) (\w+ \d+, \d+)", line
            )
            if m:
                d, a, r, p = m.groups()
                add(
                    s,
                    date(d),
                    date(p),
                    D(a) * factor(s, date(d)),
                    "StockAnalysis",
                    "0.0001",
                )
    for s in ["QQQ", "VNQ"]:
        by_date = defaultdict(D)
        for line in rows(raw / (s + ".c")):
            a = line.split()
            if len(a) == 5 and a[-1] == "USD" and start <= a[2] <= end:
                by_date[date(a[2]), date(a[1])] += D(a[3])
        for (r, p), amount in by_date.items():
            add(s, from_record(r), p, amount, "CompaniesMarketCap", "0.00015")
    for y, x, a in [(2018, "24", "0.18853"), (2019, "23", "0.25383")]:
        add("DBC", f"{y}-12-{x}", f"{y}-12-31", a, "DBC 10-K")
    add(
        "NVDA",
        "2024-06-11",
        "2024-06-28",
        "0.01",
        "NVIDIA FY25 Q1 split disclosure",
        "0",
    )
    add(
        "VNQ",
        "2017-12-21",
        "2017-12-27",
        "1.2636",
        "DividendInvestor declaration 2017-12-19",
        "0",
    )
    ledger = {}
    results = []
    for r in csv.DictReader((run / "events.csv").open()):
        s, x, p, a = r.values()
        assert (s, x) not in ledger

        matches = evidence.pop((s, x), [])
        good = [v for v in matches if p == v[0] and abs(D(a) - v[1]) <= v[3]]
        if not good:
            print("NO MATCH", s, x, p, a, matches)

        # Reconstruct the stated precision from the preferred external record.
        # Rank evidence before comparing with the original amount.
        def rank(v):
            if v[2].startswith("DividendInvestor"):
                return 0
            return 2 if v[2] == "StockAnalysis" else 1

        paid, amount, source, tolerance = min(matches, key=rank)
        quantum = "0.000001" if source == "iShares" else "0.0001"
        ledger[s, x] = (paid, amount.quantize(D(quantum)))
        assert ledger[s, x] == (p, D(a)) and len(good) == len(matches), (
            s,
            x,
            ledger[s, x],
            p,
            a,
        )
        results.append([s, x, p, a, len(good), matches])
    print("extras", len(evidence), list(evidence.items())[:8])
    print(
        "matches",
        Counter(r[0] for r in results if r[4]),
        sum(bool(r[4]) for r in results),
    )
    print("conflicts", [(r[:5], r[5]) for r in results if r[4] < len(r[5])][:6])
    (R / "event-checks.json").write_text(
        json.dumps(
            dict(rows=results, extra=[[s, x, v] for (s, x), v in evidence.items()]),
            default=str,
            indent=1,
        )
    )
    assert not evidence and len(ledger) == 650
    return ledger


if __name__ == "__main__":
    audit()
