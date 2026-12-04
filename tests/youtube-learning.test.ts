jest.mock("unpdf", () => ({}));
jest.mock("../src/lib/learning/db", () => ({
  db: { $executeRaw: jest.fn(), youTubeQuota: { findUnique: jest.fn(), upsert: jest.fn() } },
}));

import { db } from "../src/lib/learning/db";
import { authorizedTranscript, playlistMetadata, verifyYouTube, videoMetadata } from "../src/lib/learning/youtube";

const originalFetch = global.fetch;
const originalEnv = process.env;
const fetchMock = jest.fn();
const response = (body: unknown, status = 200) => ({ ok: status === 200, status, json: async () => body });
const first = "abcdefghijk";
const second = "ABCDEFGHIJK";

beforeEach(() => {
  jest.clearAllMocks();
  fetchMock.mockReset();
  global.fetch = fetchMock;
  process.env = { ...originalEnv, YOUTUBE_API_KEY: "test-key", YOUTUBE_OAUTH_ACCESS_TOKEN: "" };
});
afterEach(() => {
  global.fetch = originalFetch;
  process.env = originalEnv;
});

test("uses the configured key server-side and counts a failed authentication probe", async () => {
  fetchMock.mockResolvedValueOnce(response({}, 403));
  const quota = jest.mocked(db.youTubeQuota);
  quota.findUnique.mockResolvedValueOnce({ units: 1, connection: "YouTube Data API returned HTTP 403.", day: "" });
  await expect(verifyYouTube()).resolves.toMatchObject({ units: 1, connection: "YouTube Data API returned HTTP 403." });
  const [url, options] = fetchMock.mock.calls[0];
  expect(String(url)).not.toContain("test-key");
  expect(options.headers).toEqual({ "X-Goog-Api-Key": "test-key" });
  expect(db.$executeRaw).toHaveBeenCalledTimes(1);
});

test("walks playlist pages in order and deduplicates case-sensitive IDs", async () => {
  const item = (videoId: string) => ({ contentDetails: { videoId } });
  fetchMock.mockResolvedValueOnce(response({ items: [{ snippet: { title: "Course" } }] }))
    .mockResolvedValueOnce(response({ items: [item(first)], nextPageToken: "page-two" }))
    .mockResolvedValueOnce(response({ items: [item(first), item(second)] }));
  await expect(playlistMetadata("PLabc")).resolves.toMatchObject({ title: "Course", ids: [first, second], entries: [
    { id: first, position: 0 }, { id: first, position: 1 }, { id: second, position: 2 },
  ] });
  expect(fetchMock.mock.calls[2][0].searchParams.get("pageToken")).toBe("page-two");
  expect(db.$executeRaw).toHaveBeenCalledTimes(3);
});

test("retrieves video details in batches of 50", async () => {
  const ids = Array.from({ length: 51 }, (_, index) => String(index).padStart(11, "a"));
  const snippet = { title: "Lesson", description: "Metadata", publishedAt: "2020-01-01", thumbnails: {} };
  fetchMock.mockImplementation(async (url: URL) => response({
    items: url.searchParams.get("id")!.split(",").map((id) => ({ id, snippet, contentDetails: { duration: "PT3M" } })),
  }));
  const metadata = await videoMetadata(ids);
  expect(fetchMock.mock.calls.map(([url]) => url.searchParams.get("id").split(",").length)).toEqual([50, 1]);
  expect(metadata.get(ids[50])).toEqual({ ...snippet, duration: "PT3M" });
});

test("uses OAuth for captions, preserves cue precision and tracks list and download costs", async () => {
  process.env.YOUTUBE_OAUTH_ACCESS_TOKEN = "test-token";
  fetchMock.mockResolvedValueOnce(response({ items: [{ id: "track", snippet: { status: "serving", language: "en", isDraft: false } }] }))
    .mockResolvedValueOnce({ ok: true, text: async () => "WEBVTT\n\n00:00:04.500 --> 00:00:08.000\nA cue." });
  await expect(authorizedTranscript(first)).resolves.toEqual([{ seconds: 4, locator: "Transcript 00:00:04.500", text: "A cue." }]);
  expect(fetchMock.mock.calls[1][1].headers).toEqual({ Authorization: "Bearer test-token" });
  expect(jest.mocked(db.$executeRaw).mock.calls.map((call) => call[2])).toEqual([50, 200]);
});

test("falls back to manual transcripts when caption permission is denied", async () => {
  process.env.YOUTUBE_OAUTH_ACCESS_TOKEN = "test-token";
  fetchMock.mockResolvedValueOnce(response({}, 403));
  await expect(authorizedTranscript(first)).resolves.toEqual([]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
