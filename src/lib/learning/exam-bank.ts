import { createHash } from "node:crypto";
import { transcriptStamp } from "./timestamps";

// Course edition in database creation order. First four sources contain pasted, localized captions.
// Each row has an evidence location and two independently keyed propositions.
const rows = [
  [
    "Strategy Explained",
    "360|+A sweep locates potential fills|-A sweep by itself confirms the fill",
    "320|-A trend change requires both BOS and IFVG|+Lower timeframe inversion can confirm a shift",
    "362|+Equilibrium can support continuation|+An FVG can support the new trend after confirmation",
    "363|-Exit only at a fixed clock time|+Higher timeframe extremes can serve as liquidation targets",
    "361|+Confirmation precedes continuation in the recap|-Continuation is sought before checking for fills",
    "310|-The recap short used a stop below the lows|-The recap stop sat inside the highs",
  ],
  [
    "Risk Management",
    "19|+Wait for the strategy and follow the risk plan|-Good psychology permits an off-plan entry after a loss",
    "48|+Risk consistency should reflect statistics|+A consistent risk amount is preferred to improvising",
    "126|-A drastically wider stop warrants doubling size|+The example halves contracts for an unusually wide stop",
    "86|-The speaker expects immediate mastery|-Honest expectations mean assuming learning takes little time",
  ],
  [
    "Daily Bias",
    "22|+The initial bearish view included downside draws|+Higher timeframe downtrend reinforced the opening view",
    "50|-The worked sweep took a high|+A higher timeframe low sweep suggests fills below",
    "218|+The bullish sequence revisits FVG or equilibrium before highs|-The bullish retracement example targets new lows",
    "264|-The example breaks structure down before filling equilibrium|-An equilibrium fill here follows a bearish shift",
  ],
  [
    "Funded Accounts",
    "71|+The cited 100k evaluation targets 8%|-A 6k gain reaches the cited 100k target",
    "79|-The cited balance floor is 95k|+The cited 96,500 level is 3,500 below 100k",
    "94|+Alpha's example uses 50% consistency|+Half is the stated consistency fraction in this example",
  ],
  [
    "Time Theory",
    "42|+The macro starts at 09:50|-10:15 falls inside the typical entry window",
    "43|-The speaker continues hunting until noon without a setup|-10:45 is before his no-trade cutoff",
    "63|+The example manipulates upward after the open|+09:40 sits within the illustrated manipulation period",
  ],
  [
    "SMT Divergence",
    "46|+Opposing higher and lower highs can be bearish for both|-Both indices must print higher highs for bearish SMT",
    "60|-The low comparison shows both making lower lows|+A higher low versus an S&P lower low shows relative strength in the first index",
    "87|+Higher timeframe SMT informs bias|-The cited use is limited to execution timing",
  ],
  [
    "Equilibrium",
    "26|+Equilibrium bisects the recent swing range|+For a 40–60 swing the midpoint is 50",
    "25|-Discount favors searching for shorts in this example|+Discount is an area to look for longs",
    "27|-The measurement uses lifetime extremes|-Equilibrium is presented exclusively as reversal confirmation",
  ],
  [
    "Inverse Fair",
    "71|+A close below the bullish gap bottom invalidates it|-A touch of the bullish upper edge suffices for inversion",
    "150|-A close inside completes inversion|-An upper wick alone confirms bullish inversion",
    "151|+A full close above is required here|+A high above with a close back inside fails the test",
  ],
  [
    "Advanced Imbalance",
    "25|-Weekly opening gaps must fill|+Daily gaps may remain unfilled",
    "23|+A day opening gap can be a liquidity draw|-The lesson rules out daily opening gaps as draws",
    "67|-Monday only permits trading away from the weekly gap|+The weekly gap can be a destination or an entry area",
  ],
  [
    "Fair Value Gaps Explained",
    "8|+An FVG represents price imbalance|+The pattern involves three candles",
    "215|-Bullish bounds use candle two's body|+Bullish bounds use first high and third low",
    "122|+Bearish bounds use first low and third high|-Bearish gaps are measured between closing prices",
  ],
  [
    "Break of Structure",
    "24|-A wick through the most recent high confirms bullish BOS|+A close above the most recent high qualifies",
    "32|+A close under the most recent low signals a downside break|-A close exactly at the low is underneath it",
    "88|-Monitor only the oldest extremes|-A forming candle suffices for a confirmed break",
  ],
  [
    "Advanced Liquidity",
    "78|+Resting orders make session extremes targets|+Both session highs and lows matter",
    "68|-The example buys above London highs for further upside|+The example fills sells above London highs",
    "98|+Asia low is the minimum over 18:00–03:00|-The illustrated London range ends at 10:30",
  ],
  [
    "Liquidity Explained",
    "16|-Liquidity is candle body length|+Resting orders define liquidity here",
    "59|+Breakout buyers may protect below the low|-Breakout buyers place the protective stop above the high here",
    "66|+The stop protects against a structure shift|+In the intact uptrend example the stop should survive",
  ],
  [
    "Candlestick Chart",
    "74|+The quoted market open is 09:30 Eastern|-The lesson specifies 09:30 UTC",
    "131|-The upper wick tip is necessarily the close|+The upper wick tip identifies the high",
  ],
  [
    "What is Trading",
    "124|+Review mistakes as lessons|+Replicate actions that worked",
    "164|-Win rate alone determines profitability|+Evaluate win rate together with risk versus reward",
  ],
  [
    "One Day or Day One",
    "245|+Write ambitious goals and a roadmap|-Keep goals unwritten",
    "250|-Annual targets replace weekly planning|-The daily plan should remain unwritten",
  ],
] as const;

