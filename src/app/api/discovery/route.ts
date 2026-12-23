import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
export const dynamic = "force-dynamic";
const n = z.number().finite();
const row = z.object({
  net: n,
  cagr: n,
  dd: n,
  sharpe: n,
  trips: n,
  episodes: n,
  annual: z.array(n).length(6),
  counts: z.array(n).length(6),
  cost: n,
  turnover: n,
  diagnostic: n,
  curve: z.array(n).length(265),
  tests: z.record(z.string(), z.object({ holm: n, p: n, lower: n })).optional(),
});
const schema = z.object({
  rules: z.record(z.string(), z.string()),
  controls: z.array(z.string()),
  results: z.record(z.string(), z.record(z.string(), row)),
  sessions: z.literal(1318),
  comparisons: z.literal(360),
  decisions: z.record(
    z.string(),
    z.object({ status: z.string(), failed: z.array(z.string()) }),
  ),
});
export type DiscoveryData = z.infer<typeof schema>;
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
    const raw = readFileSync(".local/discovery/run/results.json");
    if (
      createHash("sha256").update(raw).digest("hex") !==
      "56fd5ee0ca9f05aab94a8ee152ab9b10f7a936de6019ac1195d812b885ae0029"
    )
      throw Error("Unexpected study");
    return NextResponse.json(schema.parse(JSON.parse(raw.toString())), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Study missing or changed" },
      { status: 503 },
    );
  }
}
