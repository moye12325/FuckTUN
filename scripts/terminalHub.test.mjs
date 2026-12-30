import test from "node:test";
import assert from "node:assert/strict";
import {
  formatOutcome,
  npmMismatch,
  probeVerdict,
  shellPayload,
} from "../src/terminalHub.ts";

test("shellPayload only sends the port and explicit public preset IDs", () => {
  for (const port of ["0", "70000", "abc", "7897|gitlab"])
    assert.equal(shellPayload(port, []), null);
  assert.equal(shellPayload(" 7897 ", []), "7897");
  assert.equal(shellPayload("7897", ["gitlab", "npmmirror"]), "7897|gitlab,npmmirror");
  for (const id of ["private.invalid", "gitlab.com", "toString", "gitlab,gitee", "*"])
    assert.equal(shellPayload("7897", [id]), null);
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

test("advanced route requests never forward private keys, groups or exclusions", async () => {
  const { publicRouteRequest } = await import("../src/terminalHub.ts");
  assert.equal(publicRouteRequest("git", "private.invalid", ""), false);
  assert.equal(
    publicRouteRequest("git", "github.com", "http://private.invalid"),
    false,
  );
  assert.equal(
    publicRouteRequest("git", "github.com", "http://127.0.0.1:7897"),
    true,
  );
  assert.equal(
    publicRouteRequest("npm", "proxy", "http://private.invalid"),
    false,
  );
  assert.equal(
    publicRouteRequest("shell", "pwsh", "7897|private.invalid"),
    false,
  );
  assert.equal(
    publicRouteRequest("shell", "gitbash", "7897|gitlab,gitee"),
    false,
  );
  assert.equal(publicRouteRequest("shell", "powershell", null), true);
  assert.equal(
    publicRouteRequest("clash", "github.com.private.invalid", "DIRECT"),
    false,
  );
  assert.equal(
    publicRouteRequest("clash", "github.com", "private.invalid"),
    false,
  );
  assert.equal(
    publicRouteRequest("npm", "noproxy", "localhost,private.invalid"),
    false,
  );
  assert.equal(
    publicRouteRequest(
      "npm",
      "noproxy",
      "localhost,127.0.0.1,registry.npmmirror.com",
    ),
    true,
  );
  assert.equal(publicRouteRequest("git", "gitlab.com", ""), true);
  assert.equal(publicRouteRequest("clash", "github.com", "#1"), false);
  assert.equal(publicRouteRequest("clash", "github.com", "DIRECT"), false);
  assert.equal(publicRouteRequest("clash", "github.com", null), false);
});
