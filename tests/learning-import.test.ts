jest.mock("unpdf", () => ({}));

import { citationTimes } from "../src/lib/learning/timestamps";
import { textSections, youtubeSource } from "../src/lib/learning/import";

test("normalizes YouTube URLs and rejects redirects and non-YouTube hosts", () => {
  expect(youtubeSource("https://youtu.be/abcdefghijk?feature=share", "video")).toEqual({
    id: "abcdefghijk", url: "https://www.youtube.com/watch?v=abcdefghijk",
  });
  expect(youtubeSource("https://www.youtube.com/playlist?list=PLabcdefghij", "playlist").id).toBe("PLabcdefghij");
  expect(() => youtubeSource("https://youtube.com.example.org/watch?v=abcdefghijk", "video")).toThrow();
  expect(() => youtubeSource("https://www.youtube.com/redirect?q=anything&v=abcdefghijk", "video")).toThrow();
});

test("preserves caption cue times and labels untimed text by line", () => {
  expect(textSections("WEBVTT\n\n00:00:04.500 --> 00:00:08.000\nFirst cue.\n\n00:01:00.000 --> 00:01:05.000\nSecond cue.", true))
    .toMatchObject([{ seconds: 4, text: "First cue." }, { seconds: 60, text: "Second cue." }]);
  expect(textSections("Untimed transcript.", true)).toEqual([
    { seconds: null, locator: "Line 1", text: "Untimed transcript." },
  ]);
});

test("decodes Danish display times joined to their spoken accessibility text", () => {
  const raw = "Kapitel 1: Setup\n0.090 sekundergive it time\n1.061 sekundFirst cue.\n1.021 hora\n1.0212 minutter og 2 sekunder";
  expect(textSections(raw, true)).toMatchObject([
    { seconds: null, text: "Kapitel 1: Setup" },
    { seconds: 9, text: "give it time" },
    { seconds: 66, text: "First cue.\n1.021 hora" },
  ]);
  expect(textSections("16.3516 sekunderthis candle closed\n1:01:027 sekunderNext cue", true)).toMatchObject([
    { seconds: 995, text: "this candle closed" }, { seconds: 3662, text: "Next cue" },
  ]);
});

test("recovers a legacy citation across Danish cues and leaves ambiguous repeats untimed", () => {
  const sections = [{ seconds: null, locator: "Line 1",
    text: "Kapitel 1: Setup\n0.090 sekunderA close beyond the old range\n0.141 sekunderconfirms the break.\n0.271 sekunderA close beyond the old range" }];
  const locate = citationTimes(sections);
  expect(locate("A close beyond the old range confirms the break.")).toBe(9);
  expect(locate("A close beyond the old range")).toBeNull();
});
