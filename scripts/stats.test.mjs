import test from "node:test";
import assert from "node:assert/strict";
import { stats, compare, matrix } from "../src/stats.ts";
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

test("only complete, comparable four-way runs qualify for a median", () => {
  const series = (time, id) =>
    stats([ok(time, id), ok(1000, id), ok(time - 1, id)]);
  const a = series(100),
    b = series(60),
    c = series(50),
    d = series(90);
  assert.match(matrix([a, b, c], 3), /不完整/);
  assert.match(matrix([a, b, c, stats([ok(20), "失败"])], 3), /不完整/);
  assert.match(matrix([a, b, c, series(1, "old")], 3), /产物不同/);
  assert.match(matrix([a, b, c, series(1, "")], 3), /产物不同/);
  assert.match(matrix(Array(4).fill(stats([ok(20)])), 1), /仅供参考/);
  assert.match(matrix([a, b, c, c], 3), /并列/);
  assert.match(matrix([a, b, c, d], 3), /镜像.*直连.*0.05 s/);
});
