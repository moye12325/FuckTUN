// Explicit offline CLI check, not part of the desktop suite. Do not run older
// binaries: before M4-D they ignored arguments and opened the desktop window.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const exe = fileURLToPath(
  new URL("../src-tauri/target/release/fucktun.exe", import.meta.url),
);
assert.ok(
  readFileSync(exe).includes("Usage: fucktun doctor"),
  "Build a doctor-capable release first",
);
const env = {
  SystemRoot: process.env.SystemRoot,
  TEMP: process.env.TEMP,
  TMP: process.env.TEMP,
  https_proxy: "http://127.0.0.1:7897",
  NO_PROXY: "registry.npmmirror.com,synthetic.invalid",
  NPM_CONFIG_REGISTRY: "https://registry.npmmirror.com/",
  PIP_INDEX_URL: "https://user:fixture-marker@synthetic.invalid/",
};
const times = [];
function run(args, expected = 0) {
  const start = performance.now();
  const p = spawnSync(exe, ["doctor", ...args], {
    env,
    windowsHide: true,
    encoding: "utf8",
    timeout: 5000,
    maxBuffer: 16384,
  });
  if (expected === 0) times.push(Math.ceil(performance.now() - start));
  assert.ok(!p.error && p.status === expected, "unexpected CLI exit");
  assert.ok(!/synthetic\.invalid|fixture-marker/.test(p.stdout + p.stderr));
  assert.ok(expected ? !p.stdout : !p.stderr);
  return expected ? p.stderr : p.stdout;
}
const report = JSON.parse(run(["--json"]));
assert.ok(report.scope === "process_env");
assert.ok(report.proxies.HTTPS_PROXY.port === 7897);
assert.ok(report.proxies.HTTP_PROXY.state === "unset");
assert.ok(report.sources.PIP_INDEX_URL === "other");
assert.ok(report.sources.NPM_CONFIG_REGISTRY === "npmmirror");
assert.ok(report.no_proxy.listed.join() === "registry.npmmirror.com");
assert.ok(run([]).includes("当前进程"));
assert.ok(run(["--en"]).includes("Current process"));
assert.ok(run(["--fixture-marker"], 2).includes("Usage:"));
console.log(`doctor pipe OK (JSON / zh / en): ${times.join(" / ")} ms`);
