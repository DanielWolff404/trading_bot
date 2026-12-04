import { extractText, getDocumentProxy } from "unpdf";
import { transcriptStamp, videoTime } from "./timestamps";
import { LearningError, type Section } from "./types";

export { LearningError } from "./types";

export function youtubeSource(raw: string, kind: string) {
  const url = URL.canParse(raw) ? new URL(raw) : null;
  if (!url || url.protocol !== "https:" || url.port || url.username || url.password ||
      !["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"].includes(url.hostname)) {
    throw new LearningError("Enter a supported HTTPS YouTube URL.");
  }
  if (kind === "playlist") {
    const id = url.searchParams.get("list");
    if (id && /^[\w-]{10,100}$/.test(id)) return { id, url: `https://www.youtube.com/playlist?list=${id}` };
  } else {
    const id = url.hostname === "youtu.be" ? url.pathname.slice(1) :
      url.pathname === "/watch" ? url.searchParams.get("v") : /^\/(?:shorts|live|embed)\/([\w-]+)$/.exec(url.pathname)?.[1];
    if (id && /^[\w-]{11}$/.test(id)) return { id, url: `https://www.youtube.com/watch?v=${id}` };
  }
  throw new LearningError("The URL does not contain a valid YouTube video or playlist ID.");
}

function split(text: string, locator: string, seconds: number | null): Section[] {
  const pieces = text.trim().match(/[\s\S]{1,950}(?:\s|$)|[\s\S]{1,950}/gu) ?? [];
  return pieces.map((piece) => ({ text: piece.trim(), locator, seconds })).filter((part) => part.text);
}

export function textSections(text: string, transcript: boolean): Section[] {
  if (!transcript) return text.split(/\n\s*\n/).flatMap((part, index) => split(part, `Paragraph ${index + 1}`, null));
  if (/^\uFEFF?WEBVTT\b/.test(text)) {
    return text.split(/\r?\n[\t ]*\r?\n/).slice(1).flatMap((cue) => {
      if (/^(?:NOTE|STYLE|REGION)(?:\s|$)/.test(cue)) return [];
      const lines = cue.split(/\r?\n/);
      const timing = lines.findIndex((line, index) => index < 2 && /^\s*[\d:.,]+\s+-->\s+[\d:.,]+/.test(line));
      return timing === -1 ? [] : textSections(lines.slice(timing).join("\n"), true);
    });
  }
  const result: Section[] = [];
  let seconds: number | null = null;
  let locator: string | undefined;
  let lineNumber = 1;
  let buffer: string[] = [];
  function flush() {
    result.push(...split(buffer.join("\n"), seconds === null ? `Line ${lineNumber}` : `Transcript ${locator}`, seconds));
    buffer = [];
  }
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  lines.forEach((line, index) => {
    const stamp = transcriptStamp(line);
    if (stamp) {
      flush();
      seconds = stamp.seconds;
      locator = stamp.localized ? videoTime(seconds) : stamp.original;
      lineNumber = index + 1;
      if (stamp.rest && !stamp.rest.startsWith("-->")) buffer.push(stamp.rest);
    } else if (line.trim() && line.trim() !== "WEBVTT") {
      // SRT sequence numbers precede a timed range.
      if (/^\d+$/.test(line.trim()) && transcriptStamp(lines[index + 1] ?? "")?.rest.startsWith("-->")) return;
      if (!buffer.length) lineNumber = index + 1;
      buffer.push(line);
    }
  });
  flush();
  return result;
}

export async function fileSections(file: File, kind: string) {
  if (file.size > 8 * 1024 * 1024) throw new LearningError("Files must be 8 MB or smaller.");
  if (/\.pdf$/i.test(file.name) && kind === "document") {
    try {
      const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()), { maxImageSize: 16_777_216 });
      try {
        if (pdf.numPages > 250) throw new LearningError("Split PDFs into files of 250 pages or fewer.");
        const { text } = await extractText(pdf, { mergePages: false });
        return text.flatMap((page, index) => split(page, `Page ${index + 1}`, null));
      } finally { await pdf.loadingTask.destroy(); }
    } catch (error) {
      if (error instanceof LearningError) throw error;
      throw new LearningError("Could not extract PDF text. Upload a text export if the PDF is scanned or encrypted.");
    }
  }
  if (!/\.(txt|md|markdown|vtt|srt)$/i.test(file.name)) throw new LearningError("Use PDF, TXT, Markdown, SRT or VTT files.");
  if (file.size > 300_000) throw new LearningError("Split text files larger than 300 KB.");
  return textSections(await file.text(), kind === "transcript" || kind === "video");
}

