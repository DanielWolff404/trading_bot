import { NextRequest, NextResponse } from "next/server";
import { fromMarketWorker } from "@/lib/ibkr/market-ipc";
import { marketRequest } from "@/lib/ibkr/market-types";

export async function POST(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  if (!/^(?:127\.0\.0\.1|localhost)(?::[0-9]+)?$/.test(host) ||
      (origin && origin !== `${request.nextUrl.protocol}//${host}`)) {
    return NextResponse.json({ message: "Use the local dashboard for market data." }, { status: 403 });
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return NextResponse.json({ message: "Send the request as JSON." }, { status: 415 });
  }
  const input = marketRequest.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ message: "Invalid stock, search, or chart range." }, { status: 400 });
  try {
    return NextResponse.json(await fromMarketWorker(input.data));
  } catch (error) {
    return NextResponse.json({ message: error instanceof Error ? error.message : "Market data unavailable." }, { status: 503 });
  }
}
