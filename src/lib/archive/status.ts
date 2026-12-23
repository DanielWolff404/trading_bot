import { remaining } from "./policy";
import { readFileSync, existsSync } from "node:fs";
import { db } from "../learning/db";
import { latest } from "./verify";
import { cap, floor } from "./core";
import { symbols, framesFor } from "./universe";
import { z } from "zod";
const root = ".local/history-center/";
const worker = z.object({
  state: z.string().max(80),
  updated: z.number(),
  wake: z.number().nullable(),
  job: z.string().max(40).optional(),
});
type Summary = {
  symbol: string;
  frame: string;
  startDay: string | null;
  lastDay: string | null;
  total: bigint;
  pages: bigint;
};
export async function archiveStatus() {
  const meta = existsSync(root + "worker.json")
    ? worker.parse(JSON.parse(readFileSync(root + "worker.json", "utf8")))
    : null;
  const quality = latest();
  const counts = await db.$queryRaw<
    Summary[]
  >`SELECT symbol,frame,MIN(firstDay) startDay,MAX(lastDay) lastDay,CAST(SUM(DevBatch.rows) AS UNSIGNED) total,COUNT(*) pages FROM DevBatch WHERE state='stored' GROUP BY symbol,frame`;
  const failed = await db.$queryRaw<
    {
      symbol: string;
      frame: string;
      through: string;
      state: string;
      issue: string;
      attempts: number;
    }[]
  >`SELECT symbol,frame,through,state,issue,attempts FROM DevBatch WHERE state IN ('blocked','retry','deferred') ORDER BY updated DESC`;
  const storage = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SET SESSION information_schema_stats_expiry=0`;
    try {
      return await tx.$queryRaw<
        { bytes: bigint }[]
      >`SELECT CAST(COALESCE(SUM(data_length+index_length),0) AS UNSIGNED) bytes FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name IN ('DevBar','DevSession','DevBatch' ,'DevFx')`;
    } finally {
      await tx.$executeRaw`SET SESSION information_schema_stats_expiry=DEFAULT`;
    }
  });
  const candidates = existsSync(root + "candidates.json")
    ? z
        .array(
          z.object({
            text: z.string().regex(/^[A-Z]{1,6}$/),
            contracts: z.array(z.object({ symbol: z.string() })).optional(),
          }),
        )
        .parse(JSON.parse(readFileSync(root + "candidates.json", "utf8")))
        .filter((x) => x.contracts?.length === 1)
        .map((x) => x.text)
    : [];
  const minute = existsSync(root + "reconciliation.json")
    ? z
        .array(
          z.object({
            frame: z.enum(["1d", "1h", "4h", "15m"]),
            matchedDates: z.number(),
            differ: z.number(),
            max: z.number().nullable(),
          }),
        )
        .parse(JSON.parse(readFileSync(root + "reconciliation.json", "utf8")))
    : [];
  const streams = symbols.flatMap((symbol) =>
    framesFor(symbol).map((frame) => {
      const s = counts.find((x) => x.symbol === symbol && x.frame === frame);
      const from = s?.startDay ?? null;
      const progress = from
        ? (Date.parse(cap) - Date.parse(from) + 86400000) /
          (Date.parse(cap) - Date.parse(floor) + 86400000)
        : 0;
      return {
        symbol,
        frame,
        from,
        to: s?.lastDay ?? null,
        rows: Number(s?.total ?? 0),
        pages: Number(s?.pages ?? 0),
        progress,
      };
    }),
  );
  const version = existsSync(root + "version.json")
    ? z
        .object({
          version: z.string().regex(/^[a-f0-9]{64}$/),
          pages: z.number(),
          days: z.number(),
          bridged: z.number(),
          missing: z.number(),
        })
        .parse(JSON.parse(readFileSync(root + "version.json", "utf8")))
    : null;
  const runnable = streams.filter(
    (s) =>
      !failed.some(
        (f) =>
          f.frame === s.frame && f.symbol === s.symbol && f.state !== "retry",
      ),
  );
  const pending = remaining(runnable);
  const excluded = streams.length - runnable.length;
  const eta =
    meta &&
    ["Pacing", "Collecting", "Verifying"].includes(meta.state) &&
    !failed.some((f) => f.state === "retry") &&
    pending
      ? Math.max(Date.now(), meta.wake ?? 0) + Math.ceil(pending / 54) * 600000
      : null;
  return {
    version,
    pending,
    excluded,
    eta,
    candidates,
    minute,
    meta,
    streams,
    failed,
    bytes: Number(storage[0].bytes),
    quality,
    cap,
    floor,
  };
}
export type ArchiveStatus = Awaited<ReturnType<typeof archiveStatus>>;
