import { prompt, response, size, tokens } from "../scripts/market-packet";
import {
  estimateUsd,
  maxBatchReservedInputTokens,
} from "../src/lib/grok/usage";
import { marketStructure, evaluate } from "../src/lib/learning/engine";
import type { Candle } from "../src/lib/ibkr/market-types";
import { sweep } from "../src/lib/research/ghost-v1";
const bar = (i: number, high = 12, low = 10, close = 11): Candle => ({
  time: new Date(Date.UTC(2026, 1, 3, 15, i)).toISOString(),
  open: close,
  high,
  low,
  close,
  volume: 2,
});
test("prompt size, reserve and incomplete responses", () => {
  expect(size(prompt({ one: [] }, {}))).toBeLessThan(
    maxBatchReservedInputTokens - 1024,
  );
  expect(
    estimateUsd("grok-4.3", maxBatchReservedInputTokens, tokens),
  ).toBeCloseTo(0.01792);
  expect(response.safeParse({ action: "BUY" }).success).toBe(false);
});
test("a previous-bar bias need not be a range break", () => {
  const s = marketStructure([bar(0, 20), bar(1), bar(2, 14, 10, 13)])!;
  expect(s.bias).toBe("bullish");
  expect(s.events.bullishBOS).toBe(false);
});
test("range equality reclaim differs from strict pivot sweep", () => {
  const a = [bar(0), bar(1), bar(2, 14, 9), bar(3), bar(4)],
    b = bar(5, 12, 8, 9);
  expect(marketStructure([...a, b])!.events.sweptLow).toBe(true);
  expect(sweep(a, b)).toBeUndefined();
});
test("peer equality counts under XOR, but unaligned peer is unknown", () => {
  const a = [bar(0), bar(1), bar(2), bar(3, 13)],
    p = [bar(0), bar(1), bar(2), bar(3)];
  const check = (peer: Candle[]) =>
    evaluate(
      [
        {
          id: "a",
          category: "entry",
          condition: {
            kind: "event",
            event: "bearishSMT",
            timeframe: "1m",
            lookback: 3,
          },
        },
      ],
      { "1m": a, peer: { "1m": peer } },
      Date.parse(bar(4).time),
    )[0].matched;
  expect(check(p)).toBe(true);
  expect(check(p.slice(1))).toBeNull();
});
test("gap remains eligible for inversion after wick crosses entire gap", () => {
  const a = [
    bar(0),
    bar(1, 14, 10),
    bar(2, 16, 14, 15),
    bar(3, 15, 11, 13),
    bar(4, 14, 10, 11),
  ];
  expect(marketStructure(a)!.events.bearishIFVG).toBe(true);
});

import {
  cost,
  canDispatch,
  reserve,
  same,
  judgment,
} from "../src/lib/learning/market-assessment";
test("campaign holds outstanding costs and prevents dispatch 101", () => {
  expect(canDispatch(99, 99 * reserve, 0)).toBe(true);
  expect(canDispatch(100, 0, 0)).toBe(false);
  expect(canDispatch(99, 1.77, 0.01792)).toBe(false);
  expect(canDispatch(99, 1.79, 0)).toBe(false);
  expect(cost(undefined)).toBeNull();
  expect(
    cost({
      prompt_tokens: 120,
      completion_tokens: 10,
      cost_in_usd_ticks: "10000000",
    }),
  ).toBeCloseTo(0.001);
  expect(cost({ prompt_tokens: 12288, completion_tokens: 1024 })).toBeCloseTo(
    reserve,
  );
});
test("no scoring by zone order or repeated use of an answer", () => {
  expect(same([{ lo: 2 }, { lo: 1 }], [{ lo: 1 }, { lo: 2.000001 }])).toBe(
    true,
  );
  expect(same([{ lo: 2 }, { lo: 1 }], [{ lo: 1 }, { lo: 1 }])).toBe(false);
  expect(same(2, 2.1)).toBe(false);
  expect(
    judgment.safeParse({
      review: "x",
      id: "M001",
      scores: {},
      citations: [],
      findings: [],
    }).success,
  ).toBe(false);
});

import { attemptOnce } from "../scripts/market-attempt";
import { GrokLimitError } from "../src/lib/grok/usage";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("budget refusal releases only the undispatched claim, restart cannot resend", async () => {
  const folder = mkdtempSync(join(tmpdir(), "market-claim-"));
  try {
    const marker = join(folder, "M001.claim");
    const fake = jest
      .fn()
      .mockRejectedValueOnce(new GrokLimitError("budget", 1234, "budget"))
      .mockResolvedValueOnce(undefined);
    expect(await attemptOnce(marker, "test", fake)).toEqual({
      state: "budget",
      wake: 1234,
    });
    expect(existsSync(marker)).toBe(false);
    expect(await attemptOnce(marker, "test", fake)).toEqual({
      state: "recorded",
    });
    await expect(attemptOnce(marker, "test", fake)).rejects.toMatchObject({
      code: "EEXIST",
    });
    expect(fake).toHaveBeenCalledTimes(2);
    const second = join(folder, "M002.claim");
    expect(
      await attemptOnce(second, "test", async () => {
        throw Error("timeout");
      }),
    ).toEqual({ state: "reconcile before continuing" });
    await expect(attemptOnce(second, "test", fake)).rejects.toMatchObject({
      code: "EEXIST",
    });
    expect(fake).toHaveBeenCalledTimes(2);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
