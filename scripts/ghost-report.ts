// Reporting only for the immutable 79f2ab33 zero-fill run.
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  reviewDigest,
  bullish,
  pivots,
  sweep,
  confirm,
  sizeLong,
  experiment as e,
} from "../src/lib/research/ghost-v1";
import { synchronizedDays } from "../src/lib/research/ghost-data";
import type { Candle } from "../src/lib/ibkr/market-types";
const dir = ".local/ghost-v1/";
const snapshot = JSON.parse(readFileSync(dir + "SPY-20261218.json", "utf8"));
const digest = reviewDigest(snapshot);
assert.equal(
  digest,
  "79f2ab33c5fb232e2c73a6e34732e582503335c1e3bdd883aacb8c0c6b96f33c",
);
const file = readFileSync(dir + "79f2ab33.raw", "utf8");
const raw = JSON.parse(file.slice(file.indexOf("{")));
const days = synchronizedDays(snapshot, Date.now());
const stamp = (d: string) => d.replace(/(....)(..)(..)/, "$1-$2-$3");
const et = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/New_York",
  hour: "2-digit",
  minute: "2-digit",
});
const round = (x: number) => Math.round(x * 100) / 100;
const friction = (e.halfSpreadBps + e.slippageBps + e.fxBps) / 10000;
const buy = (x: number) => Math.ceil(x * (1 + friction) * 100) / 100;
const sell = (x: number) => Math.floor(x * (1 - friction) * 100) / 100;
const five: Candle[] = [],
  higher: Candle[] = [];
