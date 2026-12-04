import { z } from "zod";
import { db } from "./db";
import { LearningError, textSections } from "./import";

const day = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Los_Angeles" }).format(new Date());
const key = () => process.env.YOUTUBE_API_KEY?.trim() || process.env.YOUTUBE_DATA_API_KEY?.trim();
export function hasYouTubeMetadataCredentials() {
  return Boolean(key() || process.env.YOUTUBE_OAUTH_ACCESS_TOKEN?.trim());
}

function metadataToken() {
  return key() ? undefined : process.env.YOUTUBE_OAUTH_ACCESS_TOKEN?.trim();
}

const videoId = z.string().regex(/^[\w-]{11}$/);
export type YouTubeMetadata = z.infer<typeof snippet> & { duration: string };

const snippet = z.object({
  title: z.string(), description: z.string(), publishedAt: z.string(),
  thumbnails: z.record(z.string(), z.object({ url: z.string().url() })),
});
const videos = z.object({ items: z.array(z.object({
  id: videoId, snippet, contentDetails: z.object({ duration: z.string() }),
})) });
const playlist = z.object({ items: z.array(z.object({ snippet: z.object({ title: z.string(), description: z.string().default("") }) })) });
const page = z.object({
  nextPageToken: z.string().optional(),
  pageInfo: z.object({ totalResults: z.number().int().nonnegative() }).optional(),
  items: z.array(z.object({ contentDetails: z.object({ videoId }), snippet: z.object({ position: z.number().int().nonnegative() }).optional() })),
});
const captions = z.object({ items: z.array(z.object({
  id: z.string(), snippet: z.object({ language: z.string(), status: z.string(), isDraft: z.boolean() }),
})) });

async function youtube(path: string, params: Record<string, string>, units = 1, token?: string) {
  const credential = key();
  if (!token && !credential) throw new LearningError("Set YOUTUBE_API_KEY to retrieve YouTube metadata.", 503);
  const quotaDay = day();
  await db.$executeRaw`
    INSERT INTO YouTubeQuota (day, units) VALUES (${quotaDay}, ${units})
    ON DUPLICATE KEY UPDATE units = units + ${units}
  `;
  const url = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  url.search = new URLSearchParams(params).toString();
  let response: Response;
  try {
    response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : { "X-Goog-Api-Key": credential! },
      redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new LearningError("Could not reach the YouTube Data API.", 502);
  }
  if (!response.ok) throw new LearningError(`YouTube Data API returned HTTP ${response.status}.`, response.status === 429 || response.status >= 500 ? 502 : response.status);
  return response;
}

export async function youtubeStatus() {
  const quota = await db.youTubeQuota.findUnique({ where: { day: day() } });
  const captionConfigured = Boolean(process.env.YOUTUBE_OAUTH_ACCESS_TOKEN?.trim() ||
    ["YOUTUBE_OAUTH_CLIENT_ID", "YOUTUBE_OAUTH_CLIENT_SECRET", "YOUTUBE_OAUTH_REFRESH_TOKEN"]
      .every((name) => process.env[name]?.trim()));
  return { captionConfigured, connection: key() ? quota?.connection ?? "Not yet verified" : "API key missing", units: quota?.units ?? 0, day: day() };
}

export async function verifyYouTube() {
  if (!key()) return youtubeStatus();
  const quotaDay = day();
  let connection = "Connected";
  try {
    const response = await youtube("videos", { part: "id", id: "M7lc1UVf-VE" });
    z.object({ items: z.array(z.object({ id: videoId })) }).parse(await response.json());
  } catch (error) {
    connection = error instanceof LearningError ? error.message : "Unexpected verification response";
  }
  await db.youTubeQuota.upsert({
    where: { day: quotaDay }, create: { day: quotaDay, connection }, update: { connection },
  });
  return youtubeStatus();
}

export async function videoMetadata(ids: string[], onBatch?: () => Promise<void>): Promise<Map<string, YouTubeMetadata>> {
  const results: z.infer<typeof videos>["items"] = [];
  for (let offset = 0; offset < ids.length; offset += 50) {
    const response = await youtube("videos", { part: "snippet,contentDetails", id: ids.slice(offset, offset + 50).join(",") }, 1, metadataToken());
    results.push(...videos.parse(await response.json()).items);
    await onBatch?.();
  }
  return new Map(results.map(({ id, snippet, contentDetails }) => [id, { ...snippet, duration: contentDetails.duration }]));
}

export async function playlistMetadata(id: string, onPage?: (count: number, total: number) => Promise<void>) {
  const response = await youtube("playlists", { part: "snippet", id }, 1, metadataToken());
  const [item] = playlist.parse(await response.json()).items;
  if (!item) throw new LearningError("YouTube playlist is unavailable.", 404);
  const entries: { id: string; position: number }[] = [];
  const seenTokens = new Set<string>();
  let pageToken: string | undefined;
  do {
    const params = { part: "contentDetails,snippet", maxResults: "50", playlistId: id, ...(pageToken && { pageToken }) };
    const response = await youtube("playlistItems", params, 1, metadataToken());
    const result = page.parse(await response.json());
    result.items.forEach(({ contentDetails, snippet }) => entries.push({ id: contentDetails.videoId, position: snippet?.position ?? entries.length }));
    await onPage?.(entries.length, result.pageInfo?.totalResults ?? 0);
    pageToken = result.nextPageToken;
    if (pageToken && seenTokens.has(pageToken)) throw new LearningError("YouTube repeated a playlist page.", 502);
    if (pageToken) seenTokens.add(pageToken);
  } while (pageToken);
  entries.sort((a, b) => a.position - b.position);
  return { ...item.snippet, ids: [...new Set(entries.map(({ id }) => id))], entries };
}

async function captionToken() {
  const client_id = process.env.YOUTUBE_OAUTH_CLIENT_ID?.trim();
  const client_secret = process.env.YOUTUBE_OAUTH_CLIENT_SECRET?.trim();
  const refresh_token = process.env.YOUTUBE_OAUTH_REFRESH_TOKEN?.trim();
  if (!(client_id && client_secret && refresh_token)) return process.env.YOUTUBE_OAUTH_ACCESS_TOKEN?.trim();
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", body: new URLSearchParams({ client_id, client_secret, refresh_token, grant_type: "refresh_token" }),
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("OAuth refresh failed");
  return z.object({ access_token: z.string().min(1) }).parse(await response.json()).access_token;
}

export async function authorizedTranscript(id: string) {
  try {
    const token = await captionToken();
    if (!token) return [];
    const response = await youtube("captions", { part: "snippet", videoId: id }, 50, token);
    const { items } = captions.parse(await response.json());
    const available = items.filter(({ snippet }) => snippet.status === "serving" && !snippet.isDraft);
    const track = available.find(({ snippet }) => /^en(?:-|$)/.test(snippet.language)) ?? available[0];
    if (!track) return [];
    const download = await youtube(`captions/${encodeURIComponent(track.id)}`, { tfmt: "vtt" }, 200, token);
    const text = await download.text();
    return text.length <= 300_000 && /^\uFEFF?WEBVTT\b/.test(text)
      ? textSections(text, true).filter(({ seconds }) => seconds !== null) : [];
  } catch {
    return [];
  }
}
