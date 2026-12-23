import { NextRequest } from "next/server";
import baseline from "../src/research-baseline.json";
import { defaultRisk } from "../src/lib/research/risk";
import { POST } from "../src/app/api/learning/route";
import { POST as adaptive } from "../src/app/api/learning/adaptive/route";
import { POST as exam } from "../src/app/api/learning/assessment/route";
import { register } from "../src/instrumentation";

jest.mock("unpdf", () => ({}));
jest.mock("../src/lib/learning/db", () => ({ db: {} }));
jest.mock("../src/lib/learning/worker", () => ({ startLearningWorker: jest.fn() }));

function request(payload: object) {
  const body = JSON.stringify(payload);
  return new NextRequest("http://localhost:3001/api/learning", {
    method: "POST", body, headers: {
      host: "localhost:3001", origin: "http://localhost:3001",
      "content-type": "application/json", "content-length": String(Buffer.byteLength(body)),
    },
  });
}

test("closed baseline does not launch the Next.js learning poller", async () => {
  expect(baseline.closed).toBe(true);
  expect(baseline.status).toContain("NO-GO");
  const runtime = process.env.NEXT_RUNTIME;
  try {
    process.env.NEXT_RUNTIME = "nodejs";
    await register();
    expect(jest.requireMock("../src/lib/learning/worker").startLearningWorker).not.toHaveBeenCalled();
  } finally {
    if (runtime === undefined) delete process.env.NEXT_RUNTIME;
    else process.env.NEXT_RUNTIME = runtime;
  }
});

test.each([
  { action: "activateStrategy", active: true, id: "clabcdefghijklmnopqrstuvw" },
  { action: "saveRisk", settings: { ...defaultRisk, killed: false } },
  { action: "setLearningPaused", paused: false },
  { action: "learnAll" },
])("rejects $action before database access", async payload => {
  expect((await POST(request(payload))).status).toBe(409);
});

test("assessment jobs cannot resume", async () => {
  for (const post of [adaptive, exam]) {
    expect((await post(request({ action: "resume" }))).status).toBe(409);
  }
});

test("Grok stays offline before any usage reservation", async () => {
  const { initializeGrokClient } = await import("../src/lib/grok/client");
  const { z } = await import("zod");
  const client = initializeGrokClient({
    apiKey: "", model: "fixture", limits: { perMinute: 1, perDay: 1, budgetUsd: 0 },
  });
  await expect(client.checkConnection()).resolves.toMatchObject({ connected: false, message: expect.stringContaining("offline") });
  await expect(client.structured("fixture", z.object({}), "")).rejects.toThrow("Research closed");
});