function segment(start: number, end: number, result: typeof raw.development) {
  const slice = days.slice(start, end);
  assert.equal(result.first, slice[0].refDate);
  assert.equal(result.last, slice.at(-1)!.refDate);
  assert.deepEqual(
    [
      result.trades.length,
      result.missed,
      result.netDKK,
      result.breaches,
      result.closedDrawdownDKK,
    ],
    [0, 0, 0, 0, 0],
  );
  const events: string[] = [];
  let signals = 0;
  for (const d of slice) {
    let setup: ReturnType<typeof sweep>;
    for (const [i, b] of d.five.entries()) {
      const t = Date.parse(b.time) + 300000;
      const when = stamp(d.refDate) + " " + et.format(t) + " ET";
      // Build higher bars only after observing three closes, without reading the forward aggregate.
      const prev = five.slice(-78);
      five.push(b);
      if (i % 3 === 2) {
        const a = five.slice(-3);
        const agg = {
          time: a[0].time,
          open: a[0].open,
          high: Math.max(...a.map((x) => x.high)),
          low: Math.min(...a.map((x) => x.low)),
          close: b.close,
          volume: a.reduce((v, x) => v + x.volume!, 0),
        };
        assert.deepEqual(agg, d.fifteen[Math.floor(i / 3)]);
        higher.push(agg);
      }
      assert(Date.parse(prev.at(-1)?.time ?? b.time) <= t - 300000);
      if (higher.length) assert(Date.parse(higher.at(-1)!.time) + 900000 <= t);
      if (i > 10 || !bullish(higher.slice(-52))) {
        if (setup)
          events.push(
            when + " · Cancelled — " + (i > 10 ? "entry cutoff" : "bias lost"),
          );
        setup = undefined;
        continue;
      }
      if (!setup) {
        setup = sweep(prev, b);
        if (setup)
          events.push(
            when +
              " · Reclaimed " +
              pivots(prev, "low", true).at(-1) +
              " after low " +
              b.low +
              ". Await close above " +
              setup.trigger +
              ".",
          );
        continue;
      }
      const status = confirm(setup, b);
      if (status === "wait") {
        setup.age++;
        continue;
      }
      if (status === "cancel")
        events.push(
          when +
            " · Cancelled — " +
            (b.low <= setup.low ? "sweep low retested" : "expired"),
        );
      else {
        signals++;
        const target = pivots(prev, "high", true)
          .filter((h) => h > b.high)
          .sort((a, b) => a - b)[0];
        const stop = Math.floor((setup.low - e.buffer) * 100 + 1e-8) / 100;
        assert.equal(sizeLong(10000, 10000, b.close, stop, target), undefined);
        const risk = round((buy(b.close) - sell(stop) + 2) * 7);
        const gain = round((sell(target) - buy(b.close) - 2) * 7);
        events.push(
          when +
            " · REJECTED · Close " +
            b.close +
            " above " +
            setup.trigger +
            " · stop " +
            stop +
            " · " +
            (!target
              ? "no untouched overhead target"
              : "target " +
                target +
                " · one-share net risk " +
                risk +
                " DKK, reward " +
                gain +
                " DKK · " +
                (risk > 50 ? "risk above 50 DKK" : "below 2:1 net minimum")),
        );
      }
      setup = undefined;
    }
  }
  assert.equal(signals, result.signals);
  assert.equal(signals, result.rejected);
  const entry = slice[0].five[0].open,
    exit = slice.at(-1)!.five.at(-1)!.close;
  const qty = Math.floor((e.capital / e.fx - 2 * e.commission) / buy(entry));
  const gross = round((exit - entry) * qty * e.fx);
  const commission = 2 * e.commission * e.fx;
  const turnover = (entry + exit) * qty * e.fx;
  const spread = round(turnover * 0.00005),
    slippage = round(turnover * 0.0001),
    conversion = slippage;
  let balance = 10000,
    peak = balance,
    dd = 0,
    ddPct = 0;
  const daily = slice.map((d, i) => {
    const price = d.five.at(-1)!.close;
    const prior = balance;
    balance = round(
      10000 +
        ((i === slice.length - 1 ? sell(price) : price) - buy(entry)) *
          qty *
          7 -
        (i === slice.length - 1 ? commission : commission / 2),
    );
    peak = Math.max(peak, balance);
    dd = Math.max(dd, peak - balance);
    ddPct = Math.max(ddPct, ((peak - balance) / peak) * 100);
    return {
      date: stamp(d.refDate),
      strategy: 10000,
      spy: balance,
      change: round(balance - prior),
      pct: (balance / prior - 1) * 100,
    };
  });
  const net = round(balance - 10000),
    cost = round(gross - net);
  const weekly: typeof daily = [];
  let week = "",
    base = 10000;
  for (const row of daily) {
    const day = new Date(row.date);
    day.setUTCDate(day.getUTCDate() - day.getUTCDay() + 1);
    const id = day.toISOString().slice(0, 10);
    if (id === week) weekly.pop();
    else base = weekly.at(-1)?.spy ?? 10000;
    weekly.push({
      ...row,
      change: round(row.spy - base),
      pct: (row.spy / base - 1) * 100,
    });
    week = id;
  }
  return {
    result,
    events,
    entry,
    exit,
    qty,
    gross,
    commission,
    spread,
    slippage,
    conversion,
    rounding: round(cost - commission - spread - slippage - conversion),
    cost,
    balance,
    net,
    dd: round(dd),
    ddPct: round(ddPct),
    daily,
    weekly,
  };
}
const dev = segment(0, 63, raw.development),
  oos = segment(63, 90, raw.outOfSample);
for (const s of [dev, oos])
  console.log({ ...s, daily: undefined, weekly: undefined, result: undefined });
