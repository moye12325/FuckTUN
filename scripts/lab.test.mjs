import test from "node:test";
import assert from "node:assert/strict";
import { labCases } from "../src/lab.ts";
const mirror = "https://registry.npmmirror.com/";
const official = "https://registry.npmjs.org/";
const cases = (
  mode,
  source,
  upgrade = false,
  port = "7897",
  rounds = 1,
  id = "claude",
) => labCases(id, mode, source, upgrade, port, rounds);
test("current source is exact, never silently falls back, and only accepts presets", () => {
  for (const bad of [
    null,
    undefined,
    "",
    mirror + "foo",
    "https://other.invalid/",
  ])
    assert.deepEqual(cases("current", bad), []);
  assert.equal(cases("current", mirror)[0].id, "claude-mirror");
  assert.equal(cases("current", official)[0].id, "claude");
  assert.deepEqual(
    cases("dual", null, true).map((c) => c.id),
    ["claude-upgrade", "claude-upgrade-mirror"],
  );
  assert.equal(cases("official", mirror, true)[0].registry, official);
  assert.equal(
    cases("current", mirror, true, "7897", 1, "codex")[0].id,
    "codex-mirror",
  );
  assert.deepEqual(cases("dual", null, true, "7897", 1, "arbitrary"), []);
});
test("switching protocol, preset, port or rounds never reuses a different series", () => {
  const all = [
    cases("official"),
    cases("current", official),
    cases("current", mirror),
    cases("dual"),
    cases("dual", null, true),
    cases("official", null, false, "8090"),
    cases("official", null, false, "7897", 3),
  ].flat();
  assert.equal(new Set(all.map((c) => c.key)).size, 9);
});

test("scan/undo and benchmark exclude each other before React can rerender", async () => {
  const { Activity } = await import("../src/lab.ts");
  const lock = new Activity();
  for (const [first, second] of [
    ["scan", "bench"],
    ["bench", "scan"],
  ]) {
    assert.equal(lock.begin(first), true);
    assert.equal(lock.begin(first), false);
    assert.equal(lock.begin(second), false);
    lock.end(second);
    assert.equal(lock.begin(second), false);
    lock.end(first);
  }
});

test("tool replay excludes scan and benchmark until the matching operation ends", async () => {
  const { Activity } = await import("../src/lab.ts");
  const lock = new Activity();
  assert.equal(lock.active, false);
  assert.equal(lock.begin("verify"), true);
  assert.equal(lock.active, true);
  for (const other of ["scan", "bench"]) {
    assert.equal(lock.begin(other), false);
    lock.end(other);
    assert.equal(lock.active, true);
  }
  lock.end("verify");
  assert.equal(lock.active, false);
});

test("low traffic Git presets stay separate from shallow clone samples", () => {
  for (const id of ["github", "gitlab"]) {
    const ref = labCases(id, "official", null, false, "7897", 3, true)[0];
    assert.equal(ref.id, `${id}-refs`);
    assert.notEqual(
      ref.key,
      cases("official", null, false, "7897", 3, id)[0].key,
    );
  }
  assert.equal(
    labCases("pip", "official", null, false, "7897", 3, true)[0].id,
    "pip",
  );
});
