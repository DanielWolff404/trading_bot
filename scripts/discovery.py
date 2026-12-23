"""Offline Phase 2. Run with the local quant environment, assertions enabled."""

from pathlib import Path
from decimal import Decimal as D
from datetime import date
from collections import defaultdict, Counter
from bisect import bisect_right
from itertools import product
import csv, json, hashlib, os
import numpy as np
import review_portfolios as p
from review_evidence import run, factor, SPLITS
from phase1c import verify

root = Path(".local/discovery")
U = p.U
rules = {
    line.split("|")[1].strip(): line.split("|")[3].strip()
    for line in Path("docs/discovery-freeze.md").read_text().splitlines()
    if line.startswith("| ") and not line.startswith("| ID")
}
controls = list(p.portfolios)
modes = [
    "-".join(x)
    for x in product(["fixed", "tiered"], ["gross", "price"], ["base", "stress"])
]


def signals(c):
    def ret(n):
        return c[-1] / c[-1 - n] - 1

    def slots(score, k, ok=True):
        a = np.zeros(len(U))
        idx = np.argsort(-score, kind="stable")
        a[idx[:k]] = 1 / k
        return a * ok

    r = ret(126)
    mom = c[-22] / c[-253] - 1
    above = c[-1] > c[-200:].mean(0)
    sd = np.std(c[-63:] / c[-64:-1] - 1, axis=0, ddof=1)
    inv = np.divide(1, sd, out=np.zeros_like(sd), where=sd > 0)
    rotation = np.zeros(len(U))
    group = np.array(
        [
            1 if s in ("SHY", "TLT", "LQD") else 2 if s in ("GLD", "VNQ", "DBC") else 0
            for s in U
        ]
    )
    for g in range(3):
        j = np.argmax(np.where(group == g, r, -np.inf))
        if r[j] > 0:
            rotation[j] = 1 / 3
    return dict(
        momentum=slots(mom, 3, mom > 0),
        rotation=rotation,
        relative=slots(r, 3),
        weekly=slots(r, 3),
        trend=(ret(252) > 0) / 15,
        average=above / 15,
        volatility=inv / inv.sum() if inv.sum() else inv,
        swing=slots(np.where(above, -ret(5), -np.inf), 3, above & (ret(5) < 0)),
        reversal=slots(-ret(5), 3, ret(5) < 0),
    )


def schedule(bars, days):
    c = np.array([[float(bars[s][d][1] / factor(s, d)) for s in U] for d in days])
    plans = {k: {} for k in rules}
    for i in range(days.index("2020-12-31"), len(days) - 1):
        d, nextday = days[i : i + 2]
        month = d[:7] != nextday[:7]
        week = (
            date.fromisoformat(d).isocalendar()[:2]
            != date.fromisoformat(nextday).isocalendar()[:2]
        )
        if not (month or week):
            continue
        for k, w in signals(c[: i + 1]).items():
            assert w.min() >= 0 and w.sum() <= 1 + 1e-12
            if week if k in ("weekly", "swing", "reversal") else month:
                plans[k][d] = {s: D(str(x)) for s, x in zip(U, w)}
    return plans


