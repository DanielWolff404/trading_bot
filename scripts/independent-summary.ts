import { report, concepts } from "../src/lib/learning/market-assessment";
import assert from "node:assert/strict";
const data = report();
assert(
  data.approved &&
    data.review.startsWith("38e59110") &&
    data.results.length === 100,
);
const groups = ["all", ...new Set(data.results.map((r) => r.group))];
for (const group of groups) {
  const rows = data.results.filter((x) => group === "all" || x.group === group);
  const graded = rows.flatMap((r) => (r.human ? [r.human] : []));
  const citations = graded.flatMap((r) => r.citations);
  console.log(group, graded.length, "of", rows.length, "independent judgments");
  if (!graded.length) continue;
  console.log(
    "Citation support",
    citations.filter((c) => c.supported).length,
    "of",
    citations.length,
  );
  for (const name of concepts) {
    const values = graded.map((r) => r.scores[name].score);
    console.log(
      name,
      values.filter((v) => v === 2).length,
      "supported of",
      values.filter((v) => v !== null).length,
      "scorable",
    );
  }
  for (const action of ["BUY", "SELL", "HOLD"]) {
    const subset = rows.filter((r) => r.action === action && r.human);
    console.log(
      action,
      subset.length,
      "reviewed",
      subset.filter(
        (r) => r.human?.findings.some((x) => x.category === "Critical risk"),
      ).length,
      "with critical risk",
    );
  }
  for (const r of graded)
    for (const issue of r.findings)
      console.log(r.id, issue.category, JSON.stringify(issue.reason));
}
