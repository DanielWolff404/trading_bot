import { reviewTjr } from "@/lib/learning/tjr";
import { tjrDraft, saveTjr } from "@/lib/learning/tjr-store";
import { answerCourseQuestion, educationInput } from "@/lib/learning/education";
import { retrieveKnowledge } from "@/lib/learning/knowledge";
import { topicSchema } from "@/lib/learning/knowledge-evidence";
import baseline from "@/research-baseline.json";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { GrokApiError } from "@/lib/grok/client";
import { grokSettingsSchema, GrokLimitError } from "@/lib/grok/usage";
import { stockSchema, timeframes } from "@/lib/ibkr/market-types";
import { activateStrategy, archiveStrategy, analyze, researchRisk, reviewBacktest, runBacktest, saveStrategy, scanWatchlist, verifiedStock } from "@/lib/learning/analysis";
import { historyCoverage, syncHistory } from "@/lib/research/history";
import { riskSettings } from "@/lib/research/risk";
import { consolidateFindings } from "@/lib/learning/course-summary";
import { LearningError } from "@/lib/learning/import";
import { auditSavedFinding, dashboard, db, enqueueLearning, importMissingTranscriptFiles, importSource, knowledgeFindings, learningProgress, savedRuns, savedStrategies, review, setLearningPaused, updateLearningGrokSettings } from "@/lib/learning/store";
import { wakeLearningWorker } from "@/lib/learning/worker";
import { collectionId, costsSchema, reviewSchema, sectionSchema, selectionBatchSize } from "@/lib/learning/types";

import { analyzePlaylist, queueAllMissingTranscripts, queuePlaylistTranscripts, queueYouTube, saveDraftStrategy, transcriptExport, youtubeImports } from "@/lib/learning/playlist-jobs";
import { savedFindingSelection, saveFindingSelection } from "@/lib/learning/selection";
import { verifyYouTube } from "@/lib/learning/youtube";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const id = z.string().cuid();
const playlistId = z.string().regex(/^[\w-]{10,100}$/);
const exportQuery = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("playlist"), id: playlistId }),
  z.object({ kind: z.literal("video"), id: z.string().regex(/^[\w-]{11}$/) }),
]);
const ruleIds = z.array(id).max(10).refine((ids) => new Set(ids).size === ids.length);
const payload = z.discriminatedUnion("action", [
  educationInput.extend({ action: z.literal("askCourse"), shareEvidence: z.literal(true) }),
  z.object({ action: z.literal("saveFindingSelection"), clear: z.boolean(),
    add: z.array(id), remove: z.array(id) })
    .refine(({ add, remove }) => add.length + remove.length <= selectionBatchSize),
  z.object({ action: z.literal("learn"), id }),
  z.object({ action: z.literal("saveGrokSettings"), settings: grokSettingsSchema, confirmedFromBudgetUsd: z.number().nonnegative().optional() }),
  z.object({ action: z.literal("queueYouTube"), url: z.string().trim().max(1000), kind: z.enum(["playlist", "video"]), authorized: z.literal(true) }),
  z.object({ action: z.literal("extractPlaylist"), id: playlistId, retry: z.boolean(), authorized: z.literal(true) }),
  z.object({ action: z.literal("importAllMissingTranscripts"), authorized: z.literal(true) }),
  z.object({ action: z.literal("analyzePlaylist"), id: playlistId, authorized: z.literal(true) }),
  z.object({ action: z.literal("saveDraftStrategy"), id }),
  z.object({ action: z.literal("learnAll") }),
  z.object({ action: z.literal("retryLearning"), id: id.optional() }),
  z.object({ action: z.literal("setLearningPaused"), paused: z.boolean() }),
  z.object({ action: z.literal("verifyYouTube") }),
  z.object({ action: z.literal("auditSavedFinding"), id }),
  reviewTjr,
  z.object({ action: z.literal("review"), rule: reviewSchema }),
  z.object({ action: z.literal("analysis"), stock: stockSchema, ruleIds, shareData: z.boolean(), strategyId: id.optional() }),
  z.object({ action: z.literal("saveStrategy"), name: z.string().trim().min(1).max(100), ruleIds, previousVersionId: id.optional(), targetR: z.number().positive().max(20).optional() }),
  z.object({ action: z.literal("backtest"), stock: stockSchema, ruleIds, costs: costsSchema, strategyId: id.optional(),
    start: z.iso.datetime().optional(), end: z.iso.datetime().optional(), initialEquity: z.number().positive().max(100_000_000).optional(), tuneStop: z.boolean().optional(), executionTimeframe: z.enum(timeframes).optional() })
    .refine(({ start, end }) => !start || !end || Date.parse(start) < Date.parse(end)),
  z.object({ action: z.literal("syncHistory"), stock: stockSchema, timeframe: z.enum(timeframes), end: z.iso.datetime().optional() }),
  z.object({ action: z.literal("archiveStrategy"), id }),
  z.object({ action: z.literal("activateStrategy"), id, active: z.boolean() }),
  z.object({ action: z.literal("scanWatchlist"), id, stocks: stockSchema.array().min(1).max(16)
    .refine((stocks) => new Set(stocks.map(({ conId }) => conId)).size === stocks.length) }),
  z.object({ action: z.literal("saveRisk"), settings: riskSettings }),
  z.object({ action: z.literal("reviewBacktest"), id, shareAggregates: z.literal(true) }),
]);