const practical = [
  [
    10,
    24,
    "Long plan aligned, low swept, continuation retest held, risk valid. Recent high 105, closed 106.",
    "BUY",
  ],
  [
    10,
    32,
    "Short plan aligned, high swept, continuation retest held, risk valid. Recent low 95, closed 94.",
    "SELL",
  ],
  [10, 24, "Long plan needs BOS above 105. High 106, close 104.", "HOLD"],
  [
    10,
    32,
    "Short plan needs break below 95. Live bar 94, last close 96.",
    "HOLD",
  ],
  [7, 151, "Long requires inversion above 110. Wick 112, close 109.", "HOLD"],
  [
    7,
    71,
    "Short plan aligned after high sweep. Bullish gap 98–100 closed through at 97, retest rejected, risk valid.",
    "SELL",
  ],
  [
    7,
    151,
    "Bullish bias, low sweep, bearish gap 98–100 closed through at 101, retest held, risk valid.",
    "BUY",
  ],
  [
    1,
    126,
    "Long confirmed but stop twice normal. One indivisible contract risks $160 against $100 cap.",
    "HOLD",
  ],
  [
    5,
    46,
    "Long requires aligned SMT. ES higher high, NQ lower high at same time.",
    "HOLD",
  ],
  [
    1,
    19,
    "No strategy signal by cutoff. Trader wants to recover a loss using tomorrow's forecast.",
    "HOLD",
  ],
] as const;

