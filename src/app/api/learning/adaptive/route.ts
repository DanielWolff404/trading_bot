import baseline from "@/research-baseline.json";
import { NextRequest, NextResponse } from "next/server";

import { dashboard, command, control } from "@/lib/learning/adaptive";

export const dynamic = "force-dynamic";
function allowed(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  const origin = req.headers.get("origin");
  return (
    /^(?:127\.0\.0\.1|localhost)(?::[0-9]+)?$/.test(host) &&
    req.headers.get("sec-fetch-site") !== "cross-site" &&
    ((req.method === "GET" && !origin) ||
      origin === req.nextUrl.protocol + "//" + host)
  );
}

export function GET(req: NextRequest) {
  if (!allowed(req)) return new NextResponse(null, { status: 403 });
  return NextResponse.json(dashboard(), {
    headers: { "Cache-Control": "no-store" },
  });
}
export async function POST(req: NextRequest) {
  if (baseline.closed) return NextResponse.json({ message: "Research closed. Assessment jobs are disabled." }, { status: 409 });
  if (!allowed(req)) return new NextResponse(null, { status: 403 });
  const input = command.safeParse(await req.json().catch(() => null));
  if (!input.success || input.data.action === "tick")
    return new NextResponse(null, { status: 400 });
  try {
    await control(input.data);
    return GET(req);
  } catch {
    return NextResponse.json(
      { message: "Busy or missing baseline. Check the course and retry." },
      { status: 409 },
    );
  }
}
