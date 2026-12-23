const mockBatches: number[][] = [];

jest.mock("../src/lib/learning/db", () => {
  const url = process.env.YOUTUBE_TEST_DATABASE_URL;
  if (!url) return jest.requireActual("../src/lib/learning/db");
  if (!/^\/ghost_youtube_test\w*$/.test(new URL(url).pathname)) {
    throw new Error("Use a disposable ghost_youtube_test database.");
  }
  const { PrismaClient } = jest.requireActual("@prisma/client") as typeof import("@prisma/client");
  return { db: new PrismaClient({ datasources: { db: { url } } }) };
});
jest.mock("unpdf", () => ({}));
jest.mock("../src/lib/grok/usage", () => ({
  ...jest.requireActual("../src/lib/grok/usage"),
  getGrokSettings: (perDay: number) => ({ perDay, batchSize: 3 }),
}));
jest.mock("../src/lib/grok/client", () => ({
  ...jest.requireActual("../src/lib/grok/client"),
  initializeGrokClient: () => ({ structured: async (name: string, _schema: unknown, prompt: string) => {
    if (name === "learning_evidence") {
      const { candidates } = JSON.parse(prompt) as { candidates: { candidate: number }[] };
      return { verdicts: candidates.map(({ candidate }) => ({ candidate, support: "direct", relations: [], condition: null })) };
    }
    const { sections } = JSON.parse(prompt) as { sections: { section: number; excerpts: string[] }[] };
    mockBatches.push(sections.map(({ section }) => section));
    const finding = { category: "strategy", provenance: "source", excerpt: 0,
      statement: "Wait for confirmation before entering.", relationships: [] };
    return sections.map(({ section, excerpts }) => ({
      section, findings: mockBatches.length === 1 && section === 1 ? [finding, { ...finding, excerpt: 999 }] :
        excerpts.some((excerpt) => excerpt.includes("Wait for confirmation")) ? [finding] : [],
    }));
  } }),
}));

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { activateStrategy } from "../src/lib/learning/analysis";
import { GET, POST } from "../src/app/api/learning/route";
import { db } from "../src/lib/learning/db";
import { processYouTubeJob } from "../src/lib/learning/playlist-jobs";
import { collectionId } from "../src/lib/learning/types";
import { collection, processLearningSectionBatch } from "../src/lib/learning/store";

const testUrl = process.env.YOUTUBE_TEST_DATABASE_URL;
const integration = testUrl ? describe : describe.skip;
const playlist = "PLintegration";
const first = "abcdefghijk";
const missing = "ABCDEFGHIJK";
const home = "http://localhost:3001";
const endpoint = `${home}/api/learning`;

async function command(payload: object) {
  const body = JSON.stringify(payload);
  return POST(new NextRequest(endpoint, { method: "POST", body, headers: {
    host: "localhost:3001", origin: home, "content-type": "application/json",
    "content-length": String(Buffer.byteLength(body)),
  } }));
}

