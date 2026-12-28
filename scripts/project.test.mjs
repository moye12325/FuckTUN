import test from "node:test";
import assert from "node:assert/strict";
import { compare } from "../src/project.ts";
const blank = {
  status: "ok",
  registry: "none",
  proxy: false,
  httpsProxy: false,
  bypass: false,
};
const user = { ...blank, registry: "official", httpsProxy: true };
const project = { ...blank, registry: "mirror", bypass: true };
const environment = { overrideConfig: false, redirected: false, route: false };
const input = { user, project, environment };
test("local and global use per-key inheritance, not blanket overrides", () => {
  const { local, global } = compare(input);
  assert.deepEqual(local, {
    registry: "mirror",
    source: "project",
    proxy: "none",
    httpsProxy: "user",
    bypass: "project",
  });
  assert.deepEqual(global, {
    registry: "official",
    source: "user",
    proxy: "none",
    httpsProxy: "user",
    bypass: "none",
  });
  assert.deepEqual(compare({ ...input, project: blank }).local, global);
  assert.equal(
    compare({ ...input, user: blank, project: blank }).local.source,
    "none",
  );
});
test("protected project does not pollute global; environment and redirects lower confidence", () => {
  const blocked = compare({
    ...input,
    project: { ...blank, status: "protected" },
  });
  assert.equal(blocked.local.source, "unknown");
  assert.equal(blocked.global.source, "user");
  for (const key of ["redirected", "overrideConfig"]) {
    const result = compare({
      ...input,
      environment: { ...environment, [key]: true },
    });
    assert.equal(result.local.source, "unknown");
    assert.equal(result.global.source, "unknown");
  }
  const env = compare({
    ...input,
    environment: { ...environment, route: true },
  });
  assert.equal(env.local.source, "project");
  assert.equal(env.global.httpsProxy, "unknown");
});

import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  existsSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
const npm = join(dirname(process.execPath), "node_modules/npm/bin/npm-cli.js");
test(
  "npm 10 offline CLI agrees on local A, local B and global A",
  { skip: !existsSync(npm) },
  (t) => {
    const root = mkdtempSync(join(tmpdir(), "ft-npm-check-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const env = {
      SystemRoot: process.env.SystemRoot,
      HOME: root,
      USERPROFILE: root,
      APPDATA: root,
      LOCALAPPDATA: root,
      TEMP: root,
      TMP: root,
    };
    const cli = (cwd, ...args) =>
      execFileSync(
        process.execPath,
        [
          npm,
          "--offline",
          "--update-notifier=false",
          `--cache=${join(root, "cache")}`,
          `--userconfig=${join(root, "user.ini")}`,
          `--globalconfig=${join(root, "global.ini")}`,
          ...args,
        ],
        { env, cwd, encoding: "utf8", windowsHide: true, timeout: 10000 },
      ).trim();
    const version = cli(root, "--version");
    if (!version.startsWith("10.")) return t.skip("npm 10 fixture");
    t.diagnostic(`npm ${version}`);
    const url = {
      official: "https://registry.npmjs.org/",
      mirror: "https://registry.npmmirror.com/",
    };
    writeFileSync(
      join(root, "user.ini"),
      `registry=${url.official}\nhttps-proxy=http://127.0.0.1:7890\n`,
    );
    writeFileSync(join(root, "global.ini"), "");
    for (const name of ["A", "B"]) {
      const cwd = join(root, name);
      mkdirSync(cwd);
      writeFileSync(join(cwd, "package.json"), "{}");
      if (name === "A")
        writeFileSync(
          join(cwd, ".npmrc"),
          `registry=${url.mirror}\nnoproxy=localhost\n`,
        );
      const expected = compare({
        ...input,
        project: name === "A" ? project : blank,
      });
      assert.equal(
        cli(cwd, "config", "get", "registry"),
        url[expected.local.registry],
      );
      assert.equal(
        cli(cwd, "config", "get", "https-proxy"),
        "http://127.0.0.1:7890",
      );
      assert.equal(
        cli(cwd, "--global", "config", "get", "registry"),
        url[expected.global.registry],
      );
    }
  },
);

test("fresh selections clear previous evidence and only fixed failure labels reach UI", async () => {
  const { openProject } = await import("../src/project.ts");
  let state = { report: input };
  const update = (next) => {
    state = next;
  };
  const selection = openProject(async () => null, update);
  assert.deepEqual(state, { busy: true });
  await selection;
  assert.deepEqual(state, {});
  await openProject(async () => input, update);
  assert.deepEqual(state, { report: input });
  await openProject(async () => {
    throw Error("CANARY");
  }, update);
  assert.deepEqual(state, { failure: "picker" });
  await openProject(async () => {
    throw "workspace";
  }, update);
  assert.deepEqual(state, { failure: "workspace" });
});

import { npmInsight, gitInsight } from "../src/project.ts";
test("npm mirror plus proxy is a review prompt; bypass presence never proves a route", () => {
  const s = compare(input);
  assert.equal(npmInsight(s.local), "checkExclusion");
  assert.equal(npmInsight(s.global), "proxy");
  assert.equal(npmInsight({ ...s.local, bypass: "none" }), "mirrorProxy");
  assert.equal(
    npmInsight({ ...s.local, bypass: "none", httpsProxy: "none" }),
    "noProxy",
  );
  for (const key of ["registry", "proxy", "httpsProxy", "bypass"])
    assert.equal(npmInsight({ ...s.local, [key]: "unknown" }), "unknown");
});
test("Git describes origin-specific differences without inferring effective route", () => {
  const layer = { general: "none", github: "none", gitlab: "none" };
  const g = {
    origin: "github",
    environment: false,
    user: { ...layer, github: "local" },
    project: { ...layer, github: "empty" },
  };
  assert.equal(gitInsight(g), "different");
  assert.equal(gitInsight({ ...g, origin: "gitlab" }), "unconfigured");
  assert.equal(gitInsight({ ...g, origin: "ssh" }), "ssh");
  assert.equal(gitInsight({ ...g, origin: "unknown" }), "unknown");
  assert.equal(gitInsight({ ...g, environment: true }), "environment");
  assert.equal(
    gitInsight({ ...g, user: { ...layer, github: "unknown" } }),
    "unknown",
  );
  assert.equal(gitInsight({ ...g, project: layer }), "userOnly");
  assert.equal(
    gitInsight({ ...g, project: { ...layer, general: "empty" } }),
    "mixedScopes",
  );
  assert.equal(gitInsight({ ...g, project: g.user }), "both");
});
