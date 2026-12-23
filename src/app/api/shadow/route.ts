import { readFileSync } from "node:fs";
import { restore, root } from "@/lib/shadow/store";
import { db } from "@/lib/learning/db";
import { symbols } from "@/lib/research/v2-data";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const replay = new URL(request.url).searchParams.get("mode") === "replay";
  const book = replay
    ? JSON.parse(readFileSync(root + "replay.json", "utf8"))
    : restore().book;
  const ai = replay
    ? []
    : await Promise.all(
        symbols.map(async (symbol) => {
          const row = await db.grokSignal
            .findFirst({
              where: { symbol },
              orderBy: { dataTimestamp: "desc" },
              select: { reasoning: true, dataTimestamp: true },
            })
            .catch(() => null);
          if (!row || /xai-|bearer\s|api[_ -]?key/i.test(row.reasoning))
            return null;
          return {
            symbol,
            time: row.dataTimestamp,
            summary: row.reasoning.slice(0, 320),
          };
        }),
      );
  return Response.json(
    { book, ai: ai.filter(Boolean) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