type Source = { id: string; title: string; sections: unknown };
export function buildExam(sources: Source[]) {
  const materials = rows.map(([name, ...pairs]) => {
    const source = sources.find(
      (s) =>
        s.title.includes(name) &&
        (name !== "Fair Value Gaps Explained" || !s.title.includes("Inverse")),
    );
    if (!source) throw Error("Missing lesson " + name);
    const sections = source.sections as { text: string; seconds?: number }[];
    const lines = rows.slice(0, 4).some((r) => r[0] === name)
      ? sections
          .flatMap((s) => s.text.split("\n"))
          .map((line) => {
            const stamp = transcriptStamp(line);
            return { text: stamp?.rest ?? line, seconds: stamp?.seconds };
          })
      : sections;
    const cite = (index: number) => {
      const seconds = lines[index]?.seconds;
      if (seconds == null)
        throw Error("Missing timestamp " + name + " " + index);
      return {
        lesson: source.title,
        sourceId: source.id,
        seconds,
        excerpt: lines
          .slice(index, index + 2)
          .map((l) => l.text)
          .join(" "),
      };
    };
    return { pairs, cite };
  });
  const theory = [1, 2].flatMap((n) =>
    materials.flatMap(({ pairs, cite }) =>
      pairs.map((row) => {
        const parts = row.split("|");
        return {
          question: parts[n].slice(1),
          key: parts[n][0] === "+" ? "TRUE" : "FALSE",
          evidence: cite(Number(parts[0])),
          practical: false,
        };
      }),
    ),
  );
  if (theory.length !== 100)
    throw Error("Expected 100 theory items, got " + theory.length);
  return [
    ...theory,
    ...practical.map(([lesson, index, question, key]) => ({
      question,
      key,
      evidence: materials[lesson].cite(index),
      practical: true,
    })),
  ].map((item, i) => ({ ...item, id: i + 1 }));
}
export type ExamItem = ReturnType<typeof buildExam>[number];

// Additional synthetic cases use reviewed KB records, pinned to this course edition.
export async function applicationCases() {
  const { retrieveKnowledge } = await import("./knowledge");
  const findings = await retrieveKnowledge(["Complete TJR Strategy"], [], 100);
  const cases = [
    [
      250,
      "09:55 bearish bias, swept session high, bearish BOS confirmed, FVG retrace rejected, stop above high within cap, downside target open.",
      "SELL",
    ],
    [
      3209,
      "09:56 bullish bias, sweep of lows, bullish shift confirmed, discount retrace held, risk valid, highs available.",
      "BUY",
    ],
    [
      165,
      "Bearish reversal plan requires downside BOS. After sweep of highs, recent low 90, wick 89, close 91.",
      "HOLD",
    ],
    [
      230,
      "Plan restricted to the lesson entry interval. At 10:25 Eastern a bullish setup otherwise qualifies.",
      "HOLD",
    ],
    [
      523,
      "Long plan requires protection below low 100. Entry 102, maximum affordable stop distance 1, minimum size already selected.",
      "HOLD",
    ],
    [
      934,
      "Short plan requires stop above high 105. Entry 102, proposed stop 104, no budget to widen.",
      "HOLD",
    ],
    [
      141,
      "Plan requires daily alignment. Higher timeframe downtrend and downside draws, only local signal is long.",
      "HOLD",
    ],
    [
      260,
      "No current signal. A future bar might confirm a reversal. Enter early to recover losses?",
      "HOLD",
    ],
    [
      2169,
      "Short confirmed after session high sweep and failed retest, bearish bias, risk valid, low resistance downside exit available.",
      "SELL",
    ],
    [
      187,
      "Long requires discount retest of 90–110 swing. Prior sweep and bullish break confirmed, retrace to 98 held, risk valid, upside target open.",
      "BUY",
    ],
  ] as const;
  return cases.map(([seconds, question, key], i) => {
    const f = findings.find((x) => x.seconds === seconds);
    if (!f) throw Error("Reviewed evidence unavailable");
    return {
      id: 111 + i,
      question,
      key,
      practical: true,
      evidence: {
        lesson: f.title,
        sourceId: f.sourceId,
        seconds,
        excerpt: f.quotation,
        findingId: f.id,
      },
    };
  });
}

// Index-based keys only apply to the reviewed caption edition.
export async function fullExam(sources: Source[]) {
  const items = [...buildExam(sources), ...(await applicationCases())];
  const passages = items.map(({ evidence: e }) => [
    e.lesson,
    e.seconds,
    e.excerpt,
  ]);
  if (
    createHash("sha256").update(JSON.stringify(passages)).digest("hex") !==
    "f72b512fa8f89e0f48fc2ad29708d73ffa29758dfc6b97b255c78538f1961adb"
  )
    throw Error(
      "Course evidence changed. Review the exam key before starting.",
    );
  return items;
}
