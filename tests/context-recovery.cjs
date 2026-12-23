// Run with node tests/context-recovery.cjs. Isolated subprocess, fake provider and clock.
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
if (require.main === module) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ghost-recovery-"));
  try {
    const dir = path.join(temp, ".local/context-run");
    fs.mkdirSync(dir, { recursive: true });
    fs.mkdirSync(path.join(temp, ".local/prediction"));
    for (const name of [
      "context-run/authorization.json",
      "prediction/blind.ndjson",
    ])
      fs.copyFileSync(".local/" + name, path.join(temp, ".local", name));
    const calls = () =>
      fs.readdirSync(dir).filter((x) => x.endsWith(".claim")).length;
    const state = () =>
      JSON.parse(fs.readFileSync(path.join(dir, "progress.json"), "utf8"));
    const run = (mode) => {
      const result = spawnSync(
        process.execPath,
        [
          "-r",
          require.resolve("ts-node/register/transpile-only"),
          "-r",
          __filename,
          path.resolve("scripts/context-worker.ts"),
          "--resume",
        ],
        {
          cwd: temp,
          env: {
            TMPDIR: os.tmpdir(),
            PATH: process.env.PATH,
            TS_NODE_PROJECT: path.resolve("tsconfig.json"),
            TRADING_MODE: "paper",
            ENABLE_ORDERS: "false",
            XAI_API_KEY: "fictional-test-credential",
            XAI_MODEL: "grok-4.3",
            XAI_MAX_REQUESTS_PER_MINUTE: "6",
            XAI_DAILY_BUDGET_USD: "0.025",
            MODE: mode,
          },
          timeout: 15000,
        },
      );
      assert.equal(result.status, 0, result.stderr.toString());
    };
    run("one");
    assert.equal(calls(), 1);
    assert.equal(state().state, "Budget pause");
    run("timeout");
    assert.equal(calls(), 2);
    assert.equal(state().state, "Reconciliation required");
    run("blocked");
    assert.equal(calls(), 2);
    assert.equal(state().state, "Reconciliation required");
    const ledger = JSON.parse(
      fs.readFileSync(path.join(temp, ".grok-usage/requests.json")),
    );
    assert.equal(ledger.length, 2);
    assert(ledger[1].at - ledger[0].at >= 86400000);
    console.log(
      "Budget pause, UTC resume, receipt recovery and ambiguous-dispatch hold passed",
    );
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
} else {
  assert(
    process.cwd().startsWith(fs.realpathSync(os.tmpdir())) &&
      path.basename(process.cwd()).startsWith("ghost-recovery-"),
  );
  let now = Date.parse("2026-12-01T00:00:00Z");
  Date.now = () => now;
  require("node:net").createServer = () => ({
    once() {},
    listen(port, host, fn) {
      fn();
    },
  });
  require("node:timers/promises").setTimeout = async (ms) => {
    if (ms > 60000 && process.env.MODE === "one") process.exit(0);
    now += ms;
  };
  global.learningPrisma = {
    researchRisk: {
      findUniqueOrThrow: async () => ({ settings: { killed: true } }),
    },
  };
  global.fetch = async () => {
    if (process.env.MODE === "blocked") process.exit(2);
    if (process.env.MODE === "timeout") throw Error("fixture");
    return {
      ok: true,
      json: async () => ({
        id: "test-1",
        usage: {
          cost_in_usd_ticks: 110000000,
          prompt_tokens: 1234,
          completion_tokens: 111,
        },
        choices: [
          {
            message: {
              content: JSON.stringify({
                support: "test",
                conflict: "test",
                uncertainty: "test",
                probabilities: [0, 1, 0],
                citations: ["E1"],
              }),
            },
          },
        ],
      }),
    };
  };
}
