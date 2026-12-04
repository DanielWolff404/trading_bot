import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";

test("applies saved request settings immediately, resets at midnight UTC and preserves usage on settings changes", () => {
  const directory = mkdtempSync(join(tmpdir(), "ghost-grok-usage-"));
  const cwd = jest.spyOn(process, "cwd").mockReturnValue(directory);
  jest.useFakeTimers().setSystemTime(new Date("2026-12-02T23:59:50Z"));
  try {
    jest.isolateModules(() => {
      const { getUsage, getGrokSettings, saveGrokSettings, reserveRequest, recordUsage } =
        jest.requireActual<typeof import("../src/lib/grok/usage")>("../src/lib/grok/usage");
      const limits = { perMinute: 3, perDay: 1, budgetUsd: 0.25, apiKey: "fixture" };
      expect(getGrokSettings(null)).toEqual({ perDay: null, batchSize: 5 });
      const model = "grok-4.3";
      const id = reserveRequest(model, limits);
      recordUsage(id, model, { prompt_tokens: 200, completion_tokens: 40 });
      expect(getUsage(limits)).toMatchObject({
        requests: 1, remainingRequests: 0, inputTokens: 200, outputTokens: 40, estimatedUsd: 0.00035,
      });
      expect(getUsage(limits).limits).toEqual({ perMinute: 3, perDay: 1, budgetUsd: 0.25 });
      expect(() => reserveRequest(model, limits)).toThrow("daily request limit");
      saveGrokSettings({ perDay: 2, batchSize: 5 }, limits);
      expect(getGrokSettings(1)).toEqual({ perDay: 2, batchSize: 5, budgetUsd: 0.25 });
      expect(getUsage(limits).remainingRequests).toBe(1);
      expect(getUsage({ ...limits, budgetUsd: 0.015 }).limits.budgetUsd).toBe(0.25);
      reserveRequest(model, limits, 2560, 12288);
      jest.setSystemTime(new Date("2026-12-03T00:00:00Z"));
      expect(getUsage(limits)).toMatchObject({ requests: 0, remainingRequests: 2, recentRequests: 2 });

      saveGrokSettings({ perMinute: 2, perDay: null, batchSize: 5 }, limits);
      expect(() => reserveRequest(model, limits)).toThrow("per minute");
      saveGrokSettings({ perMinute: null, perDay: null, batchSize: 5 }, limits);
      expect(getUsage(limits).limits.perMinute).toBeNull();
      const unlimitedReservation = reserveRequest(model, limits);
      recordUsage(unlimitedReservation, model, { prompt_tokens: 0, completion_tokens: 0 });
      saveGrokSettings({ perDay: null, batchSize: 5, budgetUsd: 0.1 }, limits);
      jest.setSystemTime(new Date("2026-12-03T00:02:00Z"));
      for (let request = 0; request < 31; request++) {
        const reservation = reserveRequest(model, limits);
        recordUsage(reservation, model, { prompt_tokens: 200, completion_tokens: 40 });
        jest.advanceTimersByTime(60_000);
      }
      expect(getUsage(limits)).toMatchObject({ requests: 32, remainingRequests: null, limits: { budgetUsd: 0.1 } });
      saveGrokSettings({ perDay: null, batchSize: 5, budgetUsd: 0.01 }, limits);
      expect(() => reserveRequest(model, limits)).toThrow("daily budget");
    });
  } finally {
    cwd.mockRestore();
    jest.useRealTimers();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("keeps an unresolved reservation through rollover and replaces it only with matching usage", () => {
  const directory = mkdtempSync(join(tmpdir(), "ghost-grok-reconcile-"));
  const cwd = jest.spyOn(process, "cwd").mockReturnValue(directory);
  jest.useFakeTimers().setSystemTime(new Date("2026-12-02T18:00:00Z"));
  try {
    jest.isolateModules(() => {
      const { getUsage, reserveRequest, recordUsage } =
        jest.requireActual<typeof import("../src/lib/grok/usage")>("../src/lib/grok/usage");
      const limits = { perMinute: 3, perDay: null, budgetUsd: 0.012 };
      const model = "grok-4.3";
      const pending = reserveRequest(model, limits);
      recordUsage(pending, model, undefined, "completion_1");
      expect(() => reserveRequest(model, limits)).toThrow("daily budget");
      jest.setSystemTime(new Date("2026-12-06T18:00:00Z"));
      const today = reserveRequest(model, limits);
      expect(getUsage(limits).historicalUnconfirmedUsd).toBeGreaterThan(0);
      const receipt = { prompt_tokens: 200, completion_tokens: 40, cost_in_usd_ticks: 2_500_000 };
      expect(() => recordUsage(pending, model, receipt, "different_completion")).toThrow("does not match");
      expect(() => recordUsage(today, model, receipt, "completion_1")).toThrow("does not match");
      recordUsage(pending, model, receipt, "completion_1");
      expect(getUsage(limits)).toMatchObject({ estimatedUsd: 0, historicalUnconfirmedUsd: 0 });
      recordUsage(today, model, receipt, "completion_2");
      expect(getUsage(limits)).toMatchObject({ estimatedUsd: 0.00025, reservedUsd: 0 });
    });
  } finally {
    cwd.mockRestore();
    jest.useRealTimers();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("requires confirmation to raise the legacy budget and retains assessment priority", () => {
  const directory = mkdtempSync(join(tmpdir(), "ghost-grok-assessment-"));
  const cwd = jest.spyOn(process, "cwd").mockReturnValue(directory);
  const { mkdirSync, writeFileSync } = jest.requireActual<typeof import("node:fs")>("node:fs");
  jest.useFakeTimers().setSystemTime(new Date("2026-12-05T00:00:00Z"));
  try {
    mkdirSync(join(directory, ".grok-usage"));
    writeFileSync(join(directory, ".grok-usage", "settings.json"), JSON.stringify({
      perDay: null, batchSize: 5, budgetUsd: 1,
    }));
    jest.isolateModules(() => {
      const usage = jest.requireActual<typeof import("../src/lib/grok/usage")>("../src/lib/grok/usage");
      const limits = { perMinute: 3, perDay: null, budgetUsd: 1 };
      expect(usage.getUsage(limits).limits.budgetUsd).toBe(0.5);
      const requested = { perDay: null, batchSize: 5, budgetUsd: 1 } as const;
      expect(usage.saveGrokSettings(requested, limits)).toBeNull();
      expect(usage.saveGrokSettings(requested, limits, 0.25)).toBeNull();
      expect(() => usage.saveGrokSettings({ ...requested, budgetUsd: -1 }, limits, 0.5)).toThrow();
      expect(usage.saveGrokSettings(requested, limits, 0.5)).toEqual(requested);
      usage.prioritizeAssessment(Date.now() + 1000);
      expect(() => usage.reserveRequest("grok-4.3", limits)).toThrow("course assessment");
      expect(() => usage.reserveRequest("grok-4.3", limits, 500_000, 10, true)).toThrow("daily budget");
      const id = usage.reserveRequest("grok-4.3", limits, 512, 8192, true);
      expect(usage.getUsage(limits)).toMatchObject({ requests: 1, reservedUsd: 0.01152 });
      usage.saveGrokSettings({ ...requested, budgetUsd: 0 }, limits);
      expect(usage.getUsage(limits)).toMatchObject({ requests: 1, reservedUsd: 0.01152 });
      expect(() => usage.reserveRequest("grok-4.3", limits, 512, 8192, true)).toThrow("daily budget");
      usage.recordUsage(id, "grok-4.3", { prompt_tokens: 200, completion_tokens: 40 });
      usage.saveGrokSettings(requested, limits, 0);
      jest.advanceTimersByTime(1000);
      expect(usage.reserveRequest("grok-4.3", limits)).toBeTruthy();
    });
    jest.isolateModules(() => {
      const usage = jest.requireActual<typeof import("../src/lib/grok/usage")>("../src/lib/grok/usage");
      expect(usage.getUsage({ perMinute: 2, perDay: 1, budgetUsd: 5 })).toMatchObject({
        requests: 2, estimatedUsd: 0.00035, reservedUsd: 0.01152, limits: { budgetUsd: 1, perDay: null },
      });
    });
  } finally {
    cwd.mockRestore();
    jest.useRealTimers();
    rmSync(directory, { recursive: true, force: true });
  }
});

test("concurrent processes share the same reservation budget and saved configuration", async () => {
  const directory = mkdtempSync(join(tmpdir(), "ghost-grok-concurrent-"));
  const usageModule = join(__dirname, "../src/lib/grok/usage.ts");
  const runner = require.resolve("ts-node/register/transpile-only");
  const project = join(__dirname, "../tsconfig.json");
  const run = async (operation: string) => {
    const { stdout } = await promisify(execFile)(process.execPath, ["-r", runner, "-e", `
      const usage = require(${JSON.stringify(usageModule)});
      const limits = { perMinute: 3, perDay: null, budgetUsd: 0.50 };
      const settings = { perMinute: null, perDay: null, batchSize: 1, budgetUsd: 0.02 };
      ${operation}
    `], { cwd: directory, env: { ...process.env, TS_NODE_PROJECT: project }, timeout: 5000 });
    return stdout.trim();
  };
  try {
    await run("usage.saveGrokSettings(settings, limits);");
    const attempts = await Promise.all(Array.from({ length: 4 }, () => run(`
      try { usage.reserveRequest("grok-4.3", limits); console.log("reserved"); }
      catch (error) { console.log(error.kind ?? error.code); }
    `)));
    expect(attempts.sort()).toEqual(["budget", "budget", "budget", "reserved"]);
    const state = JSON.parse(await run("console.log(JSON.stringify(usage.getUsage(limits)));"));
    expect(state).toMatchObject({ requests: 1, reservedUsd: 0.01152, limits: { budgetUsd: 0.02, perMinute: null } });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
