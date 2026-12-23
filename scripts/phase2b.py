"""Diagnostic audit of saved outcomes only. No strategy imports or signal generation."""

import csv, json, hashlib
from pathlib import Path
from collections import defaultdict, Counter
import numpy as np
from scipy.stats import norm
from review_portfolios import inputs, SPLITS, run, U

root = Path(".local/discovery")
out = Path(".local/phase2b")
out.mkdir(exist_ok=True)


def verify():
    for file in ["checksums", "freeze"]:
        for line in (root / (file + ".sha256")).read_text().splitlines():
            h, p = line.split("  ", 1)
            assert hashlib.sha256(Path(p).read_bytes()).hexdigest() == h


def read(path):
    with path.open() as f:
        yield from csv.DictReader(f)


def save(file, rows):
    with (out / file).open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=rows[0].keys())
        w.writeheader()
        w.writerows(rows)


def audit_stats(series):
    rows = list(read(root / "run/comparisons.csv"))
    assert len(rows) == 360
    diff = np.column_stack(
        [
            series[r["scenario"], r["strategy"]] - series[r["scenario"], r["control"]]
            for r in rows
        ]
    )
    n, m = diff.shape
    assert n == 1318
    mean = diff.mean(0)
    rng = np.random.default_rng(20261222)
    for length in (20, 10, 40):
        # Recompute resampling via direct block totals and sampled starts.
        full, tail = divmod(n, length)
        starts = rng.integers(n - length + 1, size=(10000, full + 1))
        windows = np.lib.stride_tricks.sliding_window_view(diff, length, axis=0)
        totals = windows.sum(axis=-1)
        samples = windows[starts[:, -1], :, :tail].sum(axis=-1)
        for j in range(full):
            samples += totals[starts[:, j]]
        samples /= n
        assert (
            np.max(
                abs(samples.mean(0) - [float(r["mean" + str(length)]) for r in rows])
            )
            < 1e-12
        )
        if length != 20:
            continue
        p = (np.count_nonzero(samples >= 2 * mean, axis=0) + 1) / 10001
        lower, upper, one = np.quantile(samples, [0.025, 0.975, 0.05], axis=0)
        se = samples.std(0, ddof=1)
        adj = np.array(
            [
                min(1, max(v * np.count_nonzero(p >= v) for v in set(p[p <= x])))
                for x in p
            ]
        )
        assert np.max(abs(p - [float(r["raw_p"]) for r in rows])) < 1e-12
        assert np.max(abs(one - [float(r["lower95_daily"]) for r in rows])) < 1e-12
        assert np.max(abs(adj - [float(r["holm"]) for r in rows])) < 1e-12
        for i, r in enumerate(rows):
            r.update(
                mean_bp=mean[i] * 1e4,
                ci_low_bp=lower[i] * 1e4,
                ci_high_bp=upper[i] * 1e4,
                se_bp=se[i] * 1e4,
                annual_information_ratio=mean[i]
                / diff[:, i].std(ddof=1)
                * np.sqrt(252),
                edge_bias_bp=(samples[:, i].mean() - mean[i]) * 1e4,
            )
            for label, alpha in [("single", 0.05), ("first", 0.05 / m)]:
                z = norm.isf(alpha)
                r[label + "_power_2pp"] = norm.sf(z - 0.02 / 252 / se[i])
                r[label + "_mde80_bp"] = (z + norm.ppf(0.8)) * se[i] * 1e4
    save("statistics.csv", rows)
    print(
        "raw",
        p.min(),
        p.max(),
        (p < 0.05).sum(),
        "holm",
        np.unique(adj),
        "max edge bp",
        max(abs(float(x["edge_bias_bp"])) for x in rows),
    )
    for r in rows:
        if (
            r["scenario"] == mode
            and r["control"] == "Monthly mix"
            and r["strategy"] in focus
        ):
            print(
                r["strategy"],
                *[
                    round(float(r[k]), 5)
                    for k in [
                        "raw_p",
                        "mean_bp",
                        "ci_low_bp",
                        "ci_high_bp",
                        "se_bp",
                        "annual_information_ratio",
                        "single_power_2pp",
                        "first_power_2pp",
                        "single_mde80_bp",
                        "first_mde80_bp",
                    ]
                ]
            )


