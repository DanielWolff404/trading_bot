"""Private offline economic benchmarks. No broker, strategy or prediction imports."""

import csv, gzip, hashlib, json, math, tempfile
from pathlib import Path
from datetime import date
from collections import defaultdict
from benchmark_actions import root, sources, tickers, start, end, build

version = "e2bb35f157e84ec74dfb7c61a37ae4b68f689bca61d88d35cbef6db999f465ac"
protocol = "964ce278f4d6f4efc7f684e690c9e1cf639e30a662a3c9aa3df4ff5b8a2cd747"


def sha(data):
    return hashlib.sha256(data).hexdigest()


def load(h):
    x = gzip.decompress(
        Path(".local/history-center/versions", h + ".json.gz").read_bytes()
    )
    assert sha(x) == h
    return json.loads(x)


def fee(q, p):
    base = min(abs(q) * p * 0.01, max(1, abs(q) * 0.005))
    return (
        math.ceil(100 * (base + abs(q) * 0.000003 + max(-q, 0) * p * 0.0000206) - 1e-9)
        / 100
    )


def read_inputs():
    assert sha(Path("docs/benchmark-preregistration.md").read_bytes()) == protocol
    m = load(version)
    assert (
        m["cap"] == end and m["scope"] == "development only" and len(m["pages"]) == 4392
    )
    data = {s: {} for s in tickers}
    for page in m["pages"]:
        if page["frame"] != "1d":
            continue
        values = data[page["symbol"]]
        for r in load(page["digest"]):
            d = r["session"]
            if d < start:
                continue
            assert d <= end and d not in values
            values[d] = r
    days = sorted(data["SHY"])
    assert len(days) == 2358 and days[0] == start and days[-1] == end
    assert all(sorted(v) == days for v in data.values())
    fx = {
        r["session"]: r["dkkPerUsd"]
        for r in load(m["valuation"])
        if r["session"] >= start and r["date"] < r["session"] and 0 < r["age"] <= 7
    }
    assert sorted(fx) == days
    events, issues = build()
    assert issues == [
        ("AAPL", "2022-12-27", (0.167, "2023-01-09"), None),
        ("EEM", "2019-12-16", (0.663, "2019-12-20"), (0.929022, "2019-12-20")),
    ]
    assert sum(map(len, events.values())) == 650
    splits = defaultdict(dict)
    for s, x, f, _ in m["actionEvidence"]["splits"]:
        assert x in days
        splits[s][x] = f
    for s in tickers:
        for d, r in data[s].items():
            factor = math.prod(f for x, f in splits[s].items() if x > d)
            # Restore contemporaneous share units for cash and integer sizing.
            r.update(
                factor=factor,
                mark=r["close"] * factor,
                opening=r["open"] * factor,
                split=splits[s].get(d, 1),
            )
        for d, r in events[s].items():
            assert d in days and d <= r["pay"] and r["amount"] > 0
            date.fromisoformat(r["pay"])
    return data, days, fx, events, issues


def simulate(data, days, fx, events, basket, monthly, income, scale):
    shares = {s: 0 for s in basket}
    start, end = days[0], days[-1]
    initial = 10000 / fx[start]
    cash = initial / (1 + 0.0002) - max(2, initial * 0.00002) if basket else 0
    costs = [(initial - cash) * fx[start] if basket else 0, 0.0, 0.0]
    due = defaultdict(float)
    trades = []
    history = []
    buys = {}
    drawdown = 0
    high = 10000
    for i, d in enumerate(days):
        prev = days[i - 1] if i else d
        for pay in list(due):
            if pay < d:
                cash += due.pop(pay)
        for s in basket:
            shares[s] *= data[s][d]["split"]
            event = events[s].get(d)
            if income and event:
                due[event["pay"]] += shares[s] * event["amount"]
        if basket and (i == 1 or (i > 1 and monthly and d[:7] != prev[:7])):
            marks = {s: data[s][prev]["mark"] / data[s][d]["split"] for s in basket}
            budget = (cash + sum(shares[s] * marks[s] for s in basket)) / len(basket)
            for s in basket:
                difference = math.floor(budget / marks[s]) - shares[s]
                if difference:
                    when = i if difference < 0 or i == 1 else i + 3
                    buys.setdefault(when, []).append((s, difference, prev))
        for s, q, signal in buys.pop(i, []):
            assert signal < d
            assert not any(
                data[s][j]["split"] != 1
                for j in days[max(0, i - 2) : i + 1]
                if j > signal and j != days[days.index(signal) + 1]
            )
            ref = data[s][d]["opening"]
            sign = 1 if q > 0 else -1
            price = (math.ceil if q > 0 else math.floor)(
                ref * (1 + sign * scale * 0.0003) * 100
            ) / 100
            charge = fee(q, price)
            ok = q * price + charge <= cash
            trades.append(
                [
                    signal,
                    d,
                    s,
                    q,
                    ref,
                    price,
                    charge if ok else 0,
                    "filled" if ok else "insufficient settled cash",
                ]
            )
            if not ok:
                continue
            cash -= q * price + charge
            shares[s] += q
            costs[1] += charge * fx[d]
            costs[2] += q * (price - ref) * fx[d]
            assert min(shares.values()) >= 0 and cash >= 0
        equity = (
            (
                cash
                + sum(due.values())
                + sum(n * data[s][d]["mark"] for s, n in shares.items())
            )
            * fx[d]
            if basket
            else 10000
        )
        high = max(high, equity)
        drawdown = max(drawdown, 1 - equity / high)
        history.append(
            [d, equity, cash, sum(due.values()), sum(n > 0 for n in shares.values())]
        )
    years = (date.fromisoformat(end) - date.fromisoformat(start)).days / 365.2425
    return (
        dict(
            final=round(equity, 2),
            net=equity / 10000 - 1,
            cagr=(equity / 10000) ** (1 / years) - 1,
            drawdown=drawdown,
            costs=round(sum(costs), 2),
            breakdown=list(map(lambda x: round(x, 2), costs)),
            orders=sum(t[-1] == "filled" for t in trades),
            rejected=sum(t[-1] != "filled" for t in trades),
            held=history[-1][-1],
            receivable=round(history[-1][3] * fx[end], 2),
        ),
        history,
        trades,
    )


