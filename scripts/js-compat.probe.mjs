import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createServer } from "node:http";
import { once } from "node:events";
import { mkdtemp, mkdir, writeFile, realpath, rm } from "node:fs/promises";
import { join, dirname, resolve } from "node:path";

// Manual Windows compatibility probe. No CLI starts during a desktop scan.
const parent = resolve("src-tauri/target/js-check");
const modules = join(parent, "node_modules");
const npm = "https://registry.npmjs.org/";
const mirror = "https://registry.npmmirror.com/";
async function sandbox(t) {
  const home = await mkdtemp(join(parent, "fixture-"));
  t.after(async () => {
    if (dirname(await realpath(home)) === (await realpath(parent)))
      await rm(home, { recursive: true });
  });
  const cwd = join(home, "project");
  const config = join(home, "xdg", "pnpm");
  await mkdir(config, { recursive: true });
  await mkdir(cwd);
  await writeFile(
    join(cwd, "package.json"),
    '{"name":"ft-sample","private":true}',
  );
  const { PATH, SystemRoot, ComSpec, PATHEXT } = process.env;
  const env = {
    PATH,
    SystemRoot,
    ComSpec,
    PATHEXT,
    CI: "1",
    NO_UPDATE_NOTIFIER: "1",
    HOME: home,
    USERPROFILE: home,
    APPDATA: home,
    LOCALAPPDATA: home,
    TEMP: home,
    TMP: home,
    XDG_CONFIG_HOME: dirname(config),
  };
  const run = async (cmd, ...args) =>
    (
      await promisify(execFile)(cmd, args, {
        env,
        cwd,
        windowsHide: true,
        timeout: 12000,
      })
    ).stdout.trim();
  return { home, config, run, env };
}
for (const [version, cmd] of [
  [
    "10.30.3",
    [
      process.execPath,
      join(process.env.APPDATA, "npm/node_modules/pnpm/bin/pnpm.cjs"),
    ],
  ],
  ["11.29.1", [process.execPath, join(modules, "pnpm/bin/pnpm.mjs")]],
  ["12.31.0", [join(modules, "@pnpm/exe.win32-x64/pnpm.exe")]],
])
  test(`pnpm ${version} config get registry`, async (t) => {
    const { home, config, run } = await sandbox(t);
    assert.equal(await run(...cmd, "--version"), version);
    const read = () => run(...cmd, "config", "get", "registry");
    const modern = !version.startsWith("10.");
    await writeFile(join(home, ".npmrc"), `registry=${mirror}\n`);
    assert.equal(await read(), mirror);
    await writeFile(join(config, "auth.ini"), `registry=${npm}\n`);
    assert.equal(await read(), modern ? npm : mirror);
    await writeFile(join(config, "config.yaml"), `registry: ${mirror}\n`);
    assert.equal(await read(), mirror);
    await writeFile(join(config, "config.yaml"), `registry: ${npm}\n`);
    assert.equal(await read(), modern ? npm : mirror);
  });
test("Bun 1.5.0 registry requests stay on the expected local fixture", async (t) => {
  const { home, env, run } = await sandbox(t);
  const bun = join(modules, "@oven/bun-windows-x64/bin/bun.exe");
  assert.equal(await run(bun, "--version"), "1.5.0");
  const hits = [];
  async function registry(label) {
    const s = createServer((req, res) => {
      hits.push(label);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          name: "is-number",
          "dist-tags": { latest: "1.0.0" },
          versions: { "1.0.0": { name: "is-number", version: "1.0.0" } },
        }),
      );
    });
    s.listen(0, "127.0.0.1");
    await once(s, "listening");
    t.after(() => s.close());
    return `http://127.0.0.1:${s.address().port}/`;
  }
  const check = async (label) => {
    hits.length = 0;
    await run(bun, "info", "is-number", "version");
    assert.deepEqual(hits, [label]);
  };
  await writeFile(
    join(home, ".npmrc"),
    `registry=${await registry("shared")}\n`,
  );
  await check("shared");
  await writeFile(
    join(env.XDG_CONFIG_HOME, ".npmrc"),
    `registry=${await registry("xdg")}\n`,
  );
  await check("xdg");
  await writeFile(
    join(env.XDG_CONFIG_HOME, ".bunfig.toml"),
    `[install]\nregistry = "${await registry("bunfig")}"\n`,
  );
  await check("bunfig");
});
