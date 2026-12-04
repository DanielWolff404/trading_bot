import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("applies saved request settings immediately, resets at midnight UTC and exposes only quota fields", () => {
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
      saveGrokSettings({ perDay: 2, batchSize: 5 });
      expect(getGrokSettings(1)).toEqual({ perDay: 2, batchSize: 5 });
      expect(getUsage(limits).remainingRequests).toBe(1);
      expect(() => reserveRequest(model, { ...limits, budgetUsd: 0.015 }, 2560, 12288)).toThrow("daily budget");
      reserveRequest(model, limits, 2560, 12288);
      jest.setSystemTime(new Date("2026-12-03T00:00:00Z"));
      expect(getUsage(limits)).toMatchObject({ requests: 0, remainingRequests: 2, recentRequests: 2 });

      saveGrokSettings({ perMinute: 2, perDay: null, batchSize: 5 });
      expect(() => reserveRequest(model, limits)).toThrow("per minute");
      saveGrokSettings({ perMinute: null, perDay: null, batchSize: 5 });
      expect(getUsage(limits).limits.perMinute).toBeNull();
      const unlimitedReservation = reserveRequest(model, limits);
      recordUsage(unlimitedReservation, model, { prompt_tokens: 0, completion_tokens: 0 });
      saveGrokSettings({ perDay: null, batchSize: 5, budgetUsd: 0.1 });
      jest.setSystemTime(new Date("2026-12-03T00:02:00Z"));
      for (let request = 0; request < 31; request++) {
        const reservation = reserveRequest(model, limits);
        recordUsage(reservation, model, { prompt_tokens: 200, completion_tokens: 40 });
        jest.advanceTimersByTime(60_000);
      }
      expect(getUsage(limits)).toMatchObject({ requests: 32, remainingRequests: null, limits: { budgetUsd: 0.1 } });
      saveGrokSettings({ perDay: null, batchSize: 5, budgetUsd: 0.01 });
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

test("caps legacy budget settings and prioritizes assessment across clients under the same cap", () => {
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
      expect(() => usage.saveGrokSettings({ perDay: null, batchSize: 5, budgetUsd: 1 })).toThrow("$0.50");
      usage.prioritizeAssessment(Date.now() + 1000);
      expect(() => usage.reserveRequest("grok-4.3", limits)).toThrow("course assessment");
      expect(() => usage.reserveRequest("grok-4.3", limits, 300_000, 10, true)).toThrow("daily budget");
      const id = usage.reserveRequest("grok-4.3", limits, 512, 8192, true);
      expect(usage.getUsage(limits)).toMatchObject({ requests: 1, reservedUsd: 0.01152 });
      usage.recordUsage(id, "grok-4.3", { prompt_tokens: 200, completion_tokens: 40 });
      jest.advanceTimersByTime(1000);
      expect(usage.reserveRequest("grok-4.3", limits)).toBeTruthy();
    });
  } finally {
    cwd.mockRestore();
    jest.useRealTimers();
    rmSync(directory, { recursive: true, force: true });
  }
});
