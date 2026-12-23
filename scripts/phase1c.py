"""Bounded development-only audit. Read frozen inputs and emit a separate report."""

import html
from unittest.mock import patch
import csv, json, hashlib, tempfile
from collections import Counter, defaultdict
from decimal import Decimal as D
from pathlib import Path
import review_evidence as e
import review_portfolios as p
from review_windows import rows_for_symbol

out = Path(".local/phase1c")


def verify(path):
    for line in path.read_text().splitlines():
        digest, name = line.split("  ", 1)
        assert hashlib.sha256(Path(name).read_bytes()).hexdigest() == digest, name


def corroborate(records):
    result = []
    for s in "IWM EFA EEM TLT SHY LQD MSFT".split():
        ce = {}
        for line in e.rows(e.B / "sources" / (s + ".ce")):
            a = line.split()
            if len(a) == 6 and a[1] == "$" and e.start <= a[0] <= e.end:
                assert a[0] not in ce
                ce[a[0]] = (a[5], a[4], D(a[2]))
        amounts = defaultdict(list)
        if s != "MSFT":
            issuer = e.H / "audit" / (("shy" if s == "SHY" else s) + ".html")
            cols = {
                z["name"]: z["value"]
                for z in json.JSONDecoder().raw_decode(
                    html.unescape(issuer.read_text()).split(
                        '"distributionTableData":', 1
                    )[1]
                )[0]
            }
            record = {
                e.date(str(x)): e.date(str(r))
                for x, r in zip(cols["exDate"], cols["recordDate"])
                if 20170803 <= x <= 20261218
            }
            f = out / "raw" / (s + ".html")
            assert "(" + s + ")" in f.read_text()
            for line in e.rows(f)[1:]:
                a = line.split()
                if len(a) == 5 and a[-1] == "USD" and e.start <= a[2] <= e.end:
                    amounts[a[1]].append((a[2], D(a[3])))
        for sym, x, pay, amt, n, src in records:
            if s != sym or n != 1 or src[0][2] not in ["iShares", "Microsoft"]:
                continue
            cp, rec, ca = ce.get(x, ("", "", D(0)))
            group = amounts.get(pay, [])
            cm = sum((a for _, a in group), D(0))
            cr = sorted(set(r for r, _ in group))
            ce_ok = cp == pay and abs(ca - D(amt)) <= D(".0005")
            cm_ok = bool(group) and abs(cm - D(amt)) <= D(".00005") * len(group)
            if s != "MSFT":
                assert cr == [record[x]] and rec == record[x]
            result.append(
                [
                    s,
                    x,
                    pay,
                    amt,
                    cp,
                    rec,
                    ca,
                    ce_ok,
                    " ".join(cr),
                    cm if group else "",
                    cm_ok,
                    rec in cr,
                ]
            )
    assert len(result) == 334
    with (out / "distribution-review.csv").open("w", newline="") as f:
        w = csv.writer(f)
        w.writerow(
            "symbol ex pay issuer ce_pay ce_record ce_amount ce_match cmc_record cmc_sum cmc_match record_agreement".split()
        )
        w.writerows(result)
    print(Counter((a[0], a[7], a[10], a[11]) for a in result))
    for a in result:
        if not a[7] or (a[0] != "MSFT" and not a[10]):
            print(a)


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    verify(e.R / "checksums.sha256")
    verify(e.B / "protocol.sha256")
    original = json.loads((e.R / "event-checks.json").read_text())
    with tempfile.TemporaryDirectory() as tmp:
        frozen = e.R
        try:
            e.R = Path(tmp)
            events = e.audit()
            assert json.loads((e.R / "event-checks.json").read_text()) == original
        finally:
            e.R = frozen
    corroborate(original["rows"])
    bars, days, fx = p.inputs()
    for s in p.U:
        assert rows_for_symbol(s) == e.SPLITS.get(s, {})
    original_execution = p.execution

    def adverse(n, o, tiered, stress, taf):
        return original_execution(n, o, tiered, True, True)

    def cash_check(nav, orders, income):
        trades = defaultdict(list)
        for signal, d, s, n, o, fill, fee, state in orders:
            assert signal < d and bars[s][d][0] == o
            if state == "filled":
                trades[d].append((s, n, fill, fee))
        release = defaultdict(D)
        pending = D(0)
        positions = defaultdict(int)
        cash = nav[0][2]
        dates = [row[0] for row in nav]
        assert not trades[dates[0]]
        for i, (d, wealth, book, recv, count, available, unsettled) in enumerate(nav):
            cash += release[i]
            pending -= release[i]
            for s in positions:
                positions[s] *= e.SPLITS.get(s, {}).get(d, 1)
                if income and (s, d) in events:
                    pay, a = events[s, d]
                    amt = a * positions[s]
                    pending += amt
                    release[p.bisect_right(dates, pay)] += amt
            for s, n, fill, fee in trades[d]:
                cash -= n * fill + fee
                positions[s] += n
            assert (
                cash == book == available + unsettled
                and available >= 0
                and recv == pending >= 0
            )
            assert sum(v > 0 for v in positions.values()) == count

    first = days.index("2020-12-31")
    primary = days[first : days.index("2026-04-02") + 1]
    assert len(primary) == 1319 and primary[1] == "2021-01-04"
    with (out / "economics.csv").open("w", newline="") as f:
        w = csv.writer(f)
        w.writerow(
            "start first_open end name mode income opening_sleeves cash_pct terminal_dkk costs_dkk orders".split()
        )
        for dates in [days, primary]:
            for name in p.portfolios:
                for mode in (
                    ["registered", "fixed", "tiered"]
                    if dates == days
                    else ["fixed", "tiered"]
                ):
                    for income in [False, True]:
                        kind = (
                            ("gross" if income else "price")
                            if mode == "registered"
                            else mode + "-taf"
                        )
                        with patch.object(p, "start", dates[0]), patch.object(
                            p,
                            "execution",
                            original_execution if mode == "registered" else adverse,
                        ):
                            nav, orders, cost, dd = p.replay(
                                name, kind, bars, dates, fx, events if income else {}
                            )
                        if mode == "registered":
                            p.match(name, kind, nav, orders, cost, dd)
                        if name != "DKK cash":
                            assert (
                                orders[0][:2] == dates[:2]
                                and nav[0][1]
                                == (D(10000) / fx[dates[0]] / D("1.0002") - 2)
                                * fx[dates[0]]
                            )
                        else:
                            assert not orders and all(row[1] == 10000 for row in nav)
                        cash_check(nav, orders, income)
                        pct = (
                            100 * nav[1][2] * fx[dates[1]] / nav[1][1]
                            if orders
                            else D(100)
                        )
                        w.writerow(
                            [
                                dates[0],
                                dates[1],
                                dates[-1],
                                name,
                                mode,
                                income,
                                nav[1][4],
                                round(pct, 2),
                                round(nav[-1][1], 2),
                                round(sum(cost), 2),
                                len(orders),
                            ]
                        )
    verify(e.R / "checksums.sha256")
    print("Phase 1C checks passed")
