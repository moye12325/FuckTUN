import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, mkdtemp, writeFile, rm, realpath } from "node:fs/promises";
import { join, dirname, resolve } from "node:path";

// Isolated npm ping, no Internet. Both endpoints are local fixtures: the
// proxy records a request but never forwards anything to another address.
test("npm honors a merged noproxy in the user rc", async (t) => {
  const parent = resolve("src-tauri/target");
  await mkdir(parent, { recursive: true });
  const dir = await mkdtemp(join(parent, "route-fixture-"));
  t.after(async () => {
    if (dirname(await realpath(dir)) === (await realpath(parent)))
      await rm(dir, { recursive: true });
  });
  const hits = [];
  async function start(label) {
    const server = http.createServer((_req, res) => {
      hits.push(label);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end("{}");
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    return `http://127.0.0.1:${server.address().port}`;
  }
  const registry = await start("direct");
  const proxy = await start("proxy");
  const npm = join(
    dirname(process.execPath),
    "node_modules/npm/bin/npm-cli.js",
  );
  const rc = join(dir, "user.rc");
  await writeFile(
    join(dir, "package.json"),
    '{"name":"route-fixture","private":true}',
  );
  const env = {
    SYSTEMROOT: process.env.SYSTEMROOT,
    PATH: process.env.PATH,
    HOME: dir,
    USERPROFILE: dir,
    APPDATA: dir,
    LOCALAPPDATA: dir,
    TEMP: dir,
    TMP: dir,
    npm_config_userconfig: rc,
    npm_config_globalconfig: join(dir, "global.rc"),
    npm_config_cache: join(dir, "cache"),
    npm_config_prefix: join(dir, "prefix"),
  };
  for (const exclude of ["example.org", "example.org,127.0.0.1"]) {
    await writeFile(
      rc,
      `registry=${registry}/\nproxy=${proxy}\nhttps-proxy=${proxy}\nnoproxy=${exclude}\n`,
    );
    await promisify(execFile)(
      process.execPath,
      [npm, "ping", "--no-update-notifier", "--fetch-retries=0"],
      { cwd: dir, env, timeout: 15000, windowsHide: true },
    );
  }
  assert.deepEqual(hits, ["proxy", "direct"]);
});
