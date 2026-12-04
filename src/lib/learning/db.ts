import { PrismaClient } from "@prisma/client";

const globalDb = globalThis as typeof globalThis & { learningPrisma?: PrismaClient };
export const db = globalDb.learningPrisma ??= new PrismaClient();
if (process.env.NODE_ENV !== "production") globalDb.learningPrisma = db;
