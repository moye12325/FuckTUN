// Manual Windows probe. Never imported by the scanner. No Corepack, PATH or shell.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseRegistryReply } from './pnpm-research/regression.mjs';

const repo = resolve(import.meta.dirname, '..');
const base = join(repo, 'portable', 'm4tmp');
const node = process.execPath;
const npm = join(dirname(node), 'node_modules', 'npm');
const pnpm = process.argv[2]; // explicit trusted package directory, not a shim
const A = 'https://registry.npmjs.org/';
const B = 'https://registry.npmmirror.com/';
let stage = 'preflight';

function local(path) {
  assert.match(path, /^C:\\[^:*?"<>|/]+$/i);
  assert.equal(resolve(path), path);
  let part = path.slice(0, 3);
  for (const name of path.slice(3).split('\\')) {
    part = join(part, name);
    assert(!lstatSync(part).isSymbolicLink());
  }
  assert.equal(realpathSync.native(path).toLowerCase(), path.toLowerCase());
  return path;
}
function pin(path, digest) {
  assert.equal(createHash('sha256').update(readFileSync(local(path))).digest('hex'), digest);
  return path;
}

// Node 22 permissions limit files, subprocesses, addons and workers, NOT networking.
// Fail the query even if the CLI would catch a blocked network operation.
const guard = `
  import net from 'node:net';
  import tls from 'node:tls';
  import dgram from 'node:dgram';
  import dns from 'node:dns';
  import http from 'node:http';
  import https from 'node:https';
  import { syncBuiltinESMExports } from 'node:module';
  const stop = () => process.exit(91);
  net.Socket.prototype.connect = net.connect = net.createConnection = tls.connect = stop;
  dgram.createSocket = globalThis.fetch = http.get = http.request = https.get = https.request = stop;
  for (const api of [dns, dns.promises, dns.Resolver.prototype, dns.promises.Resolver.prototype]) {
    for (const key of Object.keys(api)) if (/^(lookup|resolve|reverse)/.test(key)) api[key] = stop;
  }
  syncBuiltinESMExports();
`;

function probe(root, cli, version, args, env, project, cache) {
  const result = spawnSync(node, [
    '--no-global-search-paths', '--no-addons', '--permission',
    `--allow-fs-read=${dirname(dirname(cli))}`, `--allow-fs-read=${root}`,
    `--allow-fs-write=${cache}`, `--import=data:text/javascript,${encodeURIComponent(guard)}`,
    cli, ...args,
  ], {
    cwd: project, env, windowsHide: true, shell: false, timeout: 10000,
    maxBuffer: 16384, stdio: ['ignore', 'pipe', 'pipe'],
  });
  if (result.error || result.status !== 0 || result.stderr.length) {
    stage += result.status === 91 ? ':network-blocked' : ':cli-error';
    throw new Error();
  }
  if (version) {
    assert.equal(result.stdout.toString().trim(), version);
    return '';
  }
  const answer = parseRegistryReply(result);
  assert(answer);
  return answer;
}

function run(root, p, n) {
  const dir = name => {
    const path = join(root, name);
    mkdirSync(path, { recursive: true });
    return path;
  };
  const home = dir('home');
  const project = dir('project');
  const cache = dir('cache');
  const tmp = dir('cache/tmp');
  const localData = dir('local');
  const env = {
    SystemRoot: 'C:\\Windows', TEMP: tmp, TMP: tmp, TMPDIR: tmp, HOME: home, USERPROFILE: home,
    APPDATA: dir('roaming'), LOCALAPPDATA: localData, PATH: dir('empty-bin'),
    PNPM_HOME: dir('pnpm'), XDG_CACHE_HOME: dir('cache/xdg'), XDG_STATE_HOME: dir('cache/state'),
    XDG_DATA_HOME: dir('data'), COREPACK_HOME: dir('cache/corepack'), COREPACK_ENABLE_NETWORK: '0',
    NODE_DISABLE_COMPILE_CACHE: '1', CI: '1', NO_UPDATE_NOTIFIER: '1',
    NPM_CONFIG_CACHE: dir('cache/npm'), NPM_CONFIG_PREFIX: dir('prefix'),
    NPM_CONFIG_GLOBALCONFIG: join(root, 'empty-global'), NPM_CONFIG_OFFLINE: 'true',
    NPM_CONFIG_IGNORE_SCRIPTS: 'true', NPM_CONFIG_UPDATE_NOTIFIER: 'false',
    NPM_CONFIG_AUDIT: 'false', NPM_CONFIG_FUND: 'false', NPM_CONFIG_FETCH_RETRIES: '0',
    NPM_CONFIG_MANAGE_PACKAGE_MANAGER_VERSIONS: 'false',
  };
  const user = join(home, '.npmrc');
  const projectRc = join(project, '.npmrc');
  const legacy = join(dir('local/pnpm/config'), 'rc');
  const manifest = join(project, 'package.json');
  const fixtures = new Map();
  function put(file, text) {
    if (fixtures.has(file)) assert.equal(readFileSync(file, 'utf8'), fixtures.get(file));
    writeFileSync(file, text, { flag: fixtures.has(file) ? 'w' : 'wx' });
    fixtures.set(file, text);
  }
  put(manifest, '{"name":"offline-fixture","private":true}\n');
  put(env.NPM_CONFIG_GLOBALCONFIG, '');
  const read = (cli, args, version, extra) => probe(root, cli, version, args, { ...env, ...extra }, project, cache);
  stage = 'pnpm-version';
  read(p, ['--version'], '10.30.3');
  stage = 'npm-version';
  read(n, ['--version'], '10.9.8');
  function pair(label, expected, extra = {}) {
    stage = `${label}:pnpm`;
    const first = read(p, ['--ignore-workspace', '--dir', project, 'config', 'get', 'registry', '--location=project'], null, extra);
    stage = `${label}:npm`;
    const second = read(n, [`--prefix=${project}`, '--workspaces=false', 'config', 'get', 'registry'], null, extra);
    for (const [file, text] of fixtures) assert.equal(readFileSync(file, 'utf8'), text);
    stage = `${label}:comparison`;
    assert.equal(first + second, expected);
    console.log(label, expected);
  }
  const rc = url => `registry=${url}\n`;
  pair('absent', 'AA');
  put(user, rc(A));
  pair('user-A', 'AA');
  put(user, rc(B));
  pair('user-B', 'BB');
  pair('npm-env', 'AA', { NPM_CONFIG_REGISTRY: A });
  pair('pnpm-env', 'BB', { PNPM_CONFIG_REGISTRY: A });
  const alternate = join(root, 'alternate');
  put(alternate, rc(A));
  pair('redirect', 'AA', { NPM_CONFIG_USERCONFIG: alternate });
  put(user, rc(A));
  pair('user-restored', 'AA');
  put(user, rc(B));
  put(projectRc, rc(A));
  pair('project-A', 'AA');
  put(projectRc, rc(B));
  pair('project-match', 'BB');
  put(projectRc, '');
  pair('project-cleared', 'BB');
  put(legacy, rc(A));
  pair('legacy-conflict', 'BB');
  put(legacy, rc(B));
  put(user, '');
  pair('legacy-only', 'BA');
}

try {
  assert(process.platform === 'win32' && process.arch === 'x64' && process.version === 'v22.22.3');
  assert.equal(process.cwd(), repo);
  assert.equal(process.argv.length, 3);
  local(base);
  assert.match(pnpm, /\\node_modules\\pnpm$/i);
  pin(node, '780f44f2c53c108bae261ada21a525b4bfe733c020ac85e41bfe94479090ac9b');
  const p = pin(join(local(pnpm), 'bin/pnpm.cjs'), 'b276da51dc8ca5b0d3ee3371695b50fc8b3244b281b091c63a3f082a88dadeb9');
  pin(join(pnpm, 'dist/pnpm.cjs'), 'e7499b13968f344210a03c50efa23139eba1207ee8a3ec0e3e44e0d35a4fb2ea');
  const n = pin(join(npm, 'bin/npm-cli.js'), '3ce7cba6f5128dd5f54c98b6a5036b0f850496878cc2e21044b675fe3c594e3e');
  const root = mkdtempSync(join(base, 'pnpm-cli-'));
  try {
    run(root, p, n);
  } finally {
    assert.equal(dirname(local(root)), base);
    rmSync(root, { recursive: true });
  }
  console.log('PASS pnpm=10.30.3 npm=10.9.8 queries=24');
} catch {
  console.error('STOP', stage);
  process.exitCode = 1;
}
