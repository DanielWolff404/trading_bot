import { contextStatus } from "@/lib/learning/context-status";
import { NextRequest, NextResponse } from "next/server";
import { report } from "@/lib/learning/market-assessment";
import { getUsage } from "@/lib/grok/usage";
import { configManager } from "@/config";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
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
    const u = getUsage(configManager.getGrokConfig());
    return NextResponse.json(
      {
        ...report(),
        context: contextStatus(u),
        today: u.estimatedUsd,
        dayHeld: u.reservedUsd,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "Assessment unavailable. Check the local archive and review records.",
      },
      { status: 503 },
    );
  }
}
