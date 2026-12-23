import { readFile } from "node:fs/promises";
import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  if (
    !/^(?:127\.0\.0\.1|localhost)(?::[0-9]+)?$/.test(host) ||
    request.headers.get("sec-fetch-site") === "cross-site" ||
    (origin && origin !== request.nextUrl.protocol + "//" + host)
  )
    return new Response(null, { status: 403 });
  const params = request.nextUrl.searchParams;
  const v2 = params.get("review") === "2af91e1d";
  const format = params.get("format");
  const csv = v2 && (format === "csv" || format === "trades");
  const json = format === "json";
  const suffix = csv
    ? format === "trades"
      ? "trades.csv"
      : "csv"
    : json
      ? "json"
      : "html";
  const base = v2 ? ".local/ghost-v2/comparison." : ".local/ghost-v1/79f2ab33.";
  try {
    const body = await readFile(base + suffix, "utf8");
    return new Response(body, {
      headers: {
        "Content-Type":
          (csv ? "text/csv" : json ? "application/json" : "text/html") +
          "; charset=utf-8",
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Local research report unavailable.", { status: 404 });
  }
}
