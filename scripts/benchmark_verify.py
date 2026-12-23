"""Cross-check full calendar years only, plus full-panel ledger identities."""

import csv, json, re, sys
from collections import defaultdict
from benchmark_phase1 import root, sources, sha, version, protocol, tickers, read_inputs


def verify(key):
    assert re.fullmatch("[a-f0-9]{64}", key)
    path = root / key
    raw = (path / "manifest.json").read_bytes()
    assert sha(raw) == key
    manifest = json.loads(raw)
    for f, h in manifest["files"].items():
        assert sha((path / f).read_bytes()) == h
    for f, h in manifest["sources"].items():
        assert sha((sources / f).read_bytes()) == h
    info = json.loads((path / "summary.json").read_text())
    assert info["version"] == version and info["protocol"] == protocol

    def rows(name):
        with (path / (name + ".csv")).open() as f:
            return list(csv.DictReader(f))

    data, days, fx, events, _ = read_inputs()
    observed = {}
    for label in ("price", "gross"):
        panel = rows(label + "-return")
        assert len(panel) == 35370
        lookup = {(r["ticker"], r["date"]): r for r in panel}
        for t in tickers:
            index = 100
            for i, d in enumerate(days):
                r = lookup[t, d]
                if i:
                    cur = data[t][d]
                    prev = data[t][days[i - 1]]
                    cash = (
                        events[t].get(d, {}).get("amount", 0) if label == "gross" else 0
                    )
                    index *= cur["split"] * (cur["mark"] + cash) / prev["mark"]
                assert abs(float(r["usd_index"]) - index) < 1e-7
                if label == "gross":
                    observed[t, d] = index
    for p in info["results"]:
        for label in ["gross", "price", "stress"]:
            file = p["name"] + "-" + label
            nav = rows(file)
            assert [r["date"] for r in nav] == days and round(
                float(nav[-1]["dkk"]), 2
            ) == p[label]["final"]
            trades = defaultdict(list)
            for r in rows(file + "-orders"):
                assert r["decision"] < r["execution"]
                if r["state"] == "filled":
                    trades[r["execution"]].append(r)
            shares = defaultdict(int)
            income = 0
            wallet = float(nav[0]["cash_usd"])
            for row in nav:
                d = row["date"]
                for s in shares:
                    shares[s] *= data[s][d]["split"]
                    if label != "price":
                        income += shares[s] * events[s].get(d, {}).get("amount", 0)
                for r in trades[d]:
                    s = r["symbol"]
                    n = int(r["shares"])
                    assert (float(r["fill"]) - data[s][d]["opening"]) * n > 0
                    wallet -= n * float(r["fill"]) + float(r["fee"])
                    shares[s] += n
                    assert shares[s] >= 0
                assert float(row["cash_usd"]) >= 0
                assert (
                    abs(
                        wallet
                        + income
                        - float(row["cash_usd"])
                        - float(row["receivable_usd"])
                    )
                    < 1e-6
                )
                total = (
                    10000
                    if p["name"] == "DKK cash"
                    else (
                        wallet
                        + income
                        + sum(n * data[s][d]["mark"] for s, n in shares.items())
                    )
                    * fx[d]
                )
                assert abs(total - float(row["dkk"])) < 1e-6
    comparison = []
    for t in tickers:
        page = (
            sources / (t + ".tr")
            if (sources / (t + ".tr")).exists()
            else sources / "rest.tr"
        ).read_text()
        matches = re.findall(
            r'data-js-href="/n/'
            + t
            + r'\?start=(\d{4}-12-\d\d)&amp;end=(201[89]-12-\d\d|202[0-5]-12-\d\d)"[^>]*><span[^>]*>([^%<]+)%',
            page,
        )
        assert len(matches) == 8, (t, len(matches))
        for a, b, v in matches:
            assert a in days and b in days
            ref = float(v.replace("−", "-")) / 100
            diff = (observed[t, b] / observed[t, a] - 1 - ref) * 10000
            comparison.append((t, a, b, ref, round(diff, 4)))
    flags = [x for x in comparison if abs(x[-1]) > 10]
    print(
        "Annual checks",
        len(comparison),
        "flags",
        len(flags),
        "max bp",
        max(abs(x[-1]) for x in comparison),
    )
    print(flags[:15])
    artifact = json.dumps(comparison).encode()
    (root / (sha(artifact) + ".comparison.json")).write_bytes(artifact)
    print(sha(artifact))


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    verify(sys.argv[1])
