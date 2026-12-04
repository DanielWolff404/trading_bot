import { execFile } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { LearningError, textSections } from "./import";

const exec = promisify(execFile);
const languageCode = /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,12})*$/;
const format = z.array(z.object({ ext: z.string() }));
const tracks = z.record(z.string(), format).nullish();
const info = z.object({
  subtitles: tracks,
  automatic_captions: tracks,
  availability: z.string().nullish(),
});

export function chooseTrack(data: z.infer<typeof info>) {
  const candidates = [
    { automatic: false, tracks: data.subtitles },
    { automatic: true, tracks: data.automatic_captions },
  ].flatMap(({ automatic, tracks }) => Object.entries(tracks ?? {}).flatMap(([language, formats]) =>
    languageCode.test(language) && formats.some(({ ext }) => ext === "vtt") ? [{ language, automatic }] : []));
  return candidates.find(({ language, automatic }) => !automatic && /^en(?:-|$)/i.test(language)) ??
    candidates.find(({ language }) => /^en(?:-|$)/i.test(language)) ??
    candidates.find(({ automatic }) => !automatic) ?? candidates.find(({ language }) => language.endsWith("-orig")) ?? candidates[0];
}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", nbsp: " ", quot: '"', apos: "'" };
export function cleanSubtitles(vtt: string) {
  let previous: string[] = [];
  let previousSeconds: number | null = null;
  return textSections(vtt, true).flatMap((cue) => {
    if (cue.seconds === null) return [];
    const words = cue.text.replace(/<[^>]*>/g, "").replace(/&([a-z]+);/gi, (entity, name: string) => entities[name] ?? entity)
      .replace(/[\u200e\u200f\u202a-\u202e]/g, "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    let overlap = previousSeconds !== null && cue.seconds - previousSeconds <= 5 ? Math.min(words.length, previous.length) : 0;
    while (overlap && !previous.slice(-overlap).every((word, index) => word === words[index])) overlap--;
    previous = words;
    previousSeconds = cue.seconds;
    const text = words.slice(overlap).join(" ");
    return text ? [{ ...cue, text }] : [];
  });
}

export async function extractSubtitles(id: string) {
  if (!/^[\w-]{11}$/.test(id)) throw new LearningError("Invalid YouTube video ID.");
  const directory = await mkdtemp(join(tmpdir(), "ghost-captions-"));
  const configuredPath = process.env.YT_DLP_PATH?.trim() || "yt-dlp";
  const path = configuredPath.includes("/") && !isAbsolute(configuredPath) ? resolve(configuredPath) : configuredPath;
  const run = async (args: string[]) => {
    try {
      return await exec(path, [
        "--ignore-config", "--no-plugin-dirs", "--no-cache-dir", "--no-playlist",
        "--skip-download", "--js-runtimes", `node:${process.execPath}`, "--socket-timeout", "10", "--retries", "0", "--extractor-retries", "0",
        ...args, "--", `https://www.youtube.com/watch?v=${id}`,
      ], { cwd: directory, timeout: 45_000, killSignal: "SIGKILL", maxBuffer: 8 * 1024 * 1024,
        env: { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH, LANG: "en_US.UTF-8" } });
    } catch (error) {
      const failure = error as { code?: string; stderr?: string };
      if (failure.code === "ENOENT") throw new LearningError("Install yt-dlp or set YT_DLP_PATH on the worker.", 503);
      if (/\b(?:429|503)\b|timed? out|connection (?:reset|refused)/i.test(failure.stderr ?? "") || (error as { killed?: boolean }).killed) {
        throw new LearningError("YouTube temporarily throttled or timed out caption retrieval.", 502);
      }
      if (/sign in|private video|video unavailable|members.only|age.restricted|not available in your country|http error 403/i.test(failure.stderr ?? "")) return null;
      throw new LearningError("yt-dlp could not retrieve captions. Check the installation and retry.", 500);
    }
  };
  try {
    const probe = await run(["--dump-single-json"]);
    if (!probe) return null;
    const metadata = info.parse(JSON.parse(probe.stdout));
    if (metadata.availability && !["public", "unlisted"].includes(metadata.availability)) return null;
    const track = chooseTrack(metadata);
    if (!track) return null;
    const result = await run([
      "--no-simulate", track.automatic ? "--write-auto-subs" : "--write-subs",
      "--sub-langs", track.language, "--sub-format", "vtt", "--output", "caption.%(ext)s",
    ]);
    if (!result) return null;
    const filename = (await readdir(directory)).find((name) => name === `caption.${track.language}.vtt`);
    if (!filename) return null;
    const file = join(directory, filename);
    if ((await stat(file)).size > 8 * 1024 * 1024) throw new LearningError("The subtitle file exceeds 8 MB.", 422);
    const vtt = await readFile(file, "utf8");
    const sections = /^\uFEFF?WEBVTT\b/.test(vtt) ? cleanSubtitles(vtt) : [];
    return sections.length ? { ...track, sections, text: sections.map(({ text }) => text).join("\n"), rawText: vtt } : null;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
