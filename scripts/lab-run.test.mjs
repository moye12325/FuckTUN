import test from "node:test";
import assert from "node:assert/strict";
import { labPlan, runPlan, labError, batchProgress } from "../src/labRun.ts";
import { stats, compare, matrix } from "../src/stats.ts";
import { textFor } from "../src/i18n.ts";

const cases = [
  { id: "claude-upgrade", key: "a" },
  { id: "claude-upgrade-mirror", key: "b" },
];
const zh = textFor("zh-CN"),
  en = textFor("en");

test("actual queue matches preview; reverse both registry and path in round 2", () => {
  const plan = labPlan(cases, 3);
  assert.equal(plan.length, 12);
  const names = plan.map((x) => x.key + x.mode);
  assert.deepEqual(names.slice(0, 4), [
    "adirect",
    "aproxy",
    "bdirect",
    "bproxy",
  ]);
  assert.deepEqual(names.slice(4, 8), names.slice(0, 4).reverse());
  assert.deepEqual(names.slice(8), names.slice(0, 4));
  assert.deepEqual(labPlan([], 1), []);
  assert.deepEqual(labPlan(cases, 2), []);
});

test("batch counts actual outcomes; stop is not a failure or a completed sample", () => {
  const progress = batchProgress([
    { direct: [{ ms: 90 }, "测速超时"], proxy: ["已取消"] },
  ]);
  assert.deepEqual(progress, { done: 2, success: 1, failed: 1 });
});

test("stop before ticket or during attempt drops late results and remaining queue", async () => {
  for (const before of [true, false]) {
    let stopped = false,
      calls = 0;
    const out = [];
    const state = await runPlan(
      labPlan(cases, 1),
      7897,
      {
        ticket: async () => {
          stopped = before;
          return 7;
        },
        run: async (id, port, token) => {
          calls++;
          assert.equal(token, 7);
          stopped = true;
          throw "测速超时";
        },
      },
      () => stopped,
      () => {},
      (step, result) => out.push(result),
      true,
    );
    assert.equal(state, "cancelled");
    assert.equal(calls, before ? 0 : 1);
    assert.deepEqual(out, []);
  }
});

test("same ticket, independent ports, sanitized failures and checked successes", async () => {
  const ports = [],
    results = [];
  const state = await runPlan(
    labPlan([{ id: "github-refs", key: "r" }], 1),
    7897,
    {
      ticket: async () => 9,
      run: async (id, port, token) => {
        ports.push(port);
        assert.equal(token, 9);
        if (!port) throw "private.invalid";
        return {
          ms: 56,
          bytes: 0,
          commit: "a".repeat(40),
          port,
          verified: false,
        };
      },
    },
    () => false,
    () => {},
    (_, x) => results.push(x),
  );
  assert.equal(state, "complete");
  assert.deepEqual(ports, [null, 7897]);
  assert.equal(results[0], "测速失败");
  assert.equal(results[1].ms, 56);
});

test("only exact known failures survive; arbitrary text and private URLs never returned", () => {
  assert.equal(labError("准备阶段：测速超时"), "测速超时");
  assert.equal(labError("域名解析失败"), "域名解析失败");
  assert.equal(
    labError("未在 PATH 找到 Node.js / npm"),
    "未在 PATH 找到 Node.js / npm",
  );
  for (const bad of [
    "准备阶段：测速超时 https://private.invalid",
    "constructor",
    new Error("测速超时"),
    null,
  ])
    assert.equal(labError(bad), "测速失败");
});

test("both pair and matrix conclusions localized; partial data cannot win", () => {
  const group = (ms) => stats(Array(3).fill({ ms, commit: "a" }));
  const a = group(200),
    b = group(100);
  assert.match(compare(a, b, 3, en), /proxy.*50%/i);
  assert.match(matrix([a, a, b, a], 3, en), /mirror.*direct/i);
  assert.match(compare(a, stats(["测速超时"]), 3, en), /incomplete/i);
  assert.match(compare(a, b, 3, zh), /代理参数组/);
});

test("invalid or missing plans never request a ticket and service failure never counts as a trial", async () => {
  const plan = labPlan(cases, 1);
  let called = 0;
  const runner = {
    ticket: async () => {
      called++;
      throw "unavailable";
    },
    run: () => assert.fail(),
  };
  for (const [queue, port] of [
    [[], 7897],
    [plan, 0],
    [plan, 65536],
    [plan, NaN],
    [plan, 7897],
  ]) {
    assert.equal(
      await runPlan(
        queue,
        port,
        runner,
        () => false,
        assert.fail,
        assert.fail,
        true,
      ),
      "unavailable",
    );
  }
  assert.equal(called, 1);
});

test("a cancelled worker does not produce a failed sample or continue", async () => {
  let calls = 0;
  const state = await runPlan(
    labPlan(cases, 1),
    7897,
    {
      ticket: async () => 2,
      run: async () => {
        calls++;
        throw "已取消";
      },
    },
    () => false,
    () => {},
    assert.fail,
    true,
  );
  assert.equal(state, "cancelled");
  assert.equal(calls, 1);
});

test("new Git task is never stored as a clone and host labels never use untrusted input", async () => {
  const { collectHistory } = await import("../src/collectHistory.ts");
  const { registryHost } = await import("../src/lab.ts");
  assert.equal(
    collectHistory({ getSnapshot: assert.fail }, [{ id: "github-refs" }], 3),
    null,
  );
  assert.equal(
    registryHost("https://registry.npmjs.org/"),
    "registry.npmjs.org",
  );
  assert.equal(
    registryHost("https://registry.npmmirror.com/"),
    "registry.npmmirror.com",
  );
  for (const s of [
    "https://registry.npmjs.org/private",
    "https://other.invalid/",
    "not a url",
    null,
  ])
    assert.equal(registryHost(s), null);
});
test("heavy tasks require explicit confirmation and a maximum of twelve stages before requesting a ticket", async () => {
  let issued = 0;
  const runner = {
    ticket: async (queue, approved) => {
      issued++;
      assert.equal(approved, true);
      assert.deepEqual(queue, [
        ["claude-upgrade", null],
        ["claude-upgrade", 7897],
      ]);
      return 1;
    },
    run: async () => {
      throw "已取消";
    },
  };
  const start = (plan, approved) =>
    runPlan(
      plan,
      7897,
      runner,
      () => false,
      () => {},
      assert.fail,
      approved,
    );
  for (const id of [
    "github",
    "gitlab",
    "pip",
    "conda",
    "claude",
    "codex-mirror",
    "gemini",
    "claude-upgrade-mirror",
    "unknown",
  ])
    assert.equal(
      await start(labPlan([{ id, key: "x" }], 1), false),
      "unavailable",
    );
  assert.equal(await start(labPlan(cases, 3), true), "unavailable");
  assert.equal(issued, 0);
  assert.equal(await start(labPlan(cases.slice(0, 1), 1), true), "cancelled");
  assert.equal(issued, 1);
});