def main():
    if not __debug__:
        raise RuntimeError("Assertions required")
    data, days, fx, events, issues = read_inputs()
    staging = tempfile.TemporaryDirectory(dir=root)
    temp = Path(staging.name)

    def write(name, header, rows):
        with (temp / (name + ".csv")).open("w", newline="") as f:
            w = csv.writer(f)
            w.writerow(header)
            w.writerows(rows)

    def panel(gross):
        for s in tickers:
            index = 100
            for i, d in enumerate(days):
                r = data[s][d]
                div = (
                    events[s].get(d, {}).get("amount", 0) / r["factor"] if gross else 0
                )
                ret = (
                    (r["close"] + div) / data[s][days[i - 1]]["close"] - 1
                    if i
                    else None
                )
                if i:
                    index *= 1 + ret
                yield [d, s, r["close"], div, ret, index, fx[d], r["factor"]]

    for gross in [False, True]:
        write(
            "gross-return" if gross else "price-return",
            [
                "date",
                "ticker",
                "split_adjusted_close",
                "included_adjusted_cash",
                "usd_return",
                "usd_index",
                "dkk_per_usd",
                "factor",
            ],
            panel(gross),
        )
    write(
        "events",
        ["symbol", "ex", "pay", "amount_as_paid"],
        ([s, d, e["pay"], e["amount"]] for s in tickers for d, e in events[s].items()),
    )
    results = []
    for name, basket in [
        ("DKK cash", []),
        ("SPY", ["SPY"]),
        ("QQQ", ["QQQ"]),
        ("Equal target", tickers),
        ("Monthly mix", ["SPY", "EFA", "TLT", "GLD", "DBC"]),
    ]:
        rec = {"name": name}
        for label, income, scale in [
            ("price", False, 1),
            ("gross", True, 1),
            ("stress", True, 2),
        ]:
            summary, nav, orders = simulate(
                data, days, fx, events, basket, name == "Monthly mix", income, scale
            )
            rec[label] = summary
            write(
                name + "-" + label,
                ["date", "dkk", "cash_usd", "receivable_usd", "holdings"],
                nav,
            )
            write(
                name + "-" + label + "-orders",
                [
                    "decision",
                    "execution",
                    "symbol",
                    "shares",
                    "open",
                    "fill",
                    "fee",
                    "state",
                ],
                orders,
            )
        results.append(rec)
        print(name, rec["price"]["final"], rec["gross"], rec["stress"]["final"])
    info = dict(
        version=version,
        protocol=protocol,
        start=start,
        end=end,
        sessions=len(days),
        events=650,
        results=results,
    )
    (temp / "summary.json").write_text(json.dumps(info, indent=2))
    manifest = dict(
        exceptions=issues,
        files={
            p.name: sha(p.read_bytes())
            for p in sorted(temp.iterdir())
            if p.name != "manifest.json"
        },
        sources={
            p.name: sha(p.read_bytes())
            for p in sorted(sources.iterdir())
            if p.suffix in (".ce", ".cmc", ".split", ".mf")
        },
    )
    (temp / "manifest.json").write_text(json.dumps(manifest, indent=2))
    key = sha((temp / "manifest.json").read_bytes())
    dest = root / key
    if not dest.exists():
        temp.rename(dest)
    staging.cleanup()
    assert sha((dest / "manifest.json").read_bytes()) == key
    for file, h in manifest["files"].items():
        assert sha((dest / file).read_bytes()) == h
    print(key)


if __name__ == "__main__":
    main()
