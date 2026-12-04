/// <reference lib="es2022.intl" />

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function normalize(text: string) {
  let value = "";
  const starts: number[] = [];
  const ends: number[] = [];
  for (const { segment, index } of graphemes.segment(text)) {
    const normalized = segment.normalize("NFKC").toLowerCase()
      .replace(/[‘’‚‛]/g, "'").replace(/[“”„‟]/g, '"')
      .replace(/[\u200B\u00AD\uFEFF]/g, "").replace(/\s+/gu, " ");
    for (const character of normalized.split("")) {
      if (character === " " && (!value || value.endsWith(" "))) {
        if (value) ends[ends.length - 1] = index + segment.length;
        continue;
      }
      value += character;
      starts.push(index);
      ends.push(index + segment.length);
    }
  }
  return { value: value.trimEnd(), starts, ends };
}

export function normalizeExcerpt(text: string) {
  return normalize(text).value;
}

export function verifiedQuotation(transcript: string, quotation: string) {
  const needle = normalizeExcerpt(quotation);
  if (needle.length < 4) return;
  const { value, starts, ends } = normalize(transcript);
  for (let index = value.indexOf(needle); index !== -1; index = value.indexOf(needle, index + 1)) {
    const original = transcript.slice(starts[index], ends[index + needle.length - 1]);
    if (normalizeExcerpt(original) === needle) return original;
  }
}

export function quotationCandidates(text: string) {
  const candidates = text.split(/(?<=[.!?])\s+|\n+/u).flatMap((sentence) =>
    (sentence.match(/.{1,150}(?:\s|$)|.{1,150}/gu) ?? []).map((part) => part.trim()));
  return [...new Set(candidates.filter((part) => normalizeExcerpt(part).length >= 4))].slice(0, 24);
}
