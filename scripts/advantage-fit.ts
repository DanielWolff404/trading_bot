import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
type Row = {
  id: string;
  day: number;
  symbol: string;
  i: number;
  vol: number;
  up: number | null;
  down: number | null;
  regime: number;
};
const root = ".local/advantage/";
const features: Row[] = JSON.parse(
  readFileSync(root + "features.json", "utf8"),
);
const labels = readFileSync(".local/prediction/observations.ndjson", "utf8")
  .trim()
  .split("\n")
  .map((x) => JSON.parse(x));
const symbols = ["SPY", "QQQ", "AAPL", "NVDA", "MSFT", "TSLA"];
function vector(r: Row, control: boolean, momentum?: number) {
  const u = r.up ?? 0,
    d = r.down ?? 0,
    v = Math.max(0.01, r.vol);
  const ratio = u && d ? Math.log(u / d) : 0;
  const x = [
    1,
    +!u,
    +!d,
    Math.log1p(u) / 3,
    Math.log1p(d) / 3,
    ratio / 2,
    Math.tanh(ratio),
    Math.abs(ratio) / 2,
    Math.log1p(u + d) / 3,
  ];
  if (control)
    x.push(
      Math.log(v) / 2,
      Math.log1p(u / v) / 2,
      Math.log1p(d / v) / 2,
      ...symbols.map((s) => +(s === r.symbol)),
      ...Array.from({ length: 12 }, (_, i) => +(r.i === 30 * (i + 1))),
      r.regime,
      Math.abs(r.regime),
    );
  if (momentum !== undefined) x.push(2 * momentum - 1);
  return x;
}
// Fixed full-batch multinomial logistic regression. No validation-based selection.
function fit(data: { x: number[]; y: number }[], k: number) {
  const w = Array.from({ length: k }, () => data[0].x.map(() => 0));
  const predict = (x: number[]) => {
    const p = w.map((row) => {
      let s = 0;
      for (let j = 0; j < x.length; j++) s += row[j] * x[j];
      return Math.exp(s);
    });
    const sum = p.reduce((a, b) => a + b);
    return p.map((z) => z / sum);
  };
  for (let step = 0; step < 180; step++) {
    const g = w.map((row) => row.map(() => 0));
    for (const { x, y } of data) {
      const p = predict(x);
      for (let c = 0; c < k; c++) {
        const err = p[c] - Number(c === y);
        for (let j = 0; j < x.length; j++) g[c][j] += err * x[j];
      }
    }
    w.forEach((row, c) =>
      row.forEach(
        (a, j) =>
          (row[j] -= 0.15 * (g[c][j] / data.length + (j ? 0.001 * a : 0))),
      ),
    );
  }
  return predict;
}
const output = [];
for (const task of ["first", "regime"]) {
  const target = new Map(
    labels.filter((r) => r.task === task).map((r) => [r.id, r]),
  );
  const rows = features.filter((r) => task === "regime" || (r.up && r.down));
  assert.equal(rows.length, target.size);
  for (const model of task === "first"
    ? ["geometry", "controlled", "controlled+m", "geometry+m"]
    : ["geometry"]) {
    const data = rows.map((r) => {
      const label = target.get(r.id);
      assert.equal(label.day, r.day);
      return {
        id: r.id,
        day: r.day,
        x: vector(
          r,
          model.startsWith("controlled"),
          model.endsWith("+m") ? label.momentum : undefined,
        ),
        y: label.y,
      };
    });
    for (let start = 60; start < 180; start += 20) {
      const predict = fit(
        data.filter((r) => r.day < start),
        task === "first" ? 2 : 3,
      );
      for (const r of data)
        if (r.day >= start && r.day < start + 20)
          output.push({ task, model, id: r.id, p: predict(r.x) });
    }
  }
}
writeFileSync(root + "fits.json", JSON.stringify(output));
