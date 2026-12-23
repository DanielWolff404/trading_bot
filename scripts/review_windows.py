"""Chronological audits only. No fitted model and no strategy evaluation."""

from review_portfolios import *


def window(days, year, h):
    assert isinstance(h, int) and h >= 1
    a = bisect_left(days, str(year) + "-01-01")
    b = bisect_left(days, min(str(year + 1) + "-01-01", "2026-04-06"))
    # Label at t matures at t+h. Leave a further h-session embargo.
    train = days[: a - 2 * h]
    assert a > 2 * h and train and a < b
    assert days[days.index(train[-1]) + h] < days[a - h] and days[b - 1] < "2026-04-06"
    return train[-1], days[a], days[b - 1], len(days[a:b])


def check():
    if not __debug__:
        raise RuntimeError("Assertions required")
    bars, days, fx = inputs()
    events = audit()
    for y in range(2021, 2027):
        for h in range(1, 253):
            window(days, y, h)
        print(y, window(days, y, 20))
    for s in U:
        # A discontinuity screen, not proof of action completeness.
        for d, ratio in SPLITS.get(s, {}).items():
            prev = days[days.index(d) - 1]
            assert D(".95") < bars[s][d][0] * ratio / bars[s][prev][1] < D("1.05")
        split_rows = rows_for_symbol(s)
        assert split_rows == SPLITS.get(s, {})
    # Prefix invariance across every benchmark and six year boundaries.
    for name in portfolios:
        full, trades, _, _ = replay(name, "gross", bars, days, fx, events)
        for year in range(2021, 2027):
            i = bisect_left(days, str(year) + "-01-01")
            prefix = days[:i]
            partial, orders, _, _ = replay(
                name,
                "gross",
                {s: {d: bars[s][d] for d in prefix} for s in portfolios[name]},
                prefix,
                {d: fx[d] for d in prefix},
                {k: v for k, v in events.items() if k[1] <= prefix[-1]},
            )
            assert (
                full[:i] == partial
                and [r for r in trades if r[1] <= prefix[-1]] == orders
            )
    print("30 NAV and order prefix checks passed")
    usd = D(10000) / fx[start] / D("1.0002") - 2
    print("Budget USD", usd / 15)
    print("Unfunded", [s for s in U if bars[s][start][1] > usd / 15])
    mincapital = (max(bars[s][start][1] for s in U) * 15 + 2) * fx[start] * D("1.0002")
    print("Sizing-only floor DKK", mincapital)
    # A theoretical index, no simulated fractional purchases.
    relative = []
    for s in U:
        growth = D(1)
        for a, b in zip(days, days[1:]):
            div = events.get((s, b), ("", D(0)))[1]
            growth *= (
                (bars[s][b][1] + div) * SPLITS.get(s, {}).get(b, 1) / bars[s][a][1]
            )
        relative.append(growth)
    print(
        "Unconstrained gross index, DKK",
        sum(relative) * 10000 * fx[end] / fx[start] / 15,
    )
    ref = "26fe86d3df2970db7c8bb288ce1cdcf6cf794ab64d9a882dcdb270b83669b046"
    blob = (run.parent / (ref + ".comparison.json")).read_bytes()
    assert hashbytes(blob) == ref
    annual = json.loads(blob, parse_float=D)
    assert len(annual) == 120
    flagged = set()
    for symbol, a, b, benchmark, spread in annual:
        gain = D(1)
        for i in range(days.index(a) + 1, days.index(b) + 1):
            t = days[i]
            gain *= (
                (bars[symbol][t][1] + events.get((symbol, t), ("", D(0)))[1])
                * SPLITS.get(symbol, {}).get(t, 1)
                / bars[symbol][days[i - 1]][1]
            )
        assert abs((gain - 1 - benchmark) * 10000 - spread) < D(".000051")
        if abs(spread) > 10:
            flagged.add((symbol, b[:4]))
    assert flagged == {("NVDA", "2019"), ("NVDA", "2020")}
    for y, vals in nvda(bars, days, events).items():
        assert abs(vals[-1]) <= 0.5
    print("120 annual comparisons reproduced, two precision diagnostics within 0.5 bp")
    print("All checks passed")


def rows_for_symbol(s):
    from review_evidence import rows, B

    p = B / "sources" / (s + ".split")
    assert "No stock splits on record" in p.read_text() or "Ex-Date" in p.read_text()
    out = {}
    for line in rows(p):
        tokens = line.split()
        if start <= tokens[0] <= end:
            assert tokens[2] == "-for-" and tokens[3] == "1"
            out[tokens[0]] = int(tokens[1])
    return out


if __name__ == "__main__":
    check()
