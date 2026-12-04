import { normalizeExcerpt } from "./excerpts";
import type { Section } from "./types";

export function videoTime(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = String(seconds % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
}

export function transcriptStamp(line: string) {
  const danish = /^\s*(?:(\d{1,3})[.:])?(\d{1,3})[.:]([0-5]\d)\d*\s*(?:\d+\s*(?:timer?|minut(?:ter)?)(?:\s+og)?\s*)*(?:\d+\s*)?sekund(?:er)?\s*/iu.exec(line);
  const stamp = danish ?? /^\s*\[?(?:(\d{1,3}):)?(\d{1,3}):([0-5]\d)(?:[.,]\d+)?\]?(?=\s|$|-->)\s*/u.exec(line);
  if (!stamp || (stamp[1] && Number(stamp[2]) >= 60)) return;
  return { seconds: Number(stamp[1] ?? 0) * 3600 + Number(stamp[2]) * 60 + Number(stamp[3]),
    rest: line.slice(stamp[0].length), original: stamp[0].trim().replace(/^\[|\]$/g, ""), localized: Boolean(danish) };
}

export function citationTimes(sections: Section[]) {
  let seconds: number | null = null;
  const ranges: { start: number; seconds: number | null }[] = [];
  let text = "";
  for (const section of sections) {
    seconds = section.seconds ?? seconds;
    for (const line of section.text.split("\n")) {
      const stamp = transcriptStamp(line);
      if (stamp) seconds = stamp.seconds;
      const clean = normalizeExcerpt(stamp?.rest ?? line);
      if (!clean) continue;
      if (text) text += " ";
      ranges.push({ start: text.length, seconds });
      text += clean;
    }
  }
  return (quotation: string) => {
    const hits = new Set<number | null>();
    const needle = normalizeExcerpt(quotation.replace(/^.*$/gmu, (line) => transcriptStamp(line)?.rest ?? line));
    if (!needle) return null;
    let range = 0;
    for (let at = text.indexOf(needle); at !== -1; at = text.indexOf(needle, at + 1)) {
      while (range + 1 < ranges.length && ranges[range + 1].start <= at) range++;
      const end = at + needle.length;
      if ((/^[\p{L}\p{N}]/u.test(needle) && /[\p{L}\p{N}]/u.test(text[at - 1] ?? "")) ||
          (/[\p{L}\p{N}]$/u.test(needle) && /[\p{L}\p{N}]/u.test(text[end] ?? ""))) continue;
      hits.add(ranges[range].seconds);
    }
    return hits.size === 1 ? [...hits][0] : null;
  };
}
