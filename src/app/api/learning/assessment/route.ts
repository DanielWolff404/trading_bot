import baseline from "@/research-baseline.json";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { configManager } from "@/config";
import { cost, history, step } from "@/lib/learning/exam";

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
  const model = configManager.getGrokConfig().model;
  return NextResponse.json(
    { runs: history(), estimate: cost(model, 120), batch: cost(model, 10) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function POST(req: NextRequest) {
  if (baseline.closed) return NextResponse.json({ message: "Research closed. Assessment jobs are disabled." }, { status: 409 });
  if (!allowed(req)) return new NextResponse(null, { status: 403 });
  const body = z
    .object({
      action: z.enum(["start", "resume", "tick", "retest"]),
      id: z.string().uuid().optional(),
    })
    .safeParse(await req.json().catch(() => null));
  if (!body.success || (!body.data.id && body.data.action !== "start"))
    return new NextResponse(null, { status: 400 });
  try {
    await step(body.data.action, body.data.id);
    return GET(req);
  } catch {
    return NextResponse.json(
      {
        message:
          "Assessment busy or stopped. Check local safety settings, provider and budget before retrying.",
      },
      { status: 409 },
    );
  }
}