mode = "fixed-gross-base"
focus = ["momentum", "rotation", "relative"]
if __name__ == "__main__":
    if not __debug__: raise RuntimeError("Enable assertions")
    verify()
    daily = defaultdict(list)
    for r in read(root / "run/daily.csv"):
        if r["date"] <= "2026-04-02":
            daily[r["scenario"], r["portfolio"]].append(r)
    assert len(daily) == 112
    returns = {}
    for key, rs in daily.items():
        values = np.array([10000.0] + [float(x["nav_dkk"]) for x in rs[1:]])
        returns[key] = values[1:] / values[:-1] - 1
    audit_stats(returns)
    bars, calendar, fx = inputs()
    events = {
        (x["symbol"], x["ex"]): float(x["amount_as_paid"])
        for x in read(run / "events.csv")
    }
    orders = defaultdict(list)
    for r in read(root / "run/transactions.csv"):
        if (
            r["scenario"] == mode
            and r["status"] == "filled"
            and r["execution"] <= "2026-04-02"
        ):
            orders[r["portfolio"], r["execution"]].append(r)
    days = [r["date"] for r in daily[mode, "SPY"]]
    assert (
        days
        == calendar[calendar.index("2020-12-31") : calendar.index("2026-04-02") + 1]
    )
    paths = {}
    totals = []
    counts = []
    for (m, name), ledger in daily.items():
        if m != mode:
            continue
        assert [r["date"] for r in ledger] == days
        q = Counter()
        held = 0
        episodes = 0
        trips = Counter()
        path = []
        for i, r in enumerate(ledger):
            d = days[i]
            prev = days[i - 1] if i else d
            nav = float(r["nav_dkk"])
            before = float(ledger[i - 1]["nav_dkk"]) if i else 10000.0
            x = float(fx[d])
            y = float(fx[prev])
            currency = before * (x / y - 1) if name != "DKK cash" else 0
            exposure = income = fees = slip = 0.0
            funding = nav - before if not i else 0
            spyopen, spyclose = map(float, bars["SPY"][d])
            index = spyclose / float(bars["SPY"][prev][1]) - 1
            gains = Counter()
            for s in list(q):
                prior = q[s] * float(bars[s][prev][1])
                q[s] *= SPLITS.get(s, {}).get(d, 1)
                gains[s] += (q[s] * float(bars[s][d][1]) - prior) * x
                exposure += prior * index * x
                income += q[s] * events.get((s, d), 0) * x
            for order in orders[name, d]:
                s = order["symbol"]
                n = int(order["signed_requested"])
                op = float(order["open"])
                assert op == float(bars[s][d][0])
                q[s] += n
                assert q[s] == int(order["holding_after"])
                if not q[s]:
                    trips[d[:4]] += 1
                gains[s] += n * (float(bars[s][d][1]) - op) * x
                exposure += n * op * (spyclose / spyopen - 1) * x
                fees -= float(order["fee_usd"]) * x
                slip -= n * (float(order["proxy"]) - op) * x
            positions = sum(v > 0 for v in q.values())
            assert positions == int(r["positions"])
            if held and not positions:
                episodes += 1
            held = positions
            allocation = sum(gains.values()) - exposure
            pnl = nav - before
            assert (
                abs(
                    pnl
                    - exposure
                    - allocation
                    - currency
                    - income
                    - fees
                    - slip
                    - funding
                )
                < 1e-7
            ), (d, name)
            path.append(
                dict(
                    pnl=pnl,
                    market=exposure,
                    allocation=allocation,
                    fx=currency,
                    income=income,
                    fees=fees,
                    execution=slip,
                    funding=funding,
                    **{s: gains[s] for s in U}
                )
            )
        paths[name] = path
        counts.append(
            dict(
                name=name,
                trips=sum(trips.values()),
                episodes=episodes,
                **{str(year): trips[str(year)] for year in range(2021, 2027)}
            )
        )
    save("activity.csv", counts)
    bench = "Monthly mix"
    for name, path in paths.items():
        v = np.array([10000.0] + [float(r["nav_dkk"]) for r in daily[mode, name][1:]])
        trough = int(np.argmax(1 - v / np.maximum.accumulate(v)))
        peak = int(np.argmax(v[: trough + 1]))
        periods = {
            "total": (0, len(days)),
            "drawdown": (peak + 1 if peak else 0, trough + 1),
        }
        for yr in range(2021, 2027):
            idx = [i for i, d in enumerate(days) if d.startswith(str(yr))]
            periods[str(yr)] = (min(idx) if yr > 2021 else 0, max(idx) + 1)
        for label, (a, b) in periods.items():
            for relative in (False, True):
                pieces = {
                    k: sum(
                        path[i][k] - (paths[bench][i][k] if relative else 0)
                        for i in range(a, b)
                    )
                    for k in path[0]
                }
                totals.append(
                    dict(
                        name=name,
                        period=label,
                        vs_mix=relative,
                        start=days[max(a - 1, 0)],
                        end=days[b - 1],
                        **pieces
                    )
                )
                if name in focus and label in ("total", "drawdown"):
                    print(
                        name,
                        label,
                        relative,
                        days[max(a - 1, 0)],
                        days[b - 1],
                        *[round(v) for v in list(pieces.values())[:8]],
                        sorted(
                            [(s, round(pieces[s])) for s in U],
                            key=lambda t: t[1],
                            reverse=label == "total",
                        )[:3]
                    )
    save("attribution.csv", totals)
    verify()
