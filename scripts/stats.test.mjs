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

test("missing, malformed or whitespace identity cannot be equal evidence", () => {
  for (const id of [undefined, null, " ", 0, "a\nb"]) {
    const missing = { ...ok(30), commit: id };
    const s = stats([missing, missing, missing]);
    assert.match(compare(s, s, 3), /产物|不完整/);
    const upgrade = { ...ok(30), start: id, setup_ms: 10 };
    const u = stats([upgrade, upgrade, upgrade], true);
    assert.match(compare(u, u, 3), /起点|不完整/);
  }
});

import { checkedSample } from "../src/stats.ts";
test("a result must belong to its parameter group and task", () => {
  const oid = "e".repeat(40);
  const git = { ...ok(100, oid), verified: false };
  assert.deepEqual(checkedSample("github", null, git), git);
  assert.deepEqual(checkedSample("gitlab", 7897, { ...git, port: 7897 }), {
    ...git,
    port: 7897,
  });
  for (const sample of [
    git,
    { ...git, port: 1234 },
    { ...git, port: 7897, verified: true },
  ]) {
    assert.equal(typeof checkedSample("github", 7897, sample), "string");
  }
  for (const commit of [
    "abc",
    "0".repeat(40),
    oid + "\n",
    "_".repeat(40),
    true,
    null,
  ]) {
    assert.equal(
      typeof checkedSample("gitlab", null, { ...git, commit }),
      "string",
    );
  }
  const noBoundary = checkedSample("github", null, { ...git, commit: "" });
  assert.equal(noBoundary.ms, 100);
  const a = stats([noBoundary, noBoundary, noBoundary]);
  assert.match(compare(a, a, 3), /产物/);
  const wheel = { ...git, commit: "e".repeat(16) };
  assert.deepEqual(checkedSample("pip", null, wheel), wheel);
  const peer = { ...wheel, port: 7897, verified: true };
  assert.deepEqual(checkedSample("conda", 7897, peer), peer);
  assert.equal(typeof checkedSample("pip", null, git), "string");
  assert.equal(typeof checkedSample("unknown", null, git), "string");
});
test("upgrade version pair and digest must both match the preset", () => {
  const prefix = " · " + "a".repeat(64);
  const cold = { npm: "10.9.8", ...ok(1234, "2.1.358" + prefix), bytes: 0, verified: false };
  const good = { ...cold, setup_ms: 2000, start: "2.1.357" + prefix };
  for (const id of ["claude-upgrade", "claude-upgrade-mirror"]) {
    assert.deepEqual(checkedSample(id, null, good), good);
    for (const s of [
      cold,
      { ...good, start: good.commit },
      { ...good, commit: good.start },
      { ...good, start: "2.1.357 · a" },
      { ...good, setup_ms: -1 },
    ])
      assert.equal(typeof checkedSample(id, null, s), "string");
  }
  for (const id of ["claude", "codex-mirror", "gemini"]) {
    assert.deepEqual(checkedSample(id, null, cold), cold);
    assert.equal(typeof checkedSample(id, null, good), "string");
  }
});

test("ref checks require exact HEAD evidence without pack bytes", () => {
  const ref = { ...ok(61, "d".repeat(40)), verified: false, bytes: 0 };
  for (const task of ["github-refs", "gitlab-refs"]) {
    assert.equal(checkedSample(task, null, ref), ref);
    for (const bad of [
      { bytes: 2 },
      { commit: "" },
      { commit: "0".repeat(40) },
      { verified: true },
    ])
      assert.equal(
        typeof checkedSample(task, null, { ...ref, ...bad }),
        "string",
      );
  }
  assert.equal(typeof checkedSample("github", null, ref), "string");
});

test("only approved npm runners, never compare across versions", () => {
  const base = { ...ok(100, "1.2.3 · " + "a".repeat(64)), verified: false, bytes: 0 };
  for (const npm of [undefined, "10.9.7", "10.9.9-dev"]) assert.equal(typeof checkedSample("codex", null, {...base, npm}), "string");
  const samples = ["10.9.8", "10.9.9"].map(npm => checkedSample("codex", null, {...base, npm}));
  assert.ok(samples.every(x => typeof x !== "string"));
  const [a,b] = samples.map(x => stats(Array(3).fill(x)));
  assert.match(compare(a,b,3),/版本/);
  assert.match(matrix([a,a,b,b],3),/版本/);
});

test("npm peer evidence requires a matching proxy group and complete series", () => {
  const s = { ...ok(10, "1.0.0 · " + "a".repeat(64)), npm: "10.9.9", bytes: 0, port: 7897 };
  assert.equal(checkedSample("codex", 7897, s), s);
  assert.equal(typeof checkedSample("codex", null, {...s, port: null}), "string");
  assert.equal(typeof checkedSample("codex", 8888, s), "string");
  assert.equal(stats([s,{...s,verified:false}]).verified,false);
});
