import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, existsSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const available = spawnSync(
  "pwsh",
  ["-NoProfile", "-Command", "$PSVersionTable.PSVersion.Major"],
  { encoding: "utf8" },
);
const options = {
  skip: process.platform !== "win32" && available.status !== 0,
};
const run = (args) =>
  spawnSync(
    "pwsh",
    ["-NoProfile", "-File", "scripts/desktop-suite.ps1", ...args],
    { cwd: root, encoding: "utf8", timeout: 20000 },
  );

test(
  "desktop suite defaults to a complete offline plan, without starting an application",
  options,
  () => {
    const result = run([]);
    assert.equal(result.status, 0, result.stderr);
    const cases = JSON.parse(result.stdout);
    assert.deepEqual(
      cases.map((c) => c.name),
      [
        "Guided",
        "Cancel",
        "Confirm",
        "Project",
        "Git",
        "Tools",
        "History",
        "Base",
        "Shell",
      ],
    );
    assert.equal(new Set(cases.map((c) => c.marker)).size, 9);
    assert.deepEqual(cases.at(-1).arguments, ["-SkipPublic", "-VerifyShell"]);
    assert.ok(readFileSync(join(root, "scripts/shell-smoke.ps1"), "utf8").includes(cases.at(-1).marker));
    for (const entry of cases)
      assert.ok(entry.arguments.includes("-SkipPublic"));
    assert.ok(
      cases.find((c) => c.name === "Cancel").arguments.includes("Cancel"),
    );
    assert.ok(
      cases.find((c) => c.name === "Confirm").arguments.includes("Confirm"),
    );
  },
);

test(
  "desktop suite fails closed before creating output or launching an invalid application",
  options,
  (t) => {
    const fixture = mkdtempSync(join(tmpdir(), "ft-suite-contract-"));
    t.after(() => rmSync(fixture, { recursive: true, force: true }));
    for (const [args, expected] of [
      [["-Run"], /requires -SkipPublic/],
      [["-SkipPublic"], /Specify -Run/],
      [["-Run", "-SkipPublic"], /requires -Executable and -OutputDir/],
      [
        [
          "-Run",
          "-SkipPublic",
          "-Executable",
          join(fixture, "missing.exe"),
          "-OutputDir",
          join(fixture, "output"),
        ],
        /Application file not found/,
      ],
    ]) {
      const result = run(args);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr + result.stdout, expected);
      assert.equal(existsSync(join(fixture, "output")), false);
    }
  },
);

test(
  "desktop suite checks markers and exit codes, stops on failure, preserves not-run evidence and existing logs",
  options,
  (t) => {
    const fixture = mkdtempSync(join(tmpdir(), "ft-suite-results-"));
    t.after(() => rmSync(fixture, { recursive: true, force: true }));
    const result = spawnSync(
      "pwsh",
      [
        "-NoProfile",
        "-File",
        "scripts/desktop-suite.contract.ps1",
        "-Fixture",
        fixture,
      ],
      { cwd: root, encoding: "utf8", timeout: 20000 },
    );
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.match(
      result.stdout,
      /Desktop suite contract passed: success, wrong marker, nonzero exit, exception, existing output/,
    );
  },
);

test("offline workers use the four-section navigation and scope shell actions by name", () => {
  const read = (file) => readFileSync(join(root, file), "utf8");
  const smoke = read("scripts/smoke.ps1");
  const project = read("scripts/project-smoke.ps1");
  assert.ok(!/Click '(网络诊断|设置|网络测速|Diagnostics)'/.test(smoke + project));
  assert.ok(project.includes("Click 'Advanced'; Click 'Project diagnostics'"));
  assert.ok(smoke.includes("Click '高级工具';Click '网络实验室'"));
  assert.ok(smoke.includes("Click '高级工具';Click '配置检查'"));
  assert.ok(smoke.includes("Expect 'Clash 联动' 0"));
  assert.ok(smoke.includes("Unexpected Clash change"));
  for (const file of ["src/main.tsx", "src/SourceHub.tsx"]) {
    assert.doesNotMatch(read(file), /tool: "clash"|Clash 联动|添加到 Clash/);
  }
  assert.ok(read("scripts/shell-smoke.ps1").includes("Click 'Git Bash · 移除托管'"));
  assert.ok(read("src/Overview.tsx").includes('aria-label={`${shell.name} ·'));
});

test("terminal, routes and uv workers cannot run online or alongside another mode", options, () => {
  for (const mode of ["-VerifyRoutes", "-VerifySession", "-VerifyUv"]) {
    for (const [flags, reason] of [
      [[], /require -SkipPublic/],
      [["-SkipPublic", "-VerifyShell"], /Select one verification mode/],
    ]) {
      const result = spawnSync(
        "pwsh",
        ["-NoProfile", "-File", "scripts/smoke.ps1", "-Executable", "missing-fixture.exe", mode, ...flags],
        { cwd: root, encoding: "utf8", timeout: 10000 },
      );
      assert.notEqual(result.status, 0);
      assert.ok(reason.test(result.stderr + result.stdout), `${mode}: ${reason}`);
    }
  }
});

test("offline lab desktop exercise covers metadata previews, scoped export and trend filters", () => {
  const fixture = readFileSync(join(root, "scripts/smoke.ps1"), "utf8");
  assert.ok(fixture.includes("PickFixture '导出脱敏图表' $reportFolder"));
  assert.ok(fixture.includes("SelectOption '查看环境趋势' '办公'"));
  assert.ok(fixture.includes("@('pnpm','uv','Cargo')"));
  assert.ok(fixture.includes("Unexpected report content"));
});
