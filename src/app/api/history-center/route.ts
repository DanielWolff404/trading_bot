import { archiveStatus } from "@/lib/archive/status";
import { NextRequest, NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  const host = request.headers.get("host") ?? "",
    origin = request.headers.get("origin");
  if (
    !/^(?:127\.0\.0\.1|localhost)(?::[0-9]+)?$/.test(host) ||
    request.headers.get("sec-fetch-site") === "cross-site" ||
    (origin && origin !== request.nextUrl.protocol + "//" + host)
  )
    return new NextResponse(null, { status: 403 });
  try {
    return NextResponse.json(await archiveStatus(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { error: "Archive status unavailable" },
      { status: 503 },
    );
  }
}
