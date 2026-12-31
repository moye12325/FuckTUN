import test from "node:test";
import assert from "node:assert/strict";
import { reportData } from "../src/labReport.ts";
const bad = "<script>private.invalid/token</script>";
const sample = {
  attempts: 3,
  success: 3,
  ms: 920,
  ids: [bad],
  port: 7897,
  name: bad,
};
test("exports only fixed identifiers, complete timings and counts", () => {
  const report = reportData(
    ["github-refs"],
    [sample, { ...sample, ms: 555, success: 2 }],
    3,
    true,
  );
  assert.deepEqual(report, {
    english: true,
    rounds: 3,
    tasks: [
      {
        id: "github-refs",
        groups: [
          { success: 3, ms: 920 },
          { success: 2, ms: null },
        ],
      },
    ],
  });
  assert.doesNotMatch(JSON.stringify(report), /7897|script|private|555/);
});
test("no report for untrusted labels, missing or invalid counters", () => {
  for (const item of [
    { ms: NaN },
    { ms: 0 },
    { ms: 120001 },
    { ms: bad },
    { attempts: 2 },
    { success: -1 },
    { success: 4 },
  ])
    assert.equal(
      reportData(["pip"], [sample, { ...sample, ...item }], 3, false),
      null,
    );
  for (const ids of [[bad], [], ["pip", "conda"]])
    assert.equal(reportData(ids, [sample, sample], 3, false), null);
});
