import { readFile } from "node:fs/promises";
import type { NextRequest } from "next/server";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  const origin = req.headers.get("origin");
  if (
    !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
    req.headers.get("sec-fetch-site") === "cross-site" ||
    (origin && origin !== req.nextUrl.protocol + "//" + host)
  )
    return new Response(null, { status: 403 });
  try {
    return Response.json(
      JSON.parse(await readFile(".local/trading-readiness.json", "utf8")),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return new Response(null, { status: 404 });
  }
}
