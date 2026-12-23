import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  reviewDigest,
  bullish,
  pivots,
  sweep,
  confirm,
  sizeLong,
} from "../src/lib/research/ghost-v1";
import { synchronizedDays } from "../src/lib/research/ghost-data";
import type { Candle } from "../src/lib/ibkr/market-types";
const dir = ".local/ghost-v1/";
const snapshot = JSON.parse(readFileSync(dir + "SPY-20261218.json", "utf8"));
assert.equal(
  reviewDigest(snapshot),
  "79f2ab33c5fb232e2c73a6e34732e582503335c1e3bdd883aacb8c0c6b96f33c",
);
const days = synchronizedDays(snapshot, Date.now());
const file = readFileSync(dir + "79f2ab33.raw", "utf8");
const raw = JSON.parse(file.slice(file.indexOf("{")));
const five: Candle[] = [],
  higher: Candle[] = [];
function diagnose(
  begin: number,
  end: number,
  original: typeof raw.development,
) {
  const c = {
    bars: 0,
    outside: 0,
    eligible: 0,
    biasFail: 0,
    biasPass: 0,
    independentSweepFail: 0,
    waiting: 0,
    sweepFail: 0,
    noAnchor: 0,
    noBreach: 0,
    noReclaim: 0,
    triggerTouched: 0,
    sweeps: 0,
    structureFail: 0,
    expired: 0,
    timing: 0,
    biasLost: 0,
    confirmed: 0,
    missingTarget: 0,
    sizing: 0,
    risk: 0,
    rr: 0,
  };
  for (const day of days.slice(begin, end)) {
    let setup: ReturnType<typeof sweep>;
    for (const [i, b] of day.five.entries()) {
      c.bars++;
      const prev = five.slice(-78);
      five.push(b);
      if (i % 3 === 2) higher.push(day.fifteen[Math.floor(i / 3)]);
      if (i > 10) {
        c.outside++;
        if (setup) c.timing++;
        setup = undefined;
        continue;
      }
      c.eligible++;
      const candidate = sweep(prev, b);
      if (!candidate) c.independentSweepFail++;
      if (!bullish(higher.slice(-52))) {
        c.biasFail++;
        if (setup) c.biasLost++;
        setup = undefined;
        continue;
      }
      c.biasPass++;
      if (!setup) {
        if (candidate) {
          setup = candidate;
          c.sweeps++;
          continue;
        }
        c.sweepFail++;
        const low = pivots(prev, "low", true).at(-1),
          high = pivots(prev, "high", true).at(-1);
        if (!low || !high) c.noAnchor++;
        else if (b.low >= low) c.noBreach++;
        else if (b.close <= low) c.noReclaim++;
        else c.triggerTouched++;
        continue;
      }
      c.waiting++;
      const status = confirm(setup, b);
      if (status === "wait") {
        setup.age++;
        continue;
      }
      if (status === "cancel") {
        if (b.low <= setup.low) c.structureFail++;
        else c.expired++;
      } else {
        c.confirmed++;
        const target = pivots(prev, "high", true)
          .filter((h) => h > b.high)
          .sort((a, b) => a - b)[0];
        const stop = Math.floor((setup.low - 0.02) * 100 + 1e-8) / 100;
        assert(!sizeLong(10000, 10000, b.close, stop, target));
        // This audit is pinned to a run that never reached sizing.
        assert.equal(target, undefined);
        c.missingTarget++;
      }
      setup = undefined;
    }
  }
  assert.equal(c.confirmed, original.signals);
  assert.equal(c.missingTarget, original.rejected);
  assert.equal(
    c.sweeps,
    c.structureFail + c.expired + c.timing + c.biasLost + c.confirmed,
  );
  assert.equal(c.eligible, c.biasFail + c.sweepFail + c.sweeps + c.waiting);
  assert.equal(
    c.sweepFail,
    c.noAnchor + c.noBreach + c.noReclaim + c.triggerTouched,
  );
  return c;
}
console.log(
  JSON.stringify(
    {
      development: diagnose(0, 63, raw.development),
      exposed: diagnose(63, 90, raw.outOfSample),
    },
    null,
    2,
  ),
);
