import test from "node:test";
import assert from "node:assert/strict";
import { formatOutcome, probeKey, shellPayload } from "../src/terminalHub.ts";

test("shellPayload only sends the port and explicit public preset IDs", () => {
  for (const port of ["0", "70000", "abc", "7897|gitlab"])
    assert.equal(shellPayload(port, []), null);
  assert.equal(shellPayload(" 7897 ", []), "7897");
  assert.equal(
    shellPayload("7897", ["gitlab", "npmmirror"]),
    "7897|gitlab,npmmirror",
  );
  for (const id of [
    "private.invalid",
    "gitlab.com",
    "toString",
    "gitlab,gitee",
    "*",
  ])
    assert.equal(shellPayload("7897", [id]), null);
});

test("single HEAD reports observations including non-2xx, not speed verdicts", async () => {
  const hub = await import("../src/terminalHub.ts");
  assert.equal(hub.probeVerdict, undefined);
  for (const status of [200, 301, 405, 503]) {
    const reason =
      status === 200 ? "ok" : status === 301 ? "redirect" : "http_error";
    assert.equal(
      formatOutcome({ status, ms: 351, reason }, (s) => s),
      `HTTP ${status} · 351 ms`,
    );
  }
  assert.equal(
    formatOutcome({ status: 0, ms: 6000, reason: "timeout" }, (s) => `t:${s}`),
    "t:超时",
  );
});

test("probe state is scoped to scan and port, off home and only run by click", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (name) =>
    readFileSync(new URL(`../src/${name}.tsx`, import.meta.url), "utf8");
  assert.notEqual(probeKey(1, "7897"), probeKey(1, "7898"));
  assert.notEqual(probeKey(1, "7897"), probeKey(2, "7897"));
  assert.doesNotMatch(
    read("Overview"),
    /QuickProbe|未走代理|镜像可能绕代理|未在此页测试|开发终端归/,
  );
  assert.match(
    read("main"),
    /page === "audit"[\s\S]*<QuickProbe\s+key=\{probeKey\(data.rev, port\)\}/,
  );
  assert.ok(read("Overview").indexOf("常用工具配置") < read("Overview").indexOf("旧版终端配置"));
  const panel = read("QuickProbe");
  assert.doesNotMatch(panel, /建议直连|更快|3 秒|useEffect|setInterval/);
  assert.match(panel, /onClick=\{run\}/);
  assert.match(panel, /api.quickProbe\(\[...PROBE_TARGETS\]/);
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