def replay(name, mode, bars, days, fx, events, plans):
    names = p.portfolios.get(name, U)
    usd = D(10000) / fx[days[0]] if names else D(0)
    cash = usd / D("1.0002") - 2 if names else D(0)
    costs = (usd - cash) * fx[days[0]]
    q = dict.fromkeys(names, 0)
    release, settle = defaultdict(D), defaultdict(D)
    due = defaultdict(list)
    pending = recv = D(0)
    last = -1
    log = []
    nav = []
    for i, d in enumerate(days):
        cash += release[i] + settle[i]
        recv -= release[i]
        pending -= settle[i]
        for s in names:
            q[s] *= SPLITS.get(s, {}).get(d, 1)
            if (s, d) in events and "-gross-" in mode:
                pay, amt = events[s, d]
                recv += q[s] * amt
                release[bisect_right(days, pay)] += q[s] * amt
        traded = D(0)
        trips = 0
        for origin, s, n in due[i]:
            assert origin < d
            for x, ratio in SPLITS.get(s, {}).items():
                if origin < x <= d:
                    n *= ratio
            o = bars[s][d][0]
            fill, fee = p.execution(
                n, o, mode.startswith("tiered"), mode.endswith("stress"), True
            )
            net = n * fill + fee
            ok = net <= cash
            if ok:
                if n > 0:
                    cash -= net
                else:
                    pending -= net
                    settle[i + (2 if d < "2024-05-28" else 1)] -= net
                q[s] += n
                trips += int(q[s] == 0)
                traded += abs(n * fill) * fx[d]
                costs += (fee + n * (fill - o)) * fx[d]
            log.append(
                [
                    origin,
                    d,
                    s,
                    n,
                    o,
                    fill,
                    fee if ok else 0,
                    fx[d],
                    q[s],
                    cash,
                    "filled" if ok else "insufficient settled cash",
                ]
            )
        assert min(cash, pending, recv) >= 0 and all(
            isinstance(v, int) and v >= 0 for v in q.values()
        )
        value = cash + pending + sum(q[s] * bars[s][d][1] for s in names)
        wealth = (value + recv) * fx[d] if names else D(10000)
        nav.append(
            [
                d,
                wealth,
                cash,
                pending,
                recv,
                costs,
                traded,
                trips,
                sum(v > 0 for v in q.values()),
            ]
        )
        if not names or last > i:
            continue
        if name in rules:
            w = plans[name].get(d)
            if w is None:
                continue
        elif i == 0 or (
            name == "Monthly mix" and i + 1 < len(days) and d[:7] != days[i + 1][:7]
        ):
            w = None
        else:
            continue
        for s in names:
            allocation = value * w[s] if w else value / len(names)
            n = int(allocation / bars[s][d][1]) - q[s]
            if n:
                j = i + (4 if i and n > 0 else 1)
                due[j].append((d, s, n))
                last = max(last, j)
    return nav, log


def holm(ps):
    order = np.argsort(ps)
    result = np.empty(len(ps))
    result[order] = np.minimum(
        1, np.maximum.accumulate(np.array(ps)[order] * np.arange(len(ps), 0, -1))
    )
    return result


def inference(diff):
    rng = np.random.default_rng(20261222)
    n = len(diff)
    avg = diff.mean(0)
    sums = np.vstack((np.zeros(diff.shape[1]), diff.cumsum(0)))
    ans = {}
    for b in [20, 10, 40]:
        k, rem = divmod(n, b)
        starts = rng.integers(0, n - b + 1, size=(10000, k + bool(rem)))
        weights = np.zeros((10000, n - b + 1))
        np.add.at(weights, (np.arange(10000)[:, None], starts[:, :k]), 1)
        sample = weights @ (sums[b:] - sums[:-b])
        if rem:
            j = starts[:, -1]
            sample += sums[j + rem] - sums[j]
        sample /= n
        ans["mean" + str(b)] = sample.mean(0)
        if b == 20:
            ans["lower"] = np.quantile(sample, 0.05, axis=0)
            ans["p"] = (1 + (sample - avg >= avg).sum(0)) / 10001
            ans["holm"] = holm(ans["p"])
    return [{k: float(v[i]) for k, v in ans.items()} for i in range(len(avg))]


def stats(nav, n):
    a = np.array([float(x[1]) for x in nav])
    v = np.r_[10000, a[1 : n + 1]]
    r = v[1:] / v[:-1] - 1
    held = np.array([x[8] > 0 for x in nav[: n + 1]])
    years = []
    counts = []
    for y in range(2021, 2027):
        indices = [i for i in range(1, n + 1) if nav[i][0].startswith(str(y))]
        years.append(v[indices[-1]] / v[indices[0] - 1] - 1)
        counts.append(sum(nav[j][7] for j in indices))
    elapsed = (date.fromisoformat(nav[n][0]) - date.fromisoformat(nav[0][0])).days
    return (
        dict(
            net=v[-1] / 10000 - 1,
            cagr=(v[-1] / 10000) ** (365.25 / elapsed) - 1,
            dd=float(max(1 - v / np.maximum.accumulate(v))),
            sharpe=r.mean() / r.std(ddof=1) * np.sqrt(252) if r.std() else 0,
            trips=sum(counts),
            episodes=int(sum(held[:-1] & ~held[1:])),
            annual=years,
            counts=counts,
            cost=float(nav[n][5]),
            turnover=float(sum(row[6] for row in nav[: n + 1])) / v[1:].mean(),
            diagnostic=a[-1] / a[n] - 1,
            curve=[round(x, 2) for x in v[::5]] + [round(v[-1], 2)],
            violations=0,
        ),
        r,
    )


