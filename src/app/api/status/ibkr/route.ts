import { readFile } from "node:fs/promises";
import { type NextRequest, NextResponse } from "next/server";
import {
  ibkrStatusSchema,
  workerStatusMaxAgeMs,
  workerStatusPath,
} from "@/lib/ibkr/connection";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  if (!/^(?:127\.0\.0\.1|localhost)(?::[0-9]+)?$/.test(host) ||
      (origin && origin !== `${request.nextUrl.protocol}//${host}`)) {
    return NextResponse.json({ message: "Use the local dashboard for IBKR status." }, { status: 403 });
  }

  try {
    const raw: unknown = JSON.parse(await readFile(workerStatusPath, "utf8"));
    const status = ibkrStatusSchema.safeParse(raw);
    if (status.success) {
      const snapshotAge = Date.now() - Date.parse(status.data.timestamp);
      if (snapshotAge >= 0 && snapshotAge <= workerStatusMaxAgeMs) {
        return NextResponse.json(status.data, { headers: { "Cache-Control": "no-store" } });
      }
    }
  } catch (error) {
    if (!(error instanceof SyntaxError) &&
      !(error instanceof Error && "code" in error && error.code === "ENOENT")) {
      return NextResponse.json(
        { status: "error", message: "Failed to get IBKR status" },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({
    status: "not_initialized",
    connected: false,
    healthy: false,
    message: "IBKR worker is not reporting status",
    timestamp: new Date().toISOString(),
  });
}
