import test from "node:test";
import assert from "node:assert/strict";
import {
  formatOutcome,
  npmMismatch,
  probeVerdict,
  shellPayload,
} from "../src/terminalHub.ts";

test("shellPayload validates port and cleans comma-separated NO_PROXY list", () => {
  assert.equal(shellPayload("0", "gitlab.com"), null);
  assert.equal(shellPayload("70000", "gitlab.com"), null);
  assert.equal(shellPayload("abc", "gitlab.com"), null);
  assert.equal(
    shellPayload("7897", " gitlab.com , , .corp.internal "),
    "7897|gitlab.com,.corp.internal",
  );
  assert.equal(shellPayload("7897", "   "), "7897");
});

test("probeVerdict distinguishes proxy-only, direct-only, faster, and failure", () => {
  const ok = (ms) => ({ ok: true, status: 200, ms, reason: "ok" });
  const fail = (reason = "timeout") => ({
    ok: false,
    status: 0,
    ms: null,
    reason,
  });

  assert.equal(
    probeVerdict({ id: "github", label: "GitHub", direct: fail(), proxy: ok(280) }),
    "proxy_only",
  );
  assert.equal(
    probeVerdict({ id: "gitlab", label: "GitLab", direct: ok(120), proxy: fail() }),
    "direct_only",
  );
  assert.equal(
    probeVerdict({ id: "npmjs", label: "npm", direct: ok(1200), proxy: ok(250) }),
    "proxy_faster",
  );
  assert.equal(
    probeVerdict({
      id: "npmmirror",
      label: "npmmirror",
      direct: ok(90),
      proxy: ok(420),
    }),
    "direct_faster",
  );
  assert.equal(
    probeVerdict({ id: "pypi", label: "PyPI", direct: fail(), proxy: fail() }),
    "both_failed",
  );
  assert.equal(formatOutcome(ok(245)), "245 ms");
  assert.equal(formatOutcome(fail("timeout")), "超时");
});

test("npmMismatch flags official registry without proxy and mirror detour", () => {
  const base = {
    npm: { rows: [], error: "" },
    sources: [{ tool: "npm", bypass: false }],
    evidence: [{}, {}, { declared: "official" }],
  };
  assert.equal(npmMismatch(base), "official_no_proxy");
  assert.equal(
    npmMismatch({
      ...base,
      npm: { rows: [{ key: "https-proxy", value: "http://127.0.0.1:7897", editable: true }], error: "" },
    }),
    "ok",
  );
  assert.equal(
    npmMismatch({
      ...base,
      sources: [{ tool: "npm", bypass: true }],
    }),
    "mirror_via_proxy",
  );
});