def assess(row, base, stress, stress_base, n):
    test = row["tests"]["Monthly mix"]
    checks = dict(
        trips=row["trips"] >= 100,
        annualTrips=min(row["counts"][:5]) >= 20,
        episodes=row["episodes"] >= 50,
        sessions=n >= 1000,
        sharpe=row["sharpe"] >= 0.75,
        drawdown=row["dd"] <= 0.15,
        cagr=row["cagr"] >= max(0, base["cagr"]) + 0.02,
        years=sum(a > b for a, b in zip(row["annual"][:5], base["annual"])) >= 4,
        stress=stress["net"] > stress_base["net"],
        lower=test["lower"] > 0,
        holm=test["holm"] < 0.05,
        direction=min(test["mean10"], test["mean40"]) > 0,
        risk=row["violations"] == 0,
    )
    failed = [k for k, v in checks.items() if not v]
    status = (
        "Inconclusive"
        if not all(list(checks.values())[:4])
        else "Rejected" if failed else "Accepted"
    )
    return dict(status=status, failed=failed)


def main():
    if not __debug__:
        raise RuntimeError("Assertions required")
    for path in [
        root / "freeze.sha256",
        Path(".local/phase1b/checksums.sha256"),
        Path(".local/phase1c/checksums.sha256"),
    ]:
        verify(path)
    assert (
        len(rules) == 9
        and hashlib.sha256(Path("docs/discovery-freeze.md").read_bytes()).hexdigest()
        == "d0fa4287841a4dbdbc29ef244559249a0299fdae6ada2dc1b33bbe8c4ce97637"
    )
    bars, all_days, fx = p.inputs()
    events = {
        (s, x): (pay, D(a))
        for s, x, pay, a in list(csv.reader((run / "events.csv").open()))[1:]
    }
    assert len(events) == 650
    plans = schedule(bars, all_days)
    days = all_days[all_days.index("2020-12-31") :]
    n = days.index("2026-04-02")
    assert n == 1318 and days[n + 1] == "2026-04-06"
    out = root / "run"
    out.mkdir(exist_ok=True)
    if (out / "results.json").exists():
        raise RuntimeError(
            "Completed study preserved. Reproduce in a separate directory."
        )
    data = {}
    returns = {}
    with (out / "transactions.csv").open("w", newline="") as f, (
        out / "daily.csv"
    ).open("w", newline="") as g:
        orders = csv.writer(f)
        ledger = csv.writer(g)
        orders.writerow(
            "scenario portfolio signal execution symbol signed_requested open proxy fee_usd dkk_per_usd holding_after settled_usd status".split()
        )
        ledger.writerow(
            "scenario portfolio date nav_dkk settled_usd unsettled_usd receivable_usd cumulative_cost_dkk traded_dkk completed_trips positions".split()
        )
        for mode in modes:
            data[mode] = {}
            for name in controls + list(rules):
                nav, log = replay(name, mode, bars, days, fx, events, plans)
                orders.writerows([mode, name] + row for row in log)
                ledger.writerows([mode, name] + row for row in nav)
                data[mode][name], returns[mode, name] = stats(nav, n)
            print(mode, "complete", flush=True)
    with Path(".local/phase1c/economics.csv").open() as f:
        for row in csv.DictReader(f):
            if row["start"] != days[0]:
                continue
            mode = (
                row["mode"]
                + ("-gross" if row["income"] == "True" else "-price")
                + "-stress"
            )
            m = data[mode][row["name"]]
            assert (
                abs(10000 * (1 + m["net"]) - float(row["terminal_dkk"])) < 0.0051
                and abs(m["cost"] - float(row["costs_dkk"])) < 0.0051
            )
    keys = list(product(modes, rules, controls))
    diff = np.column_stack([returns[m, s] - returns[m, b] for m, s, b in keys])
    for (m, s, b), t in zip(keys, inference(diff)):
        data[m][s].setdefault("tests", {})[b] = t
    base, stress = data[modes[0]], data[modes[1]]
    decisions = {
        s: assess(base[s], base["Monthly mix"], stress[s], stress["Monthly mix"], n)
        for s in rules
    }
    report = dict(
        rules=rules,
        controls=controls,
        results=data,
        decisions=decisions,
        sessions=n,
        comparisons=len(keys),
        dates=days[: n + 1 : 5] + [days[n]],
    )
    (out / "results.json").write_text(json.dumps(report, allow_nan=False))
    print(Counter(x["status"] for x in decisions.values()))


if __name__ == "__main__":
    main()
