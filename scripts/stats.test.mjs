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
  assert.match(matrix([a, b, c, series(2, "old")], 3), /产物不同/);
  assert.match(matrix([a, b, c, series(2, "")], 3), /产物不同/);
  assert.match(matrix(Array(4).fill(stats([ok(20)])), 1), /仅供参考/);
  assert.match(matrix([a, b, c, c], 3), /并列/);
  assert.match(matrix([a, b, c, d], 3), /镜像.*直连.*0.05 s/);
});

test("a single pair is not a recommendation", () => {
  assert.match(compare(stats([ok(10)]), stats([ok(100)]), 1), /仅供参考/);
});

test("require matched starts and preparation evidence across all upgrade groups", () => {
  const u = (start, setup_ms = 200) => ({ ...ok(10), start, setup_ms });
  const group = (x) => stats([u("old"), u("old", 5000), x], true);
  const good = group(u("old"));
  assert.equal(good.ms, 10);
  assert.match(compare(good, good, 3), /接近/);
  for (const x of [
    u("other"),
    u(""),
    u("old", -1),
    ok(10),
    { ...ok(10), start: "old" },
  ]) {
    const bad = group(x);
    assert.match(compare(good, bad, 3), /起点|不完整/);
    assert.match(matrix([good, good, bad, good], 3), /起点|不完整/);
  }
  const noProof = stats([ok(10), ok(10), ok(10)], true);
  assert.match(compare(noProof, noProof, 3), /起点|不完整/);
});
test("extra failures and invalid durations never qualify", () => {
  const complete = stats([ok(1), ok(2), ok(3)]);
  for (const tail of [[ok(3), "已取消"], [ok(-1)], [ok(Infinity)]]) {
    const partial = stats([ok(1), ok(2), ...tail]);
    assert.match(compare(complete, partial, 3), /不完整/);
  }
});

test("no first-hop evidence from vacuous or partial samples", () => {
  assert.equal(stats([]).verified, false);
  assert.equal(stats(["failure"]).verified, false);
  assert.equal(stats([ok(30), "failure"]).verified, false);
  assert.equal(stats([{ ...ok(30), verified: false }]).verified, false);
  assert.equal(stats([ok(30)]).verified, true);
});
test("rank parameter groups, never claim the actual network route", () => {
  const a = stats([ok(50), ok(50), ok(50)]);
  const b = stats([ok(100), ok(100), ok(100)]);
  assert.match(compare(a, b, 3), /直连参数组/);
  assert.match(compare(b, a, 3), /代理参数组/);
  assert.match(matrix([a, b, b, b], 3), /直连参数组/);
});
