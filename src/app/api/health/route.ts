import { NextResponse } from "next/server";
import { getLogger } from "@/lib/logger";

const logger = getLogger("health");

export const dynamic = "force-dynamic";

export async function GET() {
  logger.info("Health check called");
  return NextResponse.json(
    {
      status: "ok",
      timestamp: new Date().toISOString(),
      version: "0.1.0",
    },
    { status: 200 }
  );
}
