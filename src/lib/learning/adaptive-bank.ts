import type { ExamItem } from "./exam-bank";

// Each reference selects a course passage only. Keys and scenarios stay server-side.
type Row = [number, string, string];
const forms: Row[][] = [
  [
    [
      40,
      "A dealer fading London extremes could seek sell fills above the high before targeting the opposite extreme.",
      "TRUE",
    ],
    [
      13,
      "In the bullish sequence a return to internal imbalance rules out subsequent expansion toward highs.",
      "FALSE",
    ],
    [
      2,
      "A lower-timeframe shift can be followed by a search for continuation.",
      "TRUE",
    ],
    [
      34,
      "With first high 81 and third low 84 the bullish imbalance spans 81 to 84 given middle expansion.",
      "TRUE",
    ],
    [
      28,
      "A spike above a bearish imbalance with settlement in its middle establishes inversion.",
      "FALSE",
    ],
    [24, "The midpoint of a swing from 364 to 392 is 376.", "FALSE"],
    [
      9,
      "The wide-stop example reduces exposure through contract count.",
      "TRUE",
    ],
    [
      36,
      "Finishing above an older peak suffices even below the latest swing high.",
      "FALSE",
    ],
    [
      41,
      "An extreme printed at 04:15 belongs to the Asia measurement interval in this example.",
      "FALSE",
    ],
    [
      6,
      "In the recap, the short's protective boundary and its liquidity objectives sit on opposite sides of the trade.",
      "TRUE",
    ],
    [
      37,
      "Downside bias, Asia high raided. Latest trough 480. Two settlements 481 then 479. Supply retest fails, risk clear and lower objective open.",
      "SELL",
    ],
    [
      36,
      "Upward thesis after sell-side sweep. Prior peak 61, latest peak 65. Bar trades 67 but settles 63. Need bullish structure break.",
      "HOLD",
    ],
    [
      29,
      "Upside plan after low raid. Bearish void 44–46. Close 47, pullback defended at 46.5. Protection affordable, target open.",
      "BUY",
    ],
    [
      6,
      "Bearish setup otherwise valid. High 214, entry 211, stop 214 exactly. Plan requires one tick beyond, no extra risk allowed.",
      "HOLD",
    ],
    [
      44,
      "Confirmed upside reversal and retest after low sweep. Structural low 75, entry 77, stop 74. One unit at $5 per point, $20 limit, highs open.",
      "BUY",
    ],
    [
      27,
      "Bearish thesis requires failed bullish imbalance 18–21. Last settlement 18.5 after low 17. Other checks pass.",
      "HOLD",
    ],
    [
      40,
      "London peak raided, lower shift complete, pullback rejected. Downside bias with London floor untouched and affordable protection.",
      "SELL",
    ],
    [
      13,
      "Daily plan follows bullish pullback continuation only. Lows swept, upward break closed, imbalance defended, risk acceptable, highs untapped.",
      "BUY",
    ],
    [
      9,
      "Confirmed bearish plan. Smallest permissible size two units, stop risks $55 per unit and total cap is $100.",
      "HOLD",
    ],
    [
      27,
      "After highs taken, bullish zone 311–315 settles at 309. Retest fails below zone. Downside alignment, target available and risk within limit.",
      "SELL",
    ],
  ],
  [
    [
      41,
      "With Asia lows 14 at 21:00 and 12 at 02:00, a print of 10 at 05:00 sets the Asia low.",
      "FALSE",
    ],
    [
      11,
      "The opening daily analysis combines trend context with potential draws below price.",
      "TRUE",
    ],
    [
      5,
      "The recap checks continuation before looking for a change of trend.",
      "FALSE",
    ],
    [
      35,
      "Given expansion down, first low 207 and third high 202 define a five-point imbalance.",
      "TRUE",
    ],
    [
      27,
      "A bullish imbalance remains intact after settlement beneath its lower edge.",
      "FALSE",
    ],
    [
      26,
      "A new relevant swing can change where one measures equilibrium.",
      "TRUE",
    ],
    [
      8,
      "Keeping planned exposure consistent is compatible with a statistical approach.",
      "TRUE",
    ],
    [
      37,
      "A settlement exactly at the recent trough qualifies as a close beneath it.",
      "FALSE",
    ],
    [
      39,
      "Session extremes are irrelevant to traders seeking resting liquidity.",
      "FALSE",
    ],
    [
      29,
      "A bar that finishes beyond the upper boundary can meet the closing requirement that a wick alone misses.",
      "TRUE",
    ],
    [
      36,
      "After sweeping lows, bullish thesis, closes 144 then 147 against latest high 146. Demand retest holds with capped risk and upside available.",
      "BUY",
    ],
    [
      37,
      "Downward plan after high raid. Older floor 87, latest trough 83. Close 85 on a dip to 82. Need confirmed downside break.",
      "HOLD",
    ],
    [
      6,
      "High raid, downside bias and shift, failed retrace. Stop 609 above peak 608, entry 605, $10/point for one unit within $45 limit. Lows open.",
      "SELL",
    ],
    [
      44,
      "Upward signal confirmed. Stop must clear low 32 by 0.5. Entry 34, risk limit two points at smallest size.",
      "HOLD",
    ],
    [
      29,
      "Low sweep and aligned bullish context. Need inversion of 63–67. Previous close 65, current unfinished bar trading 69.",
      "HOLD",
    ],
    [
      27,
      "Downside plan, highs swept. Bullish zone 102–103, consecutive closes 102.5 then 101. Retest fails, lower target free, protection valid.",
      "SELL",
    ],
    [
      24,
      "Bullish shift confirmed after low sweep. Discount required on 220 to 260. Retest holds 243. Risk passes.",
      "HOLD",
    ],
    [
      13,
      "Upside bias, lows raided, confirmed upside shift. Midrange pullback defended, fresh highs available, valid protective distance.",
      "BUY",
    ],
    [
      40,
      "Bearish London fade confirmed after raid above highs and rejection on retest, session low available, full risk checks pass.",
      "SELL",
    ],
    [
      9,
      "Upward shift, sweep and retest confirmed. Wide stop $70 per unit. Two units exceed $90 limit, size already reduced to one permitted unit. Upside open.",
      "BUY",
    ],
  ],
];
export const formCount = forms.length;
export function heldOut(
  index: number,
  bank: ExamItem[],
  used: Set<string>,
): ExamItem[] {
  if (!forms[index]) throw Error("No fresh form");
  return forms[index].map(([ref, question, key], i) => {
    const source = bank.find((x) => x.id === ref);
    if (!source || used.has(question)) throw Error("Review assessment bank");
    return {
      id: i + 1,
      practical: i >= 10,
      key,
      question,
      evidence: source.evidence,
    };
  });
}