type Part = typeof dev;
function table(headers: string[], rows: (string | number)[][]) {
  return (
    '<div class="scroll"><table><thead><tr>' +
    headers.map((h) => "<th>" + h + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (r) => "<tr>" + r.map((v) => "<td>" + v + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</tbody></table></div>"
  );
}
function returns(label: string, rows: Part["daily"]) {
  return (
    "<details><summary>" +
    label +
    " · " +
    rows.length +
    " periods</summary>" +
    table(
      [
        "Through",
        "Strategy DKK",
        "Strategy %",
        "Equity",
        "SPY DKK",
        "SPY %",
        "SPY equity",
      ],
      rows.map((r) => [
        r.date,
        "0.00",
        "0.00%",
        "10,000",
        r.change.toFixed(2),
        r.pct.toFixed(4) + "%",
        r.spy.toFixed(2),
      ]),
    ) +
    "</details>"
  );
}
function chart(s: Part) {
  const equity = [10000, ...s.daily.map((d) => d.spy)];
  const floor = Math.floor(Math.min(...equity) / 100) * 100,
    top = Math.ceil(Math.max(10001, ...equity) / 100) * 100;
  const y = (n: number) => 16 + (138 * (top - n)) / (top - floor);
  const pts = equity
    .map((n, i) => 62 + (519 * i) / (equity.length - 1) + "," + y(n))
    .join(" ");
  return `<svg viewBox="0 0 590 184" role="img" aria-label="Daily equity in DKK. Strategy stays at 10000. SPY ends at ${
    s.balance
  }.">
 ${[top, 10000, floor]
   .map(
     (n) =>
       `<text x="0" y="${y(n) + 4}">${n}</text><path d="M62 ${y(
         n,
       )}H581" stroke="#45566e"/>`,
   )
   .join("")}
 <polyline points="${pts}" fill="none" stroke="#f8bc6d" stroke-width="2"/>
 <path d="M62 ${y(10000)}H581" stroke="#49e1ce" stroke-width="2"/>
 <text x="62" y="179">${
   s.daily[0].date
 }</text><text x="581" text-anchor="end" y="179">${
   s.daily.at(-1)!.date
 }</text></svg>`;
}
function section(name: string, s: Part) {
  return `<section><h2>${name} · ${
    s.daily.length
  } sessions</h2><p><b>GHØST 0.00%</b> &nbsp; <em>Passive SPY ${(
    s.net / 100
  ).toFixed(4)}%</em> · DKK equity</p>${chart(s)}
 ${table(
   ["Metric", "GHØST", "Passive SPY"],
   [
     ["Starting DKK", "10,000", "10,000"],
     ["Ending DKK", "10,000", s.balance],
     ["Net DKK", "0.00", s.net],
     ["Gross DKK", "0.00", s.gross],
     ["Max drawdown", "0.00 (0%)", s.dd + " (" + s.ddPct + "%)"],
     ["Trades / wins / losses", "0 / 0 / 0", "1 / 0 / 1"],
     ["Win rate", "N/A", "0%"],
     ["Profit factor", "N/A", "0"],
     ["Mean win / loss", "N/A / N/A", "N/A / " + s.net],
     ["Average realized R", "N/A", "N/A"],
     ["Longest loss streak", 0, 1],
     ["Total costs", 0, s.cost],
     ["Commission", 0, 14],
     ["Spread", 0, s.spread],
     ["Slippage", 0, s.slippage],
     ["FX allowance", 0, s.conversion],
     ["Rounding residual", 0, s.rounding],
     ["Gap stop losses", 0, "N/A"],
     ["Risk breaches", 0, "N/A"],
     [
       "Confirmed / rejected / missed",
       s.result.signals + " / " + s.result.rejected + " / 0",
       "N/A",
     ],
   ],
 )}
 <h3>Complete trade ledger</h3><p>GHØST remained in cash. No entry, exit or open position. Passive SPY bought one share at the first session open ($${
   s.entry
 }, modeled $${buy(s.entry).toFixed(2)}) and sold at the last close ($${
   s.exit
 }, modeled $${sell(s.exit).toFixed(
   2,
 )}). Dates appear on the curve. Commissions are additional.</p>
 <h3>Setup and rejection log · USD</h3>${s.events
   .map((event) => "<p>" + event + "</p>")
   .join("")}
 ${returns("Weekly returns", s.weekly)}${returns(
   "Daily returns",
   s.daily,
 )}</section>`;
}
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>GHØST Strategy v1 · 79f2ab33</title>
<style>*{box-sizing:border-box}body{background:#091222;color:#edf4fc;font:14px/1.5 system-ui;margin:0;padding:18px}main{max-width:1280px;margin:auto}h1,h2,h3,p{margin:0 0 10px}h1{font-size:23px}h2{font-size:18px}h3{margin-top:18px;font-size:15px}p,text{color:#bdcbde;fill:#bdcbde}b,summary{color:#49e1ce}em{color:#f8bc6d;font-style:normal}article{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(465px,100%),1fr));gap:16px;margin:16px 0}section{border:1px solid #293953;border-radius:12px;padding:14px;min-width:0;background:#101d31}svg{width:100%}summary{cursor:pointer;padding:9px 0}td,th{padding:6px;border-bottom:1px solid #273750;text-align:right;white-space:nowrap}td:first-child,th:first-child{text-align:left}table{width:100%;font-size:13px;font-variant-numeric:tabular-nums;border-collapse:collapse}.scroll{overflow:auto}code{overflow-wrap:anywhere}@media print{body,section{background:white;color:black}p,b,em,summary,text{color:black;fill:black}article{display:block}}</style>
<main><b>LOCAL RESEARCH &nbsp; / &nbsp; 79f2ab33 &nbsp; / &nbsp; SPY</b><h1>GHØST Strategy v1 · No trades in 90 sessions</h1>
<p>Both periods ended at 10,000 DKK. Cash avoided SPY losses. No realized sample exists to assess trading performance. One confirmed signal lacked an eligible target.</p>
<article>${section("Development", dev)}${section(
  "Out of sample",
  oos,
)}</article>
<h2>How to read this run</h2>
<p>Independent 10,000 DKK starts. One passive whole share plus idle cash. Fixed 7 DKK/USD scales USD gains, losses and fees, excludes FX movements and constrains share count. No interest, dividends or taxes. SPY is a price-return comparison. Mark at each session close, charge entry costs on day one and exit costs on the last day. Drawdowns use daily closing equity including initial cash. Weeks start Monday and include partial weeks. Returns use prior ending equity. Expand the tables for every period.</p>
<p>Per side: USD 1 commission plus 0.5 bp spread, 1 bp slippage and 1 bp conversion allowance with adverse cent rounding. Attribution residual includes rounding. No actual GHØST fees or stop gaps. No target on December 9 means sizing never produced a plan. Without fills, win rate, profit factor, mean trade amounts and realized reward per unit of planned risk are undefined. Passive has no planned stop. The daily loss and risk gates apply only to GHØST.</p>
<p>Long only. Rising 15-minute confirmed highs and lows, five-minute sweep and reclaim, then a close above the frozen high within six bars before 10:30 ET. Nearest untouched overhead high required. Stop two cents below sweep. Maximum planned risk 0.5%, daily loss floor 99% of opening equity, minimum net reward 2R. Entry only on the following open at or below limit. Gap stop at open, stop first on ambiguous bars, target capped and flat at final bar open.</p>
<h2>Timing audit</h2><p>6,984 RTH bars. Sequential reconstruction using only observed closes matched all 2,328 completed aggregates and both original signal and rejection counts. Pivots require two subsequent completed bars before use. Sweep levels and targets use prior bars. Holdout inherited only prior candle history. No parameter tuning. No actual fills to test execution timing on this sample. Broker schedule and completeness checks precede replay. No separate verification of vendor revisions.</p>
<code>${digest}</code></main></html>`;
for (const [ext, body] of [
  ["html", html],
  [
    "json",
    JSON.stringify(
      { digest, experiment: e, development: dev, outOfSample: oos },
      null,
      2,
    ),
  ],
]) {
  const path = dir + "79f2ab33." + ext;
  try {
    writeFileSync(path, body, { flag: "wx", mode: 0o600 });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
    assert.equal(readFileSync(path, "utf8"), body);
  }
}
