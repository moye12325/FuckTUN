import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSharedRegistry, parseRegistryReply, qualifySharedRead, planBytes, decodeCapture, modelPair } from './regression.mjs';
import { readFileSync } from 'node:fs';

// Fail closed when the clean launcher or the restricted runtime is missing.
const flags = ['--no-global-search-paths', '--no-addons', '--permission',
  '--allow-fs-read=replay.mjs', '--allow-fs-read=regression.mjs', '--allow-fs-read=observations.txt'];
if (process.platform !== 'win32' || process.arch !== 'x64' || process.version !== 'v22.22.3' ||
    process.argv.length !== 2 || process.execArgv.length !== flags.length ||
    flags.some((flag, i) => process.execArgv[i] !== flag) || !process.permission ||
    ['child', 'worker', 'addons', 'fs.write', 'fs.read'].some(key => process.permission.has(key)) ||
    process.env.NODE_DISABLE_COMPILE_CACHE !== '1' || process.env.HOME !== process.cwd() ||
    Object.keys(process.env).some(key => /^(npm_|pnpm_|corepack_|node_options$|node_path$)/i.test(key))) {
  process.exit(2);
}

const capture = readFileSync(new URL('./observations.txt', import.meta.url), 'latin1').replaceAll('\r\n', '\n');
const A = 'https://registry.npmjs.org/';
const B = 'https://registry.npmmirror.com/';
const rc = url => Buffer.from(`registry=${url}\n`);
const clean = { project: null, npmEnv: null, redirect: null, pnpmEnv: null, legacy: null, auth: null, yaml: null };
const good = (url, eol = '\n') => ({ status: 0, signal: null, stdout: Buffer.from(url + eol), stderr: Buffer.alloc(0) });

test('reads only a single explicit canonical public registry', () => {
  assert.equal(parseSharedRegistry(rc(A)), 'A');
  assert.equal(parseSharedRegistry(Buffer.from(`; note\r\n registry\t= ${B}  `)), 'B');
});

test('complex, protected, and missing declarations fail closed', () => {
  const invalid = ['', '# no declaration\n', 'registry=', `registry=${A}\nregistry=${A}`, `registry=${A}\nregistry=${B}`,
    `@scope:registry=${A}`, `registry=${A}\n_authToken=synthetic`, `registry=${A}\nproxy=http://127.0.0.1:1`,
    `registry=${A}\nnoproxy=synthetic.invalid`, `registry=${A}\nother=true`, 'registry=${REGISTRY}',
    'registry=https://private.invalid/', `registry=${A.slice(0,-1)}`, `registry=${A}#tail`, `registry="${A}"`,
    `registry=${A}\0`, `registry=${A}\\`, `registry=${A}\r`, 'registry=' + A + '\n' + '#'.repeat(9000), `registry[]=${A}`];
  for (const text of invalid) assert.equal(parseSharedRegistry(Buffer.from(text)), null);
  assert.equal(parseSharedRegistry(Buffer.from([0xef, 0xbb, 0xbf, ...rc(A)])), null);
  assert.equal(parseSharedRegistry(A), null);
});

test('only successful, silent, exact single-line responses count', () => {
  assert.equal(parseRegistryReply(good(A)), 'A');
  assert.equal(parseRegistryReply(good(B, '\r\n')), 'B');
  for (const bad of [good(A, ''), good(A, '\n\n'), good(A, `\n${B}\n`), good('undefined'), good('https://private.invalid/'), good('x'.repeat(9000)),
    { ...good(A), status: 1 }, { ...good(A), signal: 'SIGTERM' }, { ...good(A), stderr: Buffer.from('warning') },
    { ...good(A), error: new Error() }, { ...good(A), stdout: A + '\n' }, null, {}]) {
    assert.equal(parseRegistryReply(bad), null);
  }
});

test('agreement is corroboration only with explicit bytes and completely isolated layers', () => {
  const both = { layers: clean, shared: rc(A), pnpm: 'A', npm: 'A' };
  assert.equal(qualifySharedRead(both), 'shared-declaration-corroborated');
  assert.equal(qualifySharedRead(null), 'unconfirmed');
  for (const changes of [{ shared: null }, { shared: Buffer.from(` registry = ${A}\n`) }, { shared: rc(B) }, { shared: rc('https://private.invalid/') },
    { pnpm: 'B' }, { npm: null }, { layers: {} }, { layers: { ...clean, unknown: null } },
    { layers: { ...clean, project: undefined } }, { layers: undefined }]) {
    assert.equal(qualifySharedRead({ ...both, ...changes }), 'unconfirmed');
  }
});

