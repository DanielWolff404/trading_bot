import { benchmarkSummary } from "@/lib/research/benchmark-summary";
import { readFileSync, existsSync } from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const num = z.number();
const task = z.enum(["regime", "first"]);
const score = z.object({
  task,
  model: z.string(),
  group: z.string(),
  n: num,
  balanced_accuracy: num,
  brier: num,
  ece: num,
  train: num.nullable(),
  folds: z.array(num).length(6),
  positive: num,
  net: num.nullable(),
  gross: num.nullable(),
  importance: z.array(z.object({ feature: z.string(), gain: num })),
  classes: z.array(
    z.object({
      label: num,
      support: num,
      calls: num,
      fp: num,
      precision: num.nullable(),
      recall: num,
    }),
  ),
  reliability: z.array(
    z.object({ label: num, n: num, forecast: num, actual: num, bin: num }),
  ),
});
const results = z.object({
  updated: num,
  sessions: z.literal(180),
  scores: z.array(score).length(36),
  tests: z
    .array(
      z.object({
        task,
        model: z.string(),
        group: z.string(),
        base: z.string(),
        gain: num,
        holm: num,
      }),
    )
    .length(72),
});
const status = z.object({
  state: z.enum(["Training", "Complete", "Failed"]),
  completed: num,
  total: z.literal(144),
  updated: num,
});
export type QuantData = {
  benchmark: ReturnType<typeof benchmarkSummary>;
  status: z.infer<typeof status>;
  results: z.infer<typeof results> | null;
};
export function GET(request: NextRequest) {
  const host = request.headers.get("host") ?? "",
    origin = request.headers.get("origin");
  if (
    !/^(?:127\.0\.0\.1|localhost)(?::[0-9]+)?$/.test(host) ||
    request.headers.get("sec-fetch-site") === "cross-site" ||
    (origin && origin !== request.nextUrl.protocol + "//" + host)
  )
    return new NextResponse(null, { status: 403 });
  try {
    const root = ".local/quant/";
    const current = status.parse(
      JSON.parse(readFileSync(root + "status.json", "utf8")),
    );
    const data: QuantData = {
      benchmark: benchmarkSummary(),
      status: current,
      results: existsSync(root + "results.json")
        ? results.parse(JSON.parse(readFileSync(root + "results.json", "utf8")))
        : null,
    };
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Local study unavailable" },
      { status: 503 },
    );
  }
}
