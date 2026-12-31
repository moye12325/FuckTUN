import test from "node:test";
import assert from "node:assert/strict";
import { groupHistory } from "../src/history.ts";
const records = [
  [104, 1, 4, 1, 3, 6],
  [104, 2, 4, 1, 3, 60],
  [103, 1, 4, 1, 1, null],
  [102, 1, 4, 1, 3, 3],
  [101, 1, 4, 0, 3, 20],
  [100, 1, 12, 1, 3, 4],
  [99, 1, 5, 1, 3, 5],
  [98, 0, 4, 1, 3, 6],
];
test("environment filter is independent; no mixing registry, parameter, version, labels or failures", () => {
  const copy = structuredClone(records);
  const groups = groupHistory(records, 1);
  assert.equal(groups.length, 4);
  assert.deepEqual(
    groups[0].trend.map((p) => p.percent),
    [50, null, 100],
  );
  assert.deepEqual(
    groups[0].points.map((p) => p.percent),
    [100, null, 50],
  );
  assert.equal(groups[0].scale, 6);
  assert.equal(groupHistory(records, 0).length, 1);
  assert.equal(groupHistory(records, 2).length, 1);
  assert.equal(groupHistory(records, null).length, 6);
  assert.deepEqual(groupHistory(records, 3), []);
  assert.deepEqual(groupHistory(records, 99), []);
  assert.deepEqual(groupHistory([], null), []);
  assert.deepEqual(records, copy);
});
test("trend labels in English never depend on free-form strings", () => {
  const [group] = groupHistory(records, 1, true);
  assert.match(
    group.label,
    /Home · Claude Code · Cold install · Official · npm 10.9.8 · Proxy/,
  );
  assert.equal(group.trend[1].duration, "Not timed");
  assert.equal(group.trend[1].count, "1/3 OK");
});
