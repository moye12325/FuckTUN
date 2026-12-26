import test from "node:test";
import assert from "node:assert/strict";
import { stats, compare } from "../src/stats.ts";
const ok = (ms, commit = "abc") => ({
  ms,
  bytes: 2048,
  commit,
  verified: true,
  port: null,
});
test("failures never count as zero or qualify for a verdict", () => {
  const a = stats([ok(100), "failed", ok(200)]);
  assert.equal(a.ms, 150);
  assert.equal(a.success, 2);
  assert.equal(compare(a, a, 3), "样本不完整");
  assert.equal(stats(["failed"]).ms, null);
});
test("require comparable artifacts across all runs", () => {
  const a = stats([ok(80), ok(110), ok(120)]);
  assert.equal(a.ms, 110);
  assert.equal(
    compare(a, stats([ok(10), ok(12, "xyz"), ok(14)]), 3),
    "产物不同，暂不比较",
  );
  assert.match(compare(a, stats([ok(55), ok(25), ok(56)]), 3), /代理.*50%/);
});
