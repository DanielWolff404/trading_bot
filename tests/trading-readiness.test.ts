import { summarizeJournal } from "../src/lib/research/readiness";
test("no trades do not produce a performance sample", () => {
  expect(summarizeJournal([], 0, [])).toMatchObject({
    current: 10000,
    pnl: 0,
    winRate: null,
    profitFactor: null,
    drawdown: null,
    rewardR: null,
  });
});
test("DKK journal distinguishes realized P&L, marked drawdown and planned reward", () => {
  expect(
    summarizeJournal(
      [
        { netDkk: 40, plannedRewardR: 2 },
        { netDkk: -20, plannedRewardR: 3 },
      ],
      1,
      [10000, 10040, 9990, 10020],
    ),
  ).toMatchObject({
    current: 10020,
    pnl: 20,
    wins: 1,
    losses: 1,
    winRate: 0.5,
    rejected: 1,
    profitFactor: 2,
    drawdown: 50,
    rewardR: 2.5,
  });
});
