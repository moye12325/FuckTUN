import test from "node:test";
import assert from "node:assert/strict";
import { stats } from "../src/stats.ts";
import { suggestion } from "../src/labAdvice.ts";
const group = (ms, extra = {}) =>
  stats([1, 2, 3].map(() => ({ ms, commit: "abc", verified: true, ...extra })));
const a = group(800),
  b = group(1200);
const opts = {
  id: "github",
  baseline: "proxy",
  complete: true,
  locked: false,
  rounds: 3,
  pair: [a, b],
};
const preview = (overrides = {}) => suggestion({ ...opts, ...overrides });
test("preview only meaningful same-task improvements, not HEAD, references or small fluctuations", () => {
  assert.deepEqual(preview(), {
    from: "proxy",
    to: "direct",
    before: 1200,
    after: 800,
    delta: 33,
  });
  assert.equal(preview({ baseline: "direct", pair: [b, a] }).to, "proxy");
  for (const bad of [
    { id: "github-refs" },
    { id: "cargo-index" },
    { baseline: null },
    { locked: true },
    { complete: false },
    { rounds: 1 },
    { pair: [b, b] },
    { pair: [b, a] },
    { pair: [group(1150), b] },
    { pair: [group(100), group(150)] },
    { pair: [a, group(1200, { commit: "" })] },
    { pair: [a, stats(["error"])] },
  ])
    assert.equal(preview(bad), null);
});
test("npm respects explicit bypass, requires first-hop proof and all four groups in dual mode", () => {
  const npm = { npm: "10.9.8" };
  const pair = [group(800, npm), group(1200, npm)];
  const opts = { id: "codex-mirror", pair, dual: [...pair, ...pair] };
  assert.equal(preview(opts).to, "direct");
  for (const bad of [
    { dual: pair },
    {
      dual: [
        ...pair,
        ...pair.slice(1),
        group(1000, { ...npm, commit: "different" }),
      ],
    },
    {
      dual: undefined,
      pair: [pair[0], group(1300, { ...npm, verified: false })],
    },
    { dual: undefined, pair: [pair[0], group(1300, { npm: "10.9.9" })] },
    { baseline: "direct", pair: [pair[1], pair[0]] },
  ])
    assert.equal(preview({ ...opts, ...bad }), null);
});
