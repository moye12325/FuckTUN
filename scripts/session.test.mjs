import test from "node:test";
import assert from "node:assert/strict";
import { sessionRequest, launchTargets } from "../src/sessionLaunch.ts";

test("only discovered fixed launch targets can be requested, with no extra args", () => {
  for (const id of [
    "cmd",
    "pwsh",
    "powershell",
    "gitbash",
    "codex",
    "gemini",
    "claude",
  ]) {
    assert.deepEqual(sessionRequest(id, [id], "7897", ["gitlab"]), {
      target: id,
      request: "7897|gitlab",
      replace: false,
    });
    assert.equal(
      launchTargets[id].agent,
      ["codex", "gemini", "claude"].includes(id),
    );
    assert.equal(sessionRequest(id, [], "7897", []), null);
  }
  for (const bad of [
    "__proto__",
    "constructor",
    "cmd.exe",
    "codex --help",
    "..\\pwsh",
  ]) {
    assert.equal(sessionRequest(bad, [bad], "7897", []), null);
  }
  for (const bad of ["-1", "0", "65536", "7897|gitlab"])
    assert.equal(sessionRequest("cmd", ["cmd"], bad, []), null);
  for (const ids of [["gitlab", "gitlab"], ["private.invalid"]])
    assert.equal(sessionRequest("cmd", ["cmd"], "7897", ids), null);
});

test("conflict consent bound to target, port and bypass list", () => {
  const targets = ["cmd", "pwsh"];
  const prior = sessionRequest("cmd", targets, "7897", []);
  assert.equal(sessionRequest("cmd", targets, "7897", [], prior).replace, true);
  assert.equal(
    sessionRequest("cmd", targets, "7898", [], prior).replace,
    false,
  );
  assert.equal(
    sessionRequest("cmd", targets, "7897", ["gitlab"], prior).replace,
    false,
  );
  assert.equal(
    sessionRequest("pwsh", targets, "7897", [], prior).replace,
    false,
  );
});
