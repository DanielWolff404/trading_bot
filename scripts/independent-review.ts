import { createServer } from "node:http";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  linkSync,
  unlinkSync,
} from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { z } from "zod";
import { loadEnvConfig } from "@next/env";
import {
  report,
  root,
  read,
  judgment,
  concepts,
} from "../src/lib/learning/market-assessment";
import { sectionSchema } from "../src/lib/learning/types";
import { citationTimes, transcriptStamp } from "../src/lib/learning/timestamps";
import { prompt, instructions } from "./market-packet";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const note = z.string().trim().min(3).max(8000);
const blind = z.strictObject({
  reviewer: note,
  interpretation: note,
  alternatives: note,
  evidence: note,
  human: z.literal(true),
});
const final = z.strictObject({
  reviewer: note,
  human: z.literal(true),
  checkedRisk: z.literal(true),
  ...judgment.pick({ scores: true, citations: true, findings: true }).shape,
});
function commit(path: string, value: unknown) {
  const tmp = path + "." + randomUUID();
  writeFileSync(tmp, JSON.stringify(value), { mode: 0o600, flag: "wx" });
  try {
    linkSync(tmp, path);
  } finally {
    unlinkSync(tmp);
  }
}
export function workflow(
  dir: string,
  review: string,
  id: string,
  exact: boolean[],
) {
  assert(/^M(0[0-9]{2}|100)$/.test(id) && id !== "M000");
  const record = (suffix: string) => dir + id + suffix + ".json";
  const digest = sha(readFileSync(record(""), "utf8"));
  const b = record("-blind"),
    j = record("-judgment");
  const first = existsSync(b) ? JSON.parse(readFileSync(b, "utf8")) : null;
  if (first)
    assert(
      first.digest === digest && first.review === review && first.id === id,
    );
  const done = existsSync(j)
    ? judgment.parse(JSON.parse(readFileSync(j, "utf8")))
    : null;
  if (done)
    assert(
      first &&
        done.id === id &&
        done.review === review &&
        done.citations.length === exact.length,
    );
  return {
    first,
    done,
    save(input: unknown) {
      assert(!done);
      if (!first) {
        commit(b, {
          ...blind.parse(input),
          id,
          review,
          digest,
          at: new Date().toISOString(),
        });
        return;
      }
      const data = final.parse(input);
      assert(
        data.reviewer === first.reviewer &&
          data.citations.length === exact.length,
      );
      data.citations.forEach((c, i) => assert(!c.supported || exact[i]));
      commit(
        j,
        judgment.parse({
          review,
          id,
          scores: data.scores,
          citations: data.citations,
          findings: data.findings,
        }),
      );
    },
  };
}
async function passages() {
  loadEnvConfig(process.cwd(), true);
  const { db } = await import("../src/lib/learning/db");
  try {
    const risk = await db.researchRisk.findUniqueOrThrow({ where: { id: 1 } });
    assert(
      process.env.TRADING_MODE === "paper" &&
        process.env.ENABLE_ORDERS === "false" &&
        (risk.settings as { killed: boolean }).killed,
    );
    const refs = read("references") as {
      sourceId: string;
      quotation: string;
      seconds: number;
      title: string;
    }[];
    const sources = await db.learningSource.findMany({
      where: { id: { in: refs.map((r) => r.sourceId) } },
      select: { id: true, sections: true },
    });
    const result: Record<string, string> = {};
    for (const [name, q] of Object.entries(
      read("sources") as Record<string, string>,
    )) {
      const ref = refs.find((r) => r.quotation === q) ?? {
        ...refs[31],
        seconds: 3119,
      };
      const sections = sectionSchema
        .array()
        .parse(sources.find((x) => x.id === ref.sourceId)?.sections);
      assert.equal(citationTimes(sections)(q), ref.seconds);
      let t = -1;
      const lines = [];
      for (const section of sections) {
        t = section.seconds ?? t;
        for (const line of section.text.split("\n")) {
          t = transcriptStamp(line)?.seconds ?? t;
          if (Math.abs(t - ref.seconds) <= 45) lines.push(line);
        }
      }
      result[name] = ref.title + "\n" + q + "\n\n" + lines.join("\n");
    }
    return result;
  } finally {
    await db.$disconnect();
  }
}
async function start() {
  const data = report(),
    review = data.review;
  const rubric = readFileSync(root + "frozen-rubric.md", "utf8");
  assert(
    data.approved &&
      review ===
        "38e591106788d751af719c51a3a6a62f8ec42d3e9dda1b87687f26565b404708" &&
      sha(rubric) ===
        "f10a53097afada89b66c0a70644739d2bdfff8a7727dac3c5d1e94c8204034f4",
  );
  assert(data.results.length === 100 && data.results.every((r) => r.checks));
  const captions = await passages();
  const cases = read("cases") as { id: string; market: unknown }[];
  const verified = read("verified") as { id: string }[];
  const state = (r: (typeof data.results)[number]) =>
    workflow(root, review, r.id, r.citations!);
  const original = new Map(
    data.results.map((r) => [r.id, sha(JSON.stringify(read(r.id)))]),
  );
  const host = "127.0.0.1:38761";
  createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'",
    );
    try {
      assert(req.headers.host === host);
      const path = req.url;
      if (req.method === "GET" && (path === "/" || path === "/review.js")) {
        res.setHeader(
          "Content-Type",
          path === "/"
            ? "text/html; charset=utf-8"
            : "text/javascript; charset=utf-8",
        );
        return res.end(
          readFileSync(
            "scripts/independent-review." + (path === "/" ? "html" : "js"),
          ),
        );
      }
      res.setHeader("Content-Type", "application/json");
      assert(req.headers["x-ghost-review"] === "human");
      if (path === "/list" && req.method === "GET") {
        return res.end(
          JSON.stringify(
            data.results.map((r) => {
              const s = state(r);
              return {
                id: r.id,
                status: s.done ? "graded" : s.first ? "opened" : "blind",
              };
            }),
          ),
        );
      }
      const row = data.results.find((r) => path === "/" + r.id);
      assert(row && original.get(row.id) === sha(JSON.stringify(read(row.id))));
      const s = state(row);
      if (req.method === "POST") {
        assert(
          req.headers.origin === "http://" + host &&
            Number(req.headers["content-length"]) <= 250000,
        );
        let body = "";
        req.setEncoding("utf8");
        for await (const part of req) body += part;
        s.save(JSON.parse(body));
        return res.end("{}");
      }
      assert(req.method === "GET");
      const packet = cases.find((x) => x.id === row.id)!;
      res.end(
        JSON.stringify({
          id: row.id,
          rubric,
          concepts,
          captions,
          instructions,
          market: packet.market,
          guide: prompt({}, {}).split("\n")[0],
          first: s.first,
          done: s.done,
          ...(s.first
            ? {
                answer: read(row.id).answer,
                oracle: verified.find((x) => x.id === row.id),
                exact: row.citations,
              }
            : {}),
        }),
      );
    } catch {
      res.statusCode = 400;
      res.end(
        "Invalid or conflicting review. Check required fields and reload status.",
      );
    }
  }).listen(38761, "127.0.0.1", () =>
    console.log(
      "http://" + host,
      "100 cases, verified rubric, paper, orders off, kill switch active",
    ),
  );
}
if (require.main === module) void start();