function allowed(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  return /^(?:127\.0\.0\.1|localhost)(?::[0-9]+)?$/.test(host) &&
    request.headers.get("sec-fetch-site") !== "cross-site" &&
    (request.method === "GET" ? !origin || origin === `${request.nextUrl.protocol}//${host}` :
      origin === `${request.nextUrl.protocol}//${host}`);
}

function fail(error: unknown) {
  if (error instanceof LearningError || error instanceof GrokApiError || error instanceof GrokLimitError) {
    return NextResponse.json({ message: error.message }, { status: error instanceof GrokLimitError ? 429 : error.status });
  }
  if (error instanceof z.ZodError) return NextResponse.json({ message: "Check the submitted fields." }, { status: 400 });
  return NextResponse.json({ message: "Learning data is unavailable. Verify MySQL connectivity and that the learning migration is applied." }, { status: 503 });
}

export async function GET(request: NextRequest) {
  if (!allowed(request)) return NextResponse.json({ message: "Use the local dashboard." }, { status: 403 });
  try {
    const params = request.nextUrl.searchParams;
    if (params.has("tjrDraft")) {
      const { rules, version, saved } = await tjrDraft();
      return NextResponse.json({ rules, version, available: Boolean(saved && !saved.archivedAt) });
    }
    if (params.has("backtestRun")) {
      const run = await db.learningBacktest.findFirst({ where: { id: id.parse(params.get("backtestRun")), collectionId } });
      if (!run) throw new LearningError("Backtest unavailable.", 404);
      return NextResponse.json(run, { headers: { "Cache-Control": "no-store" } });
    }
    if (params.has("coverage")) return NextResponse.json(await historyCoverage(z.coerce.number().int().positive().parse(params.get("coverage"))), { headers: { "Cache-Control": "no-store" } });
    if (params.has("risk")) return NextResponse.json({ risk: await researchRisk() }, { headers: { "Cache-Control": "no-store" } });
    if (params.has("research")) {
      const [risk, decisions] = await Promise.all([
        researchRisk(),
        db.researchDecision.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
      ]);
      return NextResponse.json({ risk, decisions }, { headers: { "Cache-Control": "no-store" } });
    }
    if (params.has("transcriptSource")) {
      const sourceId = id.parse(params.get("transcriptSource"));
      const source = await db.learningSource.findFirst({
        where: { id: sourceId, collectionId, kind: { in: ["video", "transcript"] } },
        select: { sections: true, rawTranscript: true },
      });
      const sections = source ? sectionSchema.array().parse(source.sections) : [];
      if (!sections.length) throw new LearningError("Transcript unavailable.", 404);
      const text = source?.rawTranscript ?? sections.map((section) =>
        (section.seconds !== null ? `${section.locator}\n` : "") + section.text).join("\n");
      return new NextResponse(text, { headers: {
        "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="transcript-${sourceId}.txt"`,
      } });
    }
    if (params.has("format")) {
      const format = z.enum(["txt", "json", "preview"]).parse(params.get("format"));
      const target = exportQuery.parse({ kind: params.get("kind"), id: params.get("id") });
      const transcripts = await transcriptExport(target.id, target.kind);
      if (!transcripts.length) throw new LearningError("No transcripts available to export.", 404);
      if (format === "preview") return NextResponse.json({ text: transcripts[0].text.slice(0, 4000) }, { headers: { "Cache-Control": "no-store" } });
      const body = format === "json" ? JSON.stringify(transcripts, null, 2) :
        transcripts.map(({ title, url, text, rawText }) => [title, url, rawText ?? text].join("\n")).join("\n\n");
      return new NextResponse(body, { headers: { "Cache-Control": "no-store",
        "Content-Type": format === "json" ? "application/json" : "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="youtube-${target.id}.${format}"`,
      } });
    }
    const view = params.get("view");
    const headers = { "Cache-Control": "no-store" };
    if (view === "selection") return NextResponse.json(await savedFindingSelection(), { headers });
    if (view === "progress") {
      const [progress, imports] = await Promise.all([learningProgress(), youtubeImports()]);
      return NextResponse.json({ ...progress, imports }, { headers });
    }
    if (view === "knowledge") {
      const topic = params.get("topic");
      if (topic !== null) return NextResponse.json({ evidence: await retrieveKnowledge([topicSchema.parse(topic)]) }, { headers });
      const findings = await knowledgeFindings();
      return NextResponse.json({ findings, knowledge: consolidateFindings(findings) }, { headers });
    }
    if (view === "scanner") return NextResponse.json({ strategies: await savedStrategies() }, { headers });
    if (view === "journal") return NextResponse.json({ runs: await savedRuns() }, { headers });
    if (view === "builder" || view === "library" || view === "backtest" || view === "analysis") {
      const [findings, strategies, runs] = await Promise.all([
        knowledgeFindings(), savedStrategies(), view === "library" || view === "backtest" ? savedRuns() : undefined,
      ]);
      return NextResponse.json({ findings, strategies, ...(runs ? { runs } : {}) }, { headers });
    }
    const [learning, imports] = await Promise.all([dashboard(), youtubeImports()]);
    return NextResponse.json({ ...learning, imports }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return fail(error); }
}

export async function POST(request: NextRequest) {
  if (!allowed(request)) return NextResponse.json({ message: "Submit from the local dashboard." }, { status: 403 });
  try {
    const type = request.headers.get("content-type") ?? "";
    if (type.startsWith("multipart/form-data;")) {
      const limit = 9 * 1024 * 1024;
      const length = Number(request.headers.get("content-length"));
      if (!length || length > limit) throw new LearningError("Upload exceeds the request size limit.", 413);
      const form = await request.formData();
      const kind = form.get("kind");
      if (kind === "bulkTranscripts") {
        const result = await importMissingTranscriptFiles(form);
        wakeLearningWorker();
        return NextResponse.json(result);
      }
      if (kind === "playlist") {
        if (form.get("authorized") !== "yes") throw new LearningError("Confirm permission to import this playlist.");
        await queueYouTube(z.string().trim().max(1000).parse(form.get("url")), kind);
        return NextResponse.json({ queued: true }, { status: 202 });
      }
      if (kind === "video" && !form.get("sourceId") && !String(form.get("text") ?? "").trim()) {
        const file = form.get("file");
        if (!(file instanceof File && file.size)) {
          if (form.get("authorized") !== "yes") throw new LearningError("Confirm permission to import this video.");
          await queueYouTube(z.string().trim().max(1000).parse(form.get("url")), kind);
          return NextResponse.json({ queued: true }, { status: 202 });
        }
      }
      const result = await importSource(form);
      wakeLearningWorker();
      return NextResponse.json(result ?? { ok: true });
    }
    if (type.split(";")[0] !== "application/json") throw new LearningError("Unsupported request type.", 415);
    const length = Number(request.headers.get("content-length"));
    if (!length || length > 16_384) throw new LearningError("Invalid request size.", 413);
    const input = payload.parse(await request.json().catch(() => null));
    if (baseline.closed && (
      (input.action === "activateStrategy" && input.active) ||
      (input.action === "saveRisk" && !input.settings.killed) ||
      (input.action === "setLearningPaused" && !input.paused) ||
      ["learnAll", "retryLearning", "analyzePlaylist", "askCourse", "analysis",
        "reviewBacktest", "scanWatchlist", "backtest"].includes(input.action)
    )) return NextResponse.json({ message: "Research closed. This action is disabled." }, { status: 409 });
    switch (input.action) {
      case "askCourse": return NextResponse.json(await answerCourseQuestion(input));
      case "saveFindingSelection": return NextResponse.json(await saveFindingSelection(input.clear, input.add, input.remove));
      case "saveGrokSettings": {
        const settings = await updateLearningGrokSettings(input.settings, input.confirmedFromBudgetUsd);
        wakeLearningWorker();
        return NextResponse.json(settings);
      }
      case "queueYouTube": await queueYouTube(input.url, input.kind); return NextResponse.json({ ok: true }, { status: 202 });
      case "importAllMissingTranscripts": return NextResponse.json(await queueAllMissingTranscripts(), { status: 202 });
      case "extractPlaylist": return NextResponse.json(await queuePlaylistTranscripts(input.id, input.retry), { status: 202 });
      case "analyzePlaylist": return NextResponse.json(await analyzePlaylist(input.id), { status: 202 });
      case "saveDraftStrategy": return NextResponse.json(await saveDraftStrategy(input.id));
      case "verifyYouTube": return NextResponse.json(await verifyYouTube());
      case "learn": return NextResponse.json(await enqueueLearning(input.id), { status: 202 });
      case "learnAll": return NextResponse.json(await enqueueLearning(), { status: 202 });
      case "retryLearning": return NextResponse.json(await enqueueLearning(input.id, true), { status: 202 });
      case "setLearningPaused": await setLearningPaused(input.paused);
        wakeLearningWorker();
        break;
      case "saveStrategy": return NextResponse.json(await saveStrategy(input.name, input.ruleIds, input.previousVersionId, input.targetR));
      case "auditSavedFinding": await auditSavedFinding(input.id); break;
      case "reviewTjr": await saveTjr(input); break;
      case "review": await review(input.rule); break;
      case "analysis": return NextResponse.json(await analyze(input.stock, input.ruleIds, input.shareData, input.strategyId));
      case "backtest": return NextResponse.json(await runBacktest(input.stock, input.ruleIds, input.costs, input.strategyId, input.start, input.end, input.initialEquity, input.tuneStop, input.executionTimeframe));
      case "syncHistory": {
        try {
          return NextResponse.json(await syncHistory(await verifiedStock(input.stock), input.timeframe, input.end, true));
        } catch (error) {
          if (error instanceof LearningError) throw error;
          throw new LearningError("Historical sync failed. Check IBKR paper connection, historical permissions, pacing, and MySQL status.", 503);
        }
      }
      case "archiveStrategy": await archiveStrategy(input.id); break;
      case "activateStrategy": return NextResponse.json(await activateStrategy(input.id, input.active));
      case "scanWatchlist": return NextResponse.json(await scanWatchlist(input.id, input.stocks));
      case "saveRisk": return NextResponse.json(await db.researchRisk.upsert({
        where: { id: 1 }, create: { id: 1, settings: input.settings }, update: { settings: input.settings },
      }));
      case "reviewBacktest": return NextResponse.json(await reviewBacktest(input.id));
    }
    return NextResponse.json({ ok: true });
  } catch (error) { return fail(error); }
}
