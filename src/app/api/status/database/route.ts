import { PrismaClient } from "@prisma/client";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

let prisma: PrismaClient | undefined;

export async function GET() {
  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json({ status: "not_configured", message: "Set DATABASE_URL in .env." });
  }

  try {
    prisma ??= new PrismaClient();
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "healthy" });
  } catch {
    return NextResponse.json({ status: "disconnected", message: "Prisma could not connect to MySQL." });
  }
}
