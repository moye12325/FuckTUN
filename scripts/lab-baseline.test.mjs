import test from "node:test";
import assert from "node:assert/strict";
import { baseline, batchKey } from "../src/labBaseline.ts";
const source = "https://registry.npmjs.org/";
const scan = { rev: 2, port: 7897, routes: ["proxy", "direct", "proxy"] };
const route = (id, registry = "", port = "7897") =>
  baseline({ id, registry }, scan, port, source);
test("only match the selected preset, public source and exact loopback entry", () => {
  assert.equal(route("github-refs"), "proxy");
  assert.equal(route("gitlab", "", "7898"), "direct");
  assert.equal(route("github", "", "7898"), null);
  assert.equal(route("claude-upgrade", source), "proxy");
  assert.equal(route("claude-mirror", "https://registry.npmmirror.com/"), null);
  assert.equal(route("pip", source), null);
  assert.equal(route("codex", "https://private.invalid/"), null);
  assert.equal(
    baseline(
      { id: "github", registry: "" },
      { ...scan, routes: ["unknown"] },
      "7897",
    ),
    null,
  );
});
test("a fresh scan or changed task cannot relabel prior samples", () => {
  const key = batchKey(1, [{ key: "a" }]);
  assert.notEqual(key, batchKey(2, [{ key: "a" }]));
  assert.notEqual(key, batchKey(1, [{ key: "b" }]));
});
