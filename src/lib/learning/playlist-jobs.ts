import { randomUUID } from "node:crypto";
import type { ImportJob, Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { LearningError, youtubeSource } from "./import";
import { collection, enqueueLearning, saveYouTubeSource, withCollectionLock } from "./store";
import { extractSubtitles } from "./subtitles";
import { collectionId, sectionSchema } from "./types";
import { hasYouTubeMetadataCredentials, playlistMetadata, videoMetadata } from "./youtube";

const active = ["pending", "importing", "processing"];
const running = ["importing", "processing"];
const maxAttempts = 3;
const leaseTime = 120_000;
const stale = () => new Date(Date.now() - leaseTime);
const jobId = (kind: string, target: string) => `${kind}:${target}`;
const entriesSchema = z.array(z.object({ id: z.string().regex(/^[\w-]{11}$/), position: z.number().int().nonnegative() }));
const videoLink = (id: string) => youtubeSource(`https://youtu.be/${id}`, "video");

async function enqueue(tx: Prisma.TransactionClient, kind: string, target: string, retry = false, autoAnalyze = false) {
  const id = jobId(kind, target);
  const existing = await tx.importJob.findUnique({ where: { id } });
  if (existing && (active.includes(existing.status) || (kind === "video" && !retry && ["completed", "failed", "unavailable"].includes(existing.status)))) {
    if (autoAnalyze && !existing.autoAnalyze && active.includes(existing.status)) {
      return tx.importJob.update({ where: { id }, data: { autoAnalyze } });
    }
    return existing;
  }

  const state = { autoAnalyze, status: "pending", attempts: 0, progress: 0, total: 0, error: null, lease: null, availableAt: new Date() };
  return tx.importJob.upsert({ where: { id }, create: { id, kind, target, ...state }, update: state });
}

export async function queueYouTube(url: string, kind: "playlist" | "video") {
  const { id } = youtubeSource(url, kind);
  if (!hasYouTubeMetadataCredentials() && !(kind === "video" && await db.youTubeVideo.findUnique({ where: { id }, select: { duration: true } }).then((video) => video?.duration))) throw new LearningError("Set YOUTUBE_API_KEY to import YouTube metadata.", 503);
  await collection();
  return withCollectionLock((tx) => enqueue(tx, kind, id, kind === "video", kind === "video"));
}

export async function queuePlaylistTranscripts(id: string, retry: boolean) {
  return withCollectionLock(async (tx) => {
    const playlist = await tx.youTubePlaylist.findUnique({ where: { id } });
    if (!playlist) throw new LearningError("Import the playlist metadata first.", 404);
    for (const target of new Set(entriesSchema.parse(playlist.videoIds).map((entry) => entry.id))) {
      if (retry) {
        const job = await tx.importJob.findUnique({ where: { id: jobId("video", target) } });
        if (job?.status !== "failed") continue;
      }
      await enqueue(tx, "video", target, retry, true);
    }
    return { ok: true };
  });
}

export async function queueAllMissingTranscripts() {
  await collection();
  return withCollectionLock(async (tx) => {
    const missing = await tx.learningSource.findMany({
      where: { collectionId, kind: { in: ["video", "transcript"] }, status: "awaiting", youtubeId: { not: null } },
      select: { youtubeId: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    const ids = new Set(missing.flatMap(({ youtubeId }) => youtubeId ? [youtubeId] : []));
    for (const id of ids) await enqueue(tx, "video", id, true, true);
    return { queued: ids.size };
  });
}

export async function analyzePlaylist(id: string) {
  const playlist = await db.youTubePlaylist.findUnique({ where: { id } });
  if (!playlist) throw new LearningError("Playlist unavailable.", 404);
  const videos = await db.youTubeVideo.findMany({
    where: { id: { in: entriesSchema.parse(playlist.videoIds).map((entry) => entry.id) } }, select: { sourceId: true },
  });
  const ids = videos.flatMap(({ sourceId }) => sourceId ? [sourceId] : []);
  return enqueueLearning(undefined, false, ids);
}

async function claim() {
  return withCollectionLock(async (tx) => {
    const expired = { status: { in: running }, updatedAt: { lt: stale() } };
    await tx.importJob.updateMany({ where: { ...expired, attempts: { gte: maxAttempts } },
      data: { status: "failed", error: "The worker stopped before this import finished.", lease: null } });
    const inFlight = await tx.importJob.findFirst({ where: { status: { in: running }, updatedAt: { gte: stale() } } });
    if (inFlight) return;
    // Keep at least two seconds between jobs, including across worker processes.
    if (await tx.importJob.findFirst({
      where: { lease: null, status: { in: ["completed", "failed", "unavailable"] }, updatedAt: { gt: new Date(Date.now() - 2000) } },
    })) return;
    const job = await tx.importJob.findFirst({
      where: { OR: [{ status: "pending", availableAt: { lte: new Date() } }, expired] },
      orderBy: [{ availableAt: "asc" }, { id: "asc" }],
    });
    if (!job) return;
    return tx.importJob.update({ where: { id: job.id }, data: {
      lease: randomUUID(), attempts: { increment: 1 }, status: "importing", progress: 0, total: 0, error: null,
    } });
  });
}

async function updateClaim(tx: Prisma.TransactionClient, job: ImportJob, data: Prisma.ImportJobUpdateManyMutationInput) {
  const { count } = await tx.importJob.updateMany({ where: { id: job.id, lease: job.lease }, data });
  if (!count) throw new LearningError("Import lease expired.", 409);
}

async function importPlaylist(job: ImportJob) {
  const playlist = await playlistMetadata(job.target, (progress, total) => updateClaim(db, job, { progress, total }));
  const metadata = await videoMetadata(playlist.ids, () => updateClaim(db, job, { updatedAt: new Date() }));
  const link = youtubeSource(`https://www.youtube.com/playlist?list=${job.target}`, "playlist");
  await withCollectionLock(async (tx) => {
    await updateClaim(tx, job, { status: "completed", lease: null, progress: playlist.entries.length, total: playlist.entries.length });
    const source = await saveYouTubeSource(tx, "playlist", link, playlist.title.slice(0, 200), []);
    const lessons = new Map<string, string>();
    for (const id of playlist.ids) {
      const details = metadata.get(id);
      const child = await saveYouTubeSource(tx, "video", videoLink(id), details?.title.slice(0, 200) ?? `Unavailable video ${id}`, [], details, link.url, !details);
      const data = {
        sourceId: child.id, title: details?.title ?? child.title, description: details?.description ?? "",
        duration: details?.duration ?? null, thumbnails: details?.thumbnails ?? {},
      };
      await tx.youTubeVideo.upsert({ where: { id }, create: { id, ...data }, update: details ? data : { sourceId: child.id } });
      lessons.set(id, child.id);
    }
    await tx.learningSource.update({ where: { id: source.id }, data: { playlistLessons: playlist.ids.map((id) => lessons.get(id)!) } });
    const data = { sourceId: source.id, title: playlist.title, description: playlist.description, videoIds: playlist.entries };
    await tx.youTubePlaylist.upsert({ where: { id: job.target }, create: { id: job.target, ...data }, update: data });
  });
}

async function importVideo(job: ImportJob, extract: typeof extractSubtitles) {
  const id = job.target;
  const video = await db.youTubeVideo.findUnique({ where: { id } });
  if (!video?.duration) {
    const details = (await videoMetadata([id])).get(id);
    await withCollectionLock(async (tx) => {
      await updateClaim(tx, job, { status: details ? "processing" : "unavailable",
        ...(details ? { total: 1 } : { lease: null, progress: 1, total: 1, error: "Video metadata is unavailable from YouTube." }) });
      const child = await saveYouTubeSource(tx, "video", videoLink(id), details?.title.slice(0, 200) ?? `Unavailable video ${id}`, [], details, undefined, !details);
      const data = {
        sourceId: child.id, title: details?.title ?? child.title, description: details?.description ?? "",
        thumbnails: details?.thumbnails ?? {}, duration: details?.duration ?? null,
      };
      await tx.youTubeVideo.upsert({ where: { id }, create: { id, ...data }, update: data });
    });
    if (!details) return;
  } else {
    await updateClaim(db, job, { status: "processing", total: 1 });
  }
  const current = await db.youTubeVideo.findUniqueOrThrow({ where: { id } });
  const existing = current.sourceId && await db.learningSource.findUnique({ where: { id: current.sourceId }, select: { sections: true, rawTranscript: true } });
  const sections = existing ? sectionSchema.array().parse(existing.sections) : [];
  const extracted = sections.length ? null : await extract(id);
  await withCollectionLock(async (tx) => {
    const source = current.sourceId ? await tx.learningSource.findUnique({ where: { id: current.sourceId },
      select: { sections: true, rawTranscript: true } }) : null;
    const latest = source ? sectionSchema.array().parse(source.sections) : sections;
    const transcript = latest.length ? providedTranscript(latest) : extracted;
    const rawTranscript = source?.rawTranscript ?? extracted?.rawText;
    await updateClaim(tx, job, { status: transcript ? "completed" : "unavailable", lease: null, total: 1, progress: 1,
      error: transcript ? null : "No accessible captions were found. Upload an authorized transcript." });
    if (!transcript) return;
    const { language, automatic, text, sections: cues } = transcript;
    await tx.videoTranscript.upsert({ where: { videoId: id }, create: { videoId: id, language, automatic, text, sections: cues }, update: {} });
    const latestJob = await tx.importJob.findUniqueOrThrow({ where: { id: job.id }, select: { autoAnalyze: true } });
    if (current.sourceId) await tx.learningSource.updateMany({
      where: { id: current.sourceId, status: "awaiting" },
      data: { sections: transcript.sections, rawTranscript, status: latestJob.autoAnalyze ? "queued" : "ready", error: null },
    });
  });
}

export async function processYouTubeJob(extract = extractSubtitles) {
  const job = await claim();
  if (!job) return;
  try {
    if (job.kind === "playlist") await importPlaylist(job);
    else await importVideo(job, extract);
  } catch (error) {
    const retry = error instanceof LearningError && error.status === 502 && job.attempts < maxAttempts;
    // A worker whose lease has expired cannot overwrite its successor's job state.
    await db.importJob.updateMany({ where: { id: job.id, lease: job.lease }, data: {
      status: retry ? "pending" : "failed", lease: null,
      availableAt: new Date(Date.now() + (retry ? 15_000 * 2 ** (job.attempts - 1) : 0)),
      error: error instanceof LearningError ? error.message : "Import could not be validated or saved. Retry the import.",
    } });
  }
}

export async function youtubeImports() {
  const [playlists, videos, jobs, transcripts] = await db.$transaction([
    db.youTubePlaylist.findMany(), db.youTubeVideo.findMany(),
    db.importJob.findMany({ orderBy: { updatedAt: "desc" }, select: {
      kind: true, target: true, status: true, error: true, progress: true, total: true, availableAt: true,
    } }),
    db.videoTranscript.findMany({ select: { videoId: true, language: true, automatic: true } }),
  ], { isolationLevel: "RepeatableRead" });
  return { playlists: playlists.map((playlist) => ({ ...playlist, entries: entriesSchema.parse(playlist.videoIds) })),
    videos, jobs, transcripts };
}

function providedTranscript(sections: z.infer<typeof sectionSchema>[]) {
  return { language: "und", automatic: false, sections, text: sections.map(({ text }) => text).join("\n") };
}

export async function transcriptExport(id: string, kind: "video" | "playlist") {
  const playlist = kind === "playlist" ? await db.youTubePlaylist.findUnique({ where: { id } }) : null;
  const entries = kind === "video" ? [{ id, position: 0 }] : entriesSchema.parse(playlist?.videoIds ?? []);
  const videos = await db.youTubeVideo.findMany({ where: { id: { in: entries.map((entry) => entry.id) } }, include: { transcript: true } });
  const byId = new Map(videos.map((video) => [video.id, video]));
  const sources = await db.learningSource.findMany({
    where: { collectionId, id: { in: videos.flatMap((video) => video.sourceId ? [video.sourceId] : []) } },
    select: { id: true, sections: true, rawTranscript: true },
  });
  const provided = new Map(sources.map((source) => [source.id, source]));
  return entries.flatMap(({ id, position }) => {
    const video = byId.get(id);
    if (!video) return [];
    const fallback = video.sourceId ? provided.get(video.sourceId) : undefined;
    const fallbackSections = fallback ? sectionSchema.array().parse(fallback.sections) : [];
    const transcript = video.transcript ?? (fallbackSections.length ? providedTranscript(fallbackSections) : null);
    if (!transcript) return [];
    const { text, sections, language, automatic } = transcript;
    return [{ id, position, title: video.title, url: videoLink(id).url, text, rawText: fallback?.rawTranscript ?? null, sections, language, automatic }];
  });
}

export async function saveDraftStrategy(id: string) {
  return withCollectionLock(async (tx) => {
    const source = await tx.learningSource.findFirst({ where: { id, collectionId, youtubeId: { not: null }, status: "studied" } });
    if (!source) throw new LearningError("Complete the video analysis before saving its draft.", 409);
    const findings = await tx.learningFinding.findMany({ where: { sourceId: id, provenance: "source", approval: { not: "rejected" }, category: { in: ["strategy", "entry", "exit", "risk", "invalidation"] } } });
    if (!findings.length) throw new LearningError("This video has no extracted strategy rules.", 422);
    return tx.learningStrategy.upsert({
      where: { draftSourceId: id }, update: {},
      create: { collectionId, name: source.title.slice(0, 100), draftSourceId: id,
        ruleVersions: findings.map(({ id, revision }) => ({ id, revision })) },
    });
  });
}
