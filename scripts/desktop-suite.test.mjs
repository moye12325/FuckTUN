import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, existsSync, rmSync } from "node:fs";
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
      ],
    );
    assert.equal(new Set(cases.map((c) => c.marker)).size, 8);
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