test('simulated swaps preserve all other bytes; stale apply or undo is refused', () => {
  for (const [from, to, target] of [[A, B, 'B'], [B, A, 'A']]) {
    for (const eol of ['\r\n', '']) {
      const before = Buffer.from(`# keep ${from}\r\n registry = ${from}  ${eol}`);
      const next = Buffer.from(`# keep ${from}\r\n registry = ${to}  ${eol}`);
      const plan = planBytes(before, target);
      assert.deepEqual(plan.apply(before), next);
      assert.deepEqual(plan.undo(next), before);
      assert.equal(plan.apply(next), null);
      assert.equal(plan.undo(before), null);
      for (const [operation, snapshot] of [[plan.apply, before], [plan.undo, next]]) {
        assert.equal(operation(Buffer.concat([snapshot, Buffer.from('# external\n')])), null);
      }
      const returned = plan.apply(before);
      returned.fill(0);
      assert.deepEqual(plan.apply(before), next);
    }
  }
  const limit = Buffer.concat([rc(A), Buffer.alloc(8192 - rc(A).length, 35)]);
  assert.equal(parseSharedRegistry(limit), 'A');
  assert.equal(planBytes(limit, 'B'), null);
  assert.equal(planBytes(null, 'B'), null);
  assert.equal(planBytes(rc(A), 'A'), null);
  assert.equal(planBytes(rc(A), B), null);
  assert.equal(planBytes(Buffer.concat([rc(A), rc(A)]), 'B'), null);
});

const scenarios = [ // id, shared bytes, additional synthetic inputs, pnpm/npm
  ['absent', null, {}, 'AA'], ['explicit-A', rc(A), {}, 'AA'], ['explicit-B', rc(B), {}, 'BB'],
  ['project-match', rc(A), { project: rc(A) }, 'AA'], ['project', rc(B), { project: rc(A) }, 'AA'],
  ['env-npm', rc(B), { npmEnv: A }, 'AA'], ['redirect', rc(B), { redirect: rc(A) }, 'AA'],
  ['env-pnpm', rc(B), { pnpmEnv: A }, 'BB'], ['legacy-only', null, { legacy: rc(B) }, 'BA'],
  ['legacy-both', rc(B), { legacy: rc(A) }, 'BB'], ['modern-auth', rc(B), { auth: rc(A) }, 'BB'],
  ['modern-yaml', rc(B), { yaml: Buffer.from(`registry: ${A}\n`) }, 'BB'],
];

test('rejects unknown or unstudied combinations instead of guessing precedence', () => {
  for (const [shared, layers] of [[rc(A), null], [undefined, clean], [Buffer.alloc(0), clean],
    [rc(B), {}], [rc(B), { ...clean, workspace: false }], [rc(A), { ...clean, project: rc(B) }],
    [Buffer.from(` registry = ${A}\n`), clean], [Buffer.from(`; unknown\nregistry=${B}\n`), { ...clean, npmEnv: A }],
    [rc(A), { ...clean, npmEnv: A }], [rc(B), { ...clean, npmEnv: A, redirect: rc(A) }],
    [rc(B), { ...clean, auth: undefined }], [rc(B), { ...clean, yaml: rc(A) }]]) {
    assert.equal(modelPair(shared, layers), null);
  }
});

test('replays 12 fixed observations and both round trips without tool invocation', () => {
  const observations = decodeCapture(capture);
  assert.ok(observations);
  assert.equal(observations.reads.size, scenarios.length);
  const confirmed = [];
  for (const [id, shared, extras, expected] of scenarios) {
    const layers = { ...clean, ...extras };
    const pair = observations.reads.get(id);
    assert.equal(pair, expected, id);
    assert.equal(modelPair(shared, layers), pair, id);
    const [pnpm, npm] = [...pair].map(code => parseRegistryReply(good(code === 'A' ? A : B)));
    const proof = qualifySharedRead({ layers, shared, pnpm, npm });
    if (proof === 'shared-declaration-corroborated') confirmed.push(id);
    else assert.equal(proof, 'unconfirmed');
  }
  assert.deepEqual(confirmed, ['explicit-A', 'explicit-B']);
  const trips = [[A, 'B'], [B, 'A']].map(([from, target]) => {
    const before = Buffer.from(`# keep ${from}\r\n registry = ${from}  \r\n; keep tail\r\n`);
    const plan = planBytes(before, target);
    const after = plan.apply(before);
    const restored = plan.undo(after);
    assert.deepEqual(restored, before);
    return [before, after, restored].map(bytes => modelPair(bytes, clean)).join('>');
  });
  assert.deepEqual(observations.roundTrips, ['AA>BB>AA', 'BB>AA>BB']);
  assert.deepEqual(trips, observations.roundTrips);
});

test('wrong versions, truncation, duplicate rows and unexpected captures fail closed', () => {
  for (const text of [null, '', capture.replace('22.22.3', '22.22.4'), capture.replace('10.30.3', '11.0.0'),
    capture.replace('10.9.8', '11.0.0'), capture.replace('default-delegation-blocked', 'default-success'),
    capture.replace('legacy-only BA\n', ''), capture.replace('legacy-only BA', 'unknown BA'),
    capture.slice(0, -1), capture.replace('forward AA>BB>AA', 'forward AA>BB'),
    capture.replace('legacy-only BA', 'legacy-only ZB'), capture.replace('queries=36', 'queries=34'), `${capture}extra`,
    capture.replace('legacy-only BA\n', 'legacy-only BA\nlegacy-only BA\n')]) {
    assert.equal(decodeCapture(text), null);
  }
});