integration("YouTube importer with MySQL", () => {
  let directory: string;
  const environment = process.env;
  const fetchOriginal = global.fetch;

  beforeAll(async () => {
    if (await db.importJob.count()) throw new Error("Use an empty MySQL test database.");
    directory = await mkdtemp(join(tmpdir(), "ghost-caption-test-"));
    const executable = join(directory, "yt-dlp-fixture");
    const captions = "WEBVTT\n\n00:00:04.500 --> 00:00:06.000\n<c>Wait for confirmation from the completed candle before entering.</c>\n\n00:00:06.000 --> 00:00:07.000\nWait for confirmation from the completed candle before entering. Then consider the setup.";
    await writeFile(executable, `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
if (!args.includes("--skip-download") || !args.includes("--ignore-config") ||
    args.at(-1) !== "https://www.youtube.com/watch?v=${first}" ||
    process.env.YOUTUBE_API_KEY || process.env.DATABASE_URL) process.exit(1);
if (args.includes("--dump-single-json")) {
  console.log(JSON.stringify({ availability: "public", subtitles: { en: [{ ext: "vtt" }] } }));
} else {
  if (!args.includes("--write-subs") || !args.includes("en")) process.exit(1);
  fs.writeFileSync("caption.en.vtt", ${JSON.stringify(captions)});
}
`, { mode: 0o700 });
    process.env = { ...environment, YOUTUBE_API_KEY: "fixture",
      YT_DLP_PATH: executable, XAI_API_KEY: "fixture", XAI_MODEL: "grok-4.3" };
    global.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/playlists")) return Response.json({ items: [{ snippet: { title: "Course", description: "Test course" } }] });
      if (url.pathname.endsWith("/playlistItems")) {
        const secondPage = url.searchParams.has("pageToken");
        return Response.json({ items: [{
          contentDetails: { videoId: secondPage ? first : missing }, snippet: { position: secondPage ? 0 : 1 },
        }], pageInfo: { totalResults: 2 }, ...(!secondPage && { nextPageToken: "second" }) });
      }
      if (url.pathname.endsWith("/videos")) return Response.json({
        items: url.searchParams.get("id")?.split(",").includes(first) ? [{
          id: first, snippet: { title: "Lesson", description: "A lesson", publishedAt: "2020-01-01", thumbnails: {} },
          contentDetails: { duration: "PT3M" },
        }] : [],
      });
      throw new Error("Unexpected network request");
    });
  });
  afterAll(async () => {
    await db.$disconnect();
    process.env = environment;
    global.fetch = fetchOriginal;
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  async function releaseCooldown() {
    await db.importJob.updateMany({ where: { status: { in: ["completed", "failed", "unavailable"] } },
      data: { updatedAt: new Date(Date.now() - 3000) } });
  }

  test("queues a paginated playlist, extracts subtitles, exports and saves a Grok draft", async () => {
    const payload = { action: "queueYouTube", kind: "playlist",
      url: `https://www.youtube.com/playlist?list=${playlist}`, authorized: true };
    expect((await command({ ...payload, authorized: false })).status).toBe(400);
    expect((await command({ ...payload, url: "https://youtube.com.example.org/playlist?list=PLintegration" })).status).toBe(400);
    expect((await command(payload)).status).toBe(202);
    expect((await command(payload)).status).toBe(202);
    expect(await db.importJob.count()).toBe(1);

    await processYouTubeJob();
    expect(await db.youTubePlaylist.findUnique({ where: { id: playlist } })).toMatchObject({
      description: "Test course", videoIds: [{ id: first, position: 0 }, { id: missing, position: 1 }],
    });
    expect(await db.youTubeVideo.count()).toBe(2);

    expect((await command({ action: "importAllMissingTranscripts", authorized: false })).status).toBe(400);
    expect((await command({ action: "importAllMissingTranscripts", authorized: true })).status).toBe(202);
    // Simulate a worker restart after it claimed the video and before it saved captions.
    await db.importJob.update({ where: { id: `video:${first}` },
      data: { status: "processing", lease: "abandoned", attempts: 1, updatedAt: new Date(0) } });
    for (let index = 0; index < 2; index++) {
      await releaseCooldown();
      await processYouTubeJob();
    }
    expect(await db.importJob.findUnique({ where: { id: `video:${first}` } })).toMatchObject({
      status: "completed", attempts: 2, lease: null,
    });
    expect(await db.importJob.findUnique({ where: { id: `video:${missing}` } })).toMatchObject({ status: "unavailable" });
    const video = await db.youTubeVideo.findUniqueOrThrow({ where: { id: first } });
    const download = await GET(new NextRequest(`${endpoint}?kind=playlist&id=${playlist}&format=json`, {
      headers: { host: "localhost:3001" },
    }));
    expect(download.status).toBe(200);
    expect(await download.json()).toMatchObject([{
      id: first, position: 0, text: "Wait for confirmation from the completed candle before entering.\nThen consider the setup.",
      rawText: expect.stringContaining("<c>Wait for confirmation"),
      sections: [{ seconds: 4 }, { seconds: 6 }],
    }]);

    expect(await db.learningSource.findUnique({ where: { id: video.sourceId! } })).toMatchObject({ status: "queued" });
    await processLearningSectionBatch();
    expect(await db.learningFinding.findMany({ where: { sourceId: video.sourceId! } })).toMatchObject([
      { educationalReview: { status: "pending" }, approval: "draft" },
    ]);
    expect(await db.learningAnalysis.findMany({ where: { sourceId: video.sourceId! } })).toMatchObject([{ start: 1 }]);
    await processLearningSectionBatch();
    expect(mockBatches).toEqual([[1, 2], [1]]);
    expect(await db.learningAnalysis.findMany({ where: { sourceId: video.sourceId! }, orderBy: { start: "asc" } })).toMatchObject([
      { start: 0, end: 1, findings: [{ category: "strategy", seconds: 4, segmentId: `${video.sourceId}:0` }] },
      { start: 1, end: 2, findings: [] },
    ]);
    await processLearningSectionBatch();
    expect(await db.learningFinding.count({ where: { sourceId: video.sourceId! } })).toBe(1);
    const draft = { action: "saveDraftStrategy", id: video.sourceId };
    expect((await command(draft)).status).toBe(200);
    expect((await command(draft)).status).toBe(200);
    expect(await db.learningStrategy.count({ where: { draftSourceId: video.sourceId } })).toBe(1);
    const learned = await db.learningFinding.findFirstOrThrow({ where: { sourceId: video.sourceId! } });
    expect((await command({ action: "saveFindingSelection", add: [learned.id], remove: [], clear: false })).status).toBe(200);
    const awaiting = await db.youTubeVideo.findUniqueOrThrow({ where: { id: missing } });
    const form = new FormData();
    form.set("kind", "bulkTranscripts");
    form.set("authorized", "yes");
    form.set(`transcript:${awaiting.sourceId}`, new Blob(["0.044 sekunderWait for confirmation from the completed candle before entering."], { type: "text/plain" }), "lesson.txt");
    const headers = { host: "localhost:3001", origin: home, "content-length": "512" };
    const manual = await POST(new NextRequest(endpoint, { method: "POST", body: form, headers }));
    expect(manual.status).toBe(200);
    expect(await manual.json()).toEqual({ imported: 1 });
    expect(await db.learningSource.findUnique({ where: { id: awaiting.sourceId! } })).toMatchObject({
      status: "queued", rawTranscript: expect.stringContaining("0.044 sekunder"), sections: [{ seconds: 4 }],
    });
    const original = await GET(new NextRequest(`${endpoint}?transcriptSource=${awaiting.sourceId}`, {
      headers: { host: "localhost:3001" },
    }));
    expect(await original.text()).toBe("0.044 sekunderWait for confirmation from the completed candle before entering.");
    await processLearningSectionBatch();
    expect(await db.learningFinding.findMany({ where: { selectedForStrategy: true }, select: { id: true } }))
      .toEqual([{ id: learned.id }]);
    expect((await command({ action: "saveFindingSelection", add: [], remove: [], clear: true })).status).toBe(200);
    const dashboard = await GET(new NextRequest(endpoint, { headers: { host: "localhost:3001" } }));
    expect((await dashboard.json()).courseSummaries).toMatchObject([{
      concepts: [{ statements: ["Wait for confirmation before entering."], findingIds: [expect.any(String), expect.any(String)] }],
      links: [{ kind: "duplicate" }],
    }]);
  });
  test("backs off on temporary YouTube errors and resumes the same job", async () => {
    const id = "PLretryIntegration";
    jest.mocked(global.fetch).mockResolvedValueOnce(Response.json({}, { status: 429 }));
    expect((await command({
      action: "queueYouTube", kind: "playlist",
      url: `https://www.youtube.com/playlist?list=${id}`, authorized: true,
    })).status).toBe(202);
    await releaseCooldown();
    await processYouTubeJob();
    const key = `playlist:${id}`;
    const waiting = await db.importJob.findUniqueOrThrow({ where: { id: key } });
    expect(waiting).toMatchObject({ status: "pending", attempts: 1, lease: null });
    expect(waiting.availableAt.getTime()).toBeGreaterThan(Date.now());
    await processYouTubeJob();
    expect((await db.importJob.findUniqueOrThrow({ where: { id: key } })).attempts).toBe(1);

    await db.importJob.update({ where: { id: key }, data: { availableAt: new Date(0) } });
    await processYouTubeJob();
    expect(await db.importJob.findUniqueOrThrow({ where: { id: key } })).toMatchObject({
      status: "completed", attempts: 2, progress: 2, total: 2,
    });
  });

  test("persists unique verified selections without calling Grok or changing evidence", async () => {
    await collection();
    const source = await db.learningSource.create({ data: {
      collectionId, title: "Selection fixture", kind: "notes", status: "studied", sections: [],
    } });
    const data = { sourceId: source.id, category: "entry", provenance: "source", locator: "Section 1",
      statement: "Selection evidence", quotation: "Test transcript fixture.", verification: { support: "direct" } };
    const first = await db.learningFinding.create({ data });
    const pending = await db.learningFinding.create({ data: { ...data, verification: { support: "inference" } } });
    const selected = async () => {
      const response = await GET(new NextRequest(`${endpoint}?view=selection`, { headers: { host: "localhost:3001" } }));
      expect(response.status).toBe(200);
      return (await response.json()).ids;
    };
    const save = (add: string[] = [], remove: string[] = [], clear = false) =>
      command({ action: "saveFindingSelection", add, remove, clear });
    const grokCalls = mockBatches.length;
    expect((await save([first.id, pending.id])).status).toBe(422);
    expect(await selected()).toEqual([]);
    expect((await save([first.id, first.id])).status).toBe(200);
    expect((await save([first.id])).status).toBe(200);
    await db.$disconnect();
    const next = await db.learningFinding.create({ data });
    expect(await selected()).toEqual([first.id]);
    expect((await save([next.id], [first.id])).status).toBe(200);
    expect(await selected()).toEqual([next.id]);
    await db.learningFinding.update({ where: { id: next.id }, data: { approval: "rejected" } });
    const staleReview = await command({ action: "review", rule: {
      id: next.id, revision: next.revision, approval: "approved", reviewedText: next.statement, condition: null,
    } });
    expect(staleReview.status).toBe(422);
    expect(await selected()).toEqual([next.id]);
    expect((await save([], [], true)).status).toBe(200);
    expect(await selected()).toEqual([]);
    expect(await db.learningFinding.findUnique({ where: { id: first.id } })).toEqual(first);
    expect(mockBatches).toHaveLength(grokCalls);
  });

  test("requires supported rules, blocks activation during closure, and preserves archived version snapshots", async () => {
    await collection();
    const source = await db.learningSource.create({ data: {
      collectionId, title: "Strategy evidence fixture", kind: "notes", status: "studied", sections: [],
    } });
    const bullish = { kind: "event", timeframe: "1m", event: "bullishBOS", lookback: 3 };
    const fixtures = [
      { category: "entry", condition: { ...bullish, direction: "BUY" } },
      { category: "exit", condition: { ...bullish, event: "bearishBOS" } },
      { category: "invalidation", condition: { ...bullish, event: "bearishIFVG" } },
      { category: "risk", condition: { kind: "stop", percent: 5 } },
    ];
    const findings = await Promise.all(fixtures.map((fixture) => db.learningFinding.create({ data: {
      ...fixture, sourceId: source.id, provenance: "source", locator: "Section 1", statement: fixture.category,
      quotation: "Test transcript fixture.", approval: "approved", verification: { version: 1, support: "direct" },
    } })));
    const ruleIds = findings.map(({ id }) => id);
    const save = { action: "saveStrategy", name: "Strategy fixture", ruleIds, targetR: 2 };
    await db.learningFinding.update({ where: { id: ruleIds[0] }, data: { verification: { support: "unsupported" } } });
    expect((await command(save)).status).toBe(422);
    await db.learningFinding.update({ where: { id: ruleIds[0] }, data: { verification: { version: 1, support: "direct" } } });
    const saved = await command(save);
    expect(saved.status).toBe(200);
    const draft = await saved.json();
    expect(draft).toMatchObject({ activatedAt: null, archivedAt: null, ruleSnapshot: { strategy: { targetR: 2 } } });
    const activate = { action: "activateStrategy", id: draft.id, active: true };
    expect((await command(activate)).status).toBe(409);
    expect((await db.learningStrategy.findUniqueOrThrow({ where: { id: draft.id } })).activatedAt).toBeNull();
    expect((await command({ action: "archiveStrategy", id: draft.id })).status).toBe(200);
    expect((await command(activate)).status).toBe(409);
    await expect(activateStrategy(draft.id, true)).rejects.toMatchObject({ status: 422 });
    const next = await command({ ...save, previousVersionId: draft.id });
    expect(await next.json()).toMatchObject({ previousVersionId: draft.id, activatedAt: null });
    expect(await db.learningStrategy.findUniqueOrThrow({ where: { id: draft.id } })).toMatchObject({
      archivedAt: expect.any(Date), activatedAt: null, ruleSnapshot: draft.ruleSnapshot,
    });
  });

});
