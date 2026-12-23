// Fixed-rate research scenarios, never an account setting or a broker invoice.
export type Model = "original" | "usd" | "fixed" | "tiered";
export const rate = 7;
export type Wallet = { dkk: number; usd: number; fxFeesDKK: number };
export function convert(
  w: Wallet,
  from: "dkk" | "usd",
  amount: number,
  quote: number,
  feeUSD: number,
) {
  if (
    ![amount, quote, feeUSD].every(Number.isFinite) ||
    quote <= 0 ||
    amount <= 0 ||
    feeUSD < 0 ||
    amount > w[from]
  )
    throw Error("Invalid currency conversion");
  const received =
    from === "dkk" ? amount / quote - feeUSD : (amount - feeUSD) * quote;
  if (received <= 0) throw Error("Conversion below fee");
  w[from] -= amount;
  w[from === "usd" ? "dkk" : "usd"] += received;
  w.fxFeesDKK += feeUSD * quote;
}
export function funding(model: Model, capital = 10000) {
  if (!Number.isFinite(capital) || capital <= 0)
    throw Error("Invalid virtual capital");
  const wallet = { dkk: capital, usd: 0, fxFeesDKK: 0 };
  if (model !== "original")
    convert(
      wallet,
      "dkk",
      capital,
      rate,
      Math.max(2, (capital / rate) * 0.00002),
    );
  return wallet;
}
export function baseFee(model: Model, price: number, n: number) {
  if (model === "original" || model === "usd") return 1;
  const tiered = model === "tiered";
  return Math.min(
    price * n * 0.01,
    Math.max(tiered ? 0.35 : 1, n * (tiered ? 0.0035 : 0.005)),
  );
}
export function settlement(
  model: Model,
  price: number,
  n: number,
  buy: boolean,
  executionScale: 0.5 | 1 | 2 = 1,
) {
  const friction =
    (1.5 * executionScale + (model === "original" ? 1 : 0)) / 10000;
  const fill =
    (buy
      ? Math.ceil(price * (1 + friction) * 100)
      : Math.floor(price * (1 - friction) * 100)) / 100;
  const base = baseFee(model, fill, n);
  // Research allowances only. Exact routing, rebates and historical assessments unknown.
  const regulatory =
    model === "tiered" || model === "fixed"
      ? (buy ? 0 : fill * n * 0.0000206) + n * 0.000003
      : 0;
  const extra = model === "tiered" ? n * (0.003 + 0.0002) + base * 0.000735 : 0;
  const fee = Math.ceil((base + regulatory + extra) * 100 - 1e-9) / 100;
  return (fill * n + (buy ? fee : -fee)) * rate;
}
