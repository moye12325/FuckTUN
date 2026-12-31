import test from "node:test";
import assert from "node:assert/strict";
import { labCases } from "../src/lab.ts";
import { checkedSample } from "../src/stats.ts";
import { labPlan, runPlan } from "../src/labRun.ts";
import { projectBatch, groupHistory } from "../src/history.ts";
const ids = ["pnpm-meta", "uv-meta", "cargo-index"];
test("resource presets never take registry, upgrade or arbitrary CLI parameters", () => {
  for (const [index, id] of ids.entries()) {
    const cases = labCases(
      id,
      "dual",
      "https://private.invalid/",
      true,
      "7897",
      3,
      true,
    );
    assert.deepEqual(
      cases.map((c) => [c.id, c.registry]),
      [[id, ""]],
    );
    const sample = {
      commit: `${id}:0123456789abcdef`,
      port: 7897,
      verified: true,
      bytes: 123,
      ms: 456,
    };
    assert.equal(checkedSample(id, 7897, sample), sample);
    for (const other of ids.filter((x) => x !== id))
      assert.equal(typeof checkedSample(other, 7897, sample), "string");
    assert.equal(
      typeof checkedSample(id, 7897, { ...sample, bytes: 4194305 }),
      "string",
    );
    const rows = projectBatch([
      {
        id,
        path: "proxy",
        rounds: 3,
        stats: { ms: 500, attempts: 3, success: 3 },
      },
    ]);
    assert.deepEqual(rows, [[28 + index, 1, 3, 1]]);
    assert.match(groupHistory([[100, 1, ...rows[0]]])[0].label, /curl/);
  }
  for (const name of [
    "browser",
    "store",
    "pnpm install",
    "cargo",
    "uv",
    "https://private.invalid/",
  ])
    assert.deepEqual(labCases(name, "official", null, false, "7897", 1), []);
});
test("cancelled resource queue never submits another request", async () => {
  let calls = 0;
  const plan = labPlan(
    labCases("cargo-index", "official", null, false, "7897", 3),
    3,
  );
  const result = await runPlan(
    plan,
    7897,
    {
      ticket: async () => 1,
      run: async () => {
        calls++;
        throw "已取消";
      },
    },
    () => calls > 0,
    () => {},
    () => {},
  );
  assert.equal(result, "cancelled");
  assert.equal(calls, 1);
});
