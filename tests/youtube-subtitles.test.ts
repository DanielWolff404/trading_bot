jest.mock("unpdf", () => ({}));

import { cleanSubtitles, chooseTrack, extractSubtitles } from "../src/lib/learning/subtitles";

test("prefers English and manual captions within the same language preference", () => {
  const vtt = [{ ext: "vtt" }];
  expect(chooseTrack({ subtitles: { fr: vtt }, automatic_captions: { "en-orig": vtt } }))
    .toEqual({ automatic: true, language: "en-orig" });
  expect(chooseTrack({ subtitles: { "en-US": vtt }, automatic_captions: { en: vtt } }))
    .toEqual({ automatic: false, language: "en-US" });
  expect(chooseTrack({ subtitles: {}, automatic_captions: { live_chat: vtt } })).toBeUndefined();
});

test("cleans rolling captions and retains the original timestamps separately", () => {
  const captions = [
    "WEBVTT", "", "00:00:01.100 --> 00:00:03.200", "<c>Entry</c> &amp; exit", "",
    "00:00:03.200 --> 00:00:04.010", "Entry &amp; exit rules", "",
    "00:00:14.000 --> 00:00:15.800", "Entry &amp; exit rules",
  ].join("\n");
  expect(cleanSubtitles(captions)).toEqual([
    { locator: "Transcript 00:00:01.100", seconds: 1, text: "Entry & exit" },
    { locator: "Transcript 00:00:03.200", seconds: 3, text: "rules" },
    { locator: "Transcript 00:00:14.000", seconds: 14, text: "Entry & exit rules" },
  ]);
});

test("rejects unsafe IDs before spawning a process", async () => {
  await expect(extractSubtitles("a;whoami")).rejects.toThrow("Invalid YouTube video ID");
});
