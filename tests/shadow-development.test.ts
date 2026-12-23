import { portfolio, step, type Frame } from "../src/lib/shadow/engine";
import { symbols } from "../src/lib/research/v2-data";
const time = Date.parse("2026-04-06T15:00:00Z");
const bars = Array.from({ length: 21 }, (_, i) => ({
  time: new Date(time - (21 - i) * 60000).toISOString(),
  volume: 100,
  open: 100,
  high: 101,
  low: 99,
  close: 100,
}));
bars[20] = { ...bars[20], open: 102, low: 102, high: 104, close: 103 };
const frame: Frame = Object.fromEntries(
  symbols.map((s) => [s, { bars, price: 103 }]),
);
test("fourth otherwise eligible long is refused at three open positions", () => {
  const b = portfolio();
  b.cash = 10000 - 3 * 728;
  b.positions = symbols
    .slice(0, 3)
    .map((symbol) => ({
      symbol,
      entry: 103,
      mark: 103,
      quantity: 1,
      opened: time - 30000,
      cost: 728,
      stop: 102,
      target: 105,
      risk: 22,
    }));
  const rows = step(b, time, frame, "fixture");
  expect(rows[3].reason).toMatch(/Maximum open positions/);
  expect(b.positions.length).toBe(3);
  expect(
    step(
      portfolio(),
      time,
      { NVDA: frame.NVDA, SPY: { bars, price: 100 } },
      "fixture",
    )[3].action,
  ).toBe("BUY");
});
test("exact daily floor latches, persists on recovery, resets next session", () => {
  const b = portfolio();
  b.day = "2026-04-06";
  b.cash = 9900;
  expect(step(b, time, frame, "fixture")[0].reason).toMatch(/Daily loss/);
  b.cash = 10000;
  expect(
    step(
      b,
      time + 60000,
      {
        SPY: {
          price: 103,
          bars: bars.map((x) => ({
            ...x,
            time: new Date(Date.parse(x.time) + 60000).toISOString(),
          })),
        },
      },
      "fixture",
    )[0].reason,
  ).toMatch(/Daily loss/);
  step(b, time + 86400000, {}, "fixture");
  expect(b.locked).toBe(false);
});
