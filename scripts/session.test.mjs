import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
test("no whole-window proxy IPC or launch affordance in the shipped app", () => {
  for (const p of [
    "src-tauri/src/main.rs",
    "src-tauri/src/session.rs",
    "src/main.tsx",
    "src/api.ts",
    "src/Terminal.tsx",
  ]) {
    assert.equal(
      /session::terminal|async fn terminal\(|SessionLauncher|wholeWindow|临时终端|这次构建/.test(
        read(p),
      ),
      false,
      p,
    );
  }
  assert.match(read("src/Terminal.tsx"), /installed.includes/);
  assert.match(read("scripts/session-smoke.ps1"), /Expect '打开代理终端' 0/);
});
