"""Independent Decimal, event-posting replay. No Phase 1 implementation imports."""

from pathlib import Path
from decimal import Decimal as D, ROUND_CEILING, ROUND_FLOOR
from datetime import date
from bisect import bisect_left, bisect_right
from collections import defaultdict
import csv, gzip, hashlib, json, math
from review_evidence import audit, H, R, run, start, end, SPLITS, factor

V = "e2bb35f157e84ec74dfb7c61a37ae4b68f689bca61d88d35cbef6db999f465ac"
U = "SPY QQQ AAPL NVDA MSFT TSLA IWM EFA EEM SHY TLT LQD GLD VNQ DBC".split()
portfolios = {
    "DKK cash": [],
    "SPY": ["SPY"],
    "QQQ": ["QQQ"],
    "Equal target": U,
    "Monthly mix": "SPY EFA TLT GLD DBC".split(),
}


def hashbytes(data):
    return hashlib.sha256(data).hexdigest()


def get(key):
    b = gzip.decompress((H / "versions" / (key + ".json.gz")).read_bytes())
    assert hashbytes(b) == key
    return json.loads(b, parse_float=D)


def inputs():
    manifest = get(V)
    assert manifest["cap"] == end and len(manifest["pages"]) == 4392
    bars = {s: {} for s in U}
    for page in manifest["pages"]:
        if page["frame"] == "1d":
            s = page["symbol"]
            for row in get(page["digest"]):
                d = row["session"]
                if start <= d <= end:
                    assert d not in bars[s]
                    bars[s][d] = [D(row[k]) * factor(s, d) for k in ("open", "close")]
    days = sorted(bars["SPY"])
    assert len(days) == 2358 and all(sorted(p) == days for p in bars.values())

    def quotes(code):
        return {
            r["TIME_PERIOD"]: D(r["OBS_VALUE"])
            for r in csv.DictReader((H / (code + ".csv")).open())
            if r["OBS_STATUS"] == "A" and r["OBS_VALUE"] and r["TIME_PERIOD"] <= end
        }

    usd, dkk = quotes("USD"), quotes("DKK")
    dates = sorted(usd.keys() & dkk.keys())
    obs = {v["session"]: v for v in get(manifest["valuation"])}
    fx = {}
    for d in days:
        prior = dates[bisect_left(dates, d) - 1]
        fx[d] = dkk[prior] / usd[prior]
        assert prior == obs[d]["date"] < d and abs(fx[d] - obs[d]["dkkPerUsd"]) < D(
            "1e-12"
        )
        assert (date.fromisoformat(d) - date.fromisoformat(prior)).days <= 7
    return bars, days, fx


def execution(n, o, tiered=False, stress=False, taf=False):
    units = abs(n)
    tick = D("0.01")
    slip = D("0.0006" if stress else "0.0003")
    price = (o * (1 + slip if n > 0 else 1 - slip)).quantize(
        tick, rounding=ROUND_CEILING if n > 0 else ROUND_FLOOR
    )
    minimum, rate = (D(".35"), D(".0035")) if tiered else (D("1"), D(".005"))
    base = min(price * units / 100, max(minimum, rate * units))
    # Match the original economic reserve, then isolate the updated TAF sensitivity.
    charges = base + D(".000003") * units
    if n < 0:
        charges += units * (price * D(".0000206") + (D(".000195") if taf else 0))
    if tiered:
        charges += D(".0032") * units + D(".000735") * base
    return price, charges.quantize(tick, rounding=ROUND_CEILING)


def replay(name, mode, bars, days, fx, events):
    names = portfolios[name]
    usd = D(10000) / fx[start] if names else D(0)
    available = usd / D("1.0002") - max(D(2), usd / 50000) if names else D(0)
    costs = [(usd - available) * fx[start], D(0), D(0)]
    receivable = unsettled = D(0)
    release = defaultdict(D)
    settlement = defaultdict(D)
    instructions = defaultdict(list)
    holdings = {s: 0 for s in names}
    nav = []
    orders = []
    peak = D(10000)
    dd = D(0)
    for i, d in enumerate(days):
        available += release[i] + settlement[i]
        receivable -= release[i]
        unsettled -= settlement[i]
        for s in names:
            holdings[s] *= SPLITS.get(s, {}).get(d, 1)
            if (s, d) in events and mode != "price":
                pay, amount = events[s, d]
                entitlement = amount * holdings[s]
                receivable += entitlement
                release[bisect_right(days, pay)] += entitlement
        for signal, s, n in instructions[i]:
            assert signal < d
            opening = bars[s][d][0]
            p, c = execution(
                n,
                opening,
                mode.startswith("tiered"),
                mode == "stress",
                mode.endswith("taf"),
            )
            payment = n * p + c
            accepted = payment <= available
            orders.append(
                [
                    signal,
                    d,
                    s,
                    n,
                    opening,
                    p,
                    c if accepted else D(0),
                    "filled" if accepted else "insufficient settled cash",
                ]
            )
            if not accepted:
                continue
            if n > 0:
                available -= payment
            else:
                lag = 3 if d < "2017-09-05" else 2 if d < "2024-05-28" else 1
                settlement[i + lag] -= payment
                unsettled -= payment
            holdings[s] += n
            costs[1] += c * fx[d]
            costs[2] += n * (p - opening) * fx[d]
        assert available >= 0 and all(
            n >= 0 and isinstance(n, int) for n in holdings.values()
        )
        book = available + unsettled
        marked = sum(holdings[s] * bars[s][d][1] for s in names)
        wealth = (book + marked + receivable) * fx[d] if names else D(10000)
        peak = max(peak, wealth)
        dd = max(dd, 1 - wealth / peak)
        nav.append(
            [
                d,
                wealth,
                book,
                receivable,
                sum(bool(q) for q in holdings.values()),
                available,
                unsettled,
            ]
        )
        # Once the close is known, lock next orders without consulting any future price.
        if names and (
            i == 0
            or (
                name == "Monthly mix" and i + 1 < len(days) and days[i + 1][:7] != d[:7]
            )
        ):
            allocation = (marked + book) / len(names)
            for s in names:
                n = int(allocation / bars[s][d][1]) - holdings[s]
                if n:
                    instructions[i + (4 if i and n > 0 else 1)].append((d, s, n))
    return nav, orders, costs, dd


