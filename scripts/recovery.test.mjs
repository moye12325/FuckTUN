import test from "node:test";
import assert from "node:assert/strict";
import { actions } from "../src/recovery.ts";
test("no default persistence; only restart permits a scoped restore", () => {
  assert.deepEqual(actions("offer"), ["keep"]);
  assert.deepEqual(actions("saved"), ["forget"]);
  assert.deepEqual(actions("ready"), ["restore", "forget"]);
  assert.deepEqual(actions("changed"), ["forget"]);
  for (const invalid of ["blocked", undefined, "other", "toString"])
    assert.deepEqual(actions(invalid), []);
});