def match(name, mode, nav, orders, costs, dd):
    base = name + "-" + mode

    def original(suffix):
        with (run / (base + suffix + ".csv")).open() as f:
            return list(csv.reader(f))[1:]

    old = original("")
    trades = original("-orders")
    assert len(old) == len(nav) and len(orders) == len(trades), (
        base,
        len(trades),
        len(orders),
    )
    maxdiff = [D(0)] * 3
    for row, ref in zip(nav, old):
        assert row[0] == ref[0] and row[4] == int(ref[4])
        for i in range(3):
            maxdiff[i] = max(maxdiff[i], abs(row[i + 1] - D(ref[i + 1])))
    for row, ref in zip(orders, trades):
        assert (
            row[:3] == ref[:3]
            and row[-1] == ref[-1]
            and all(abs(x - D(y)) < D("1e-9") for x, y in zip(row[3:7], ref[3:7]))
        ), (base, row, ref)
    assert max(maxdiff) < D("1e-7"), (base, maxdiff)
    summary = next(
        p[mode]
        for p in json.load(open(run / "summary.json"))["results"]
        if p["name"] == name
    )
    assert abs(float(dd) - summary["drawdown"]) < 1e-10
    assert abs(float(sum(costs)) - summary["costs"]) <= 0.005001
    return maxdiff


def nvda(bars, days, events):
    closes = {2018: D("133.50"), 2019: D("235.30"), 2020: D("522.20")}
    result = {}
    for y, ref in [(2019, D("1.7694")), (2020, D("2.2230"))]:
        prefix = str(y)
        annual = [x for x in days if x.startswith(prefix)]
        prev = days[days.index(annual[0]) - 1]
        first = bars["NVDA"][prev][1]
        last = bars["NVDA"][annual[-1]][1]
        payments = [
            (events["NVDA", x][1], bars["NVDA"][x][1])
            for x in annual
            if ("NVDA", x) in events
        ]
        assert len(payments) == 4
        reinvest = math.prod(1 + a / p for a, p in payments)
        frozen = last / first * reinvest
        diagnostic = closes[y] / closes[y - 1] * reinvest
        result[y] = [
            float(x)
            for x in (
                first,
                last,
                frozen - 1,
                diagnostic - 1,
                (frozen - ref) * 10000,
                (diagnostic - ref) * 10000,
            )
        ]
    return result


def main():
    if not __debug__:
        raise RuntimeError("Assertions required")
    assert hashbytes((run / "manifest.json").read_bytes()) == run.name
    for f, h in json.loads((run / "manifest.json").read_text())["sources"].items():
        assert hashbytes((run.parent / "sources" / f).read_bytes()) == h
    assert (
        hashbytes(Path("docs/benchmark-preregistration.md").read_bytes())
        == "964ce278f4d6f4efc7f684e690c9e1cf639e30a662a3c9aa3df4ff5b8a2cd747"
    )
    for f, h in json.loads((run / "manifest.json").read_text())["files"].items():
        assert hashbytes((run / f).read_bytes()) == h
    events = audit()
    bars, days, fx = inputs()
    print(nvda(bars, days, events))
    stats = {}
    for name in portfolios:
        stats[name] = {}
        for mode in ("price", "gross", "stress", "tiered", "fixed-taf", "tiered-taf"):
            nav, orders, costs, dd = replay(name, mode, bars, days, fx, events)
            delta = (
                match(name, mode, nav, orders, costs, dd)
                if mode in ("price", "gross", "stress")
                else []
            )
            info = dict(
                end=round(float(nav[-1][1]), 2),
                costs=round(float(sum(costs)), 2),
                orders=len(orders),
                dd=float(dd),
                maxErrors=list(map(float, delta)),
                cashFraction=float(nav[1][2] * fx[days[1]] / nav[1][1]),
            )
            stats[name][mode] = info
            print(name, mode, info["end"], info["costs"], info["orders"])
            for series, label in [(nav, "nav"), (orders, "orders")]:
                with (R / (name + "-" + mode + "-" + label + ".csv")).open(
                    "w", newline=""
                ) as f:
                    csv.writer(f).writerows(series)
    (R / "summary.json").write_text(
        json.dumps(dict(metrics=stats, nvidia=nvda(bars, days, events)), indent=2)
    )


if __name__ == "__main__":
    main()
