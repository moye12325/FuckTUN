'use strict';
// Windows probe. Run from upgrade-research with a clean environment (see DESIGN.md).
// C/P/S = CLI / platform / shared; a version suffix means a tarball, not metadata.
const assert = require('node:assert/strict');
const OLD = '1.0.0', NEW = '1.1.0';

function checkRules() {
  const good = { code: 0, before: OLD, after: NEW, oldTree: true, newTree: true,
    native: true, cold: true, foreign: false, fetched: true };
  assert.equal(verdict(good), 'ok');
  for (const [change, reason] of [
    [{code: 1}, 'exit'], [{before: NEW}, 'baseline'], [{oldTree: false}, 'baseline'],
    [{after: OLD}, 'no-upgrade'], [{after: '2.0.0'}, 'wrong-target'],
    [{native: false}, 'platform'], [{newTree: false}, 'artifact'],
    [{cold: false}, 'warm'], [{foreign: true}, 'mixed'], [{fetched: false}, 'no-body'],
  ]) assert.equal(verdict({...good, ...change}), reason);
}

function verdict(s) {
  if (s.code !== 0) return 'exit';
  if (s.before !== OLD || !s.oldTree) return 'baseline';
  if (s.after === s.before) return 'no-upgrade';
  if (s.after !== NEW) return 'wrong-target';
  if (!s.native) return 'platform';
  if (!s.newTree) return 'artifact';
  if (!s.cold) return 'warm';
  if (s.foreign) return 'mixed';
  return s.fetched ? 'ok' : 'no-body';
}

const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');
const cp = require('node:child_process');
const { gzipSync } = require('node:zlib');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const { join } = path;
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const hash = (data, alg='sha256', fmt='hex') => createHash(alg).update(data).digest(fmt);
const host = '127.0.0.1';
const cli = join(path.dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
const app = '@ft-probe/cli', native = `${app}-${process.platform}-${process.arch}`;
const common = '@ft-probe/shared', latest = '2.0.0';
const key = name => `node_modules/${name}`;
const short = name => ({[app]:'C', [native]:'P', [common]:'S'})[name];

// Preloaded only into the bundled npm. Deny other TCP destinations before lookup,
// and subprocesses including shells. A violation must not become an optional miss.
function guard() {
  const ports = process.env.FT_PORTS.split(',');
  const connect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (...args) {
    const opts = Array.isArray(args[0]) ? args[0][0] : args[0];
    if (opts?.host !== host || opts.path || !ports.includes(String(opts.port))) process.exit(86);
    return connect.apply(this, args);
  };
  cp.ChildProcess.prototype.spawn = () => process.exit(87);
}

// Two regular files only. Fixed metadata makes the tgz bytes independent of origin.
function tarFile(name, data) {
  const header = Buffer.alloc(512), bytes = Buffer.from(data);
  const oct = (off, n, width) => header.write(n.toString(8).padStart(width-1, '0')+'\0', off);
  header.write(`package/${name}`);
  oct(100, 0o644, 8); oct(108, 0, 8); oct(116, 0, 8);
  oct(124, bytes.length, 12); oct(136, 1, 12);
  header.fill(32, 148, 156); header.write('0', 156); header.write('ustar\x0000', 257);
  oct(148, header.reduce((s,b) => s+b, 0), 7);
  return Buffer.concat([header, bytes, Buffer.alloc((512-bytes.length%512)%512)]);
}
function fixture(name, version, variant='') {
  const manifest = {name, version};
  if (name === app) {
    manifest.dependencies = {[common]: OLD};
    manifest.optionalDependencies = {[native]: version};
  }
  if (name === native) Object.assign(manifest, {os:[process.platform], cpu:[process.arch]});
  const marker = `${name}@${version}${variant}\n`;
  const data = gzipSync(Buffer.concat([tarFile('package.json', JSON.stringify(manifest)),
    tarFile('marker.txt', marker), Buffer.alloc(1024)]));
  return {manifest, marker, data, integrity: 'sha512-'+hash(data, 'sha512', 'base64')};
}

// The two isolated listeners never forward requests. Each phase has its own log.
async function registry(id, state) {
  const server = http.createServer((req, res) => {
    const reply = (label, data, type, status=200) => {
      state.log.push(`${id}:${label}${status === 200 ? '' : '!'+status}`);
      res.writeHead(status, {'content-type':type, 'cache-control':'public, max-age=3600',
        'content-length':data.length});
      res.end(data);
    };
    const miss = label => reply(label, Buffer.from('{}'), 'application/json', 404);
    if (req.method !== 'GET' || req.headers.host !== `${host}:${server.address().port}`) return miss('?');
    const url = req.url.replace(/%2f/ig,'/');
    for (const name of [app, native, common]) {
      const versions = {};
      const tag = short(name);
      for (const v of name === common ? [OLD] : [OLD, NEW, latest]) {
        const target = name === native && v === NEW;
        const file = `/${tag}-${v}.tgz`;
        if (url !== file && url !== `/${name}`) continue;
        if (url === file && target && state.fault === '404') return miss(tag+v);
        const pkg = fixture(name, v, target && state.fault === 'drift' ? '-changed' : '');
        if (url === file) return reply(tag+v, pkg.data, 'application/octet-stream');
        const source = target && state.fault === 'cross' ? state.A.origin : origin;
        versions[v] = {...pkg.manifest, dist:{integrity:pkg.integrity, tarball:source+file}};
      }
      if (url === `/${name}`) {
        const doc = {name, versions, 'dist-tags':{latest: name === common ? OLD : latest}};
        return reply(tag, Buffer.from(JSON.stringify(doc)), 'application/json');
      }
    }
    miss('?');
  });
  server.listen(0, host);
  await once(server, 'listening');
  const port = server.address().port, origin = `http://${host}:${port}`;
  return {server, port, origin};
}

function mkdir(dir) { fs.mkdirSync(dir); return dir; }
function environment(base, cache, ports, origin) {
  const home = mkdir(join(base, 'home')), temp = mkdir(join(base, 'tmp'));
  const user = join(home, '.npmrc'), global = join(base, 'global.rc');
  fs.writeFileSync(user, ''); fs.writeFileSync(global, '');
  return {SystemRoot:process.env.SystemRoot, WINDIR:process.env.SystemRoot,
    PATH:path.dirname(process.execPath), HOME:home, USERPROFILE:home, TEMP:temp, TMP:temp, TMPDIR:temp,
    APPDATA:mkdir(join(base,'roam')), LOCALAPPDATA:mkdir(join(base,'local')),
    XDG_CONFIG_HOME:home, XDG_CACHE_HOME:cache, NO_PROXY:'*', FT_PORTS:ports,
    npm_config_userconfig:user, npm_config_globalconfig:global, npm_config_cache:cache,
    npm_config_prefix:mkdir(join(base,'prefix')), npm_config_registry:origin+'/',
    npm_config_update_notifier:'false', npm_config_ignore_scripts:'true'};
}
async function install(lab, dir, base, src, version, cache, {offline=false,allowMiss=false}={}) {
  const origin = lab[src].origin;
  const env = environment(base, cache, `${lab.A.port},${lab.B.port}`, origin);
  const args = ['--no-global-search-paths', '--require', __filename, cli, 'install',
    `--prefix=${dir}`, '--workspaces=false', '--global=false', `--registry=${origin}/`,
    '--save-exact', '--ignore-scripts', '--include=optional', '--no-fund', '--no-audit',
    '--fetch-retries=0', '--fetch-timeout=5000', '--package-lock=true', '--bin-links=false',
    '--no-update-notifier', ...(offline ? ['--offline'] : []), `${app}@${version}`];
  lab.log = [];
  const options = {cwd:dir, env, windowsHide:true, shell:false, timeout:20000, stdio:['ignore','ignore','pipe']};
  const t = performance.now();
  const child = cp.spawn(process.execPath, args, options);
  let stderr = '';
  child.stderr.on('data', data => { stderr += data; });
  const closed = once(child, 'close');
  const [code, signal] = await once(child, 'exit');
  const ms = Math.round(performance.now()-t);
  await closed;
  assert.equal(signal, null);
  const error = stderr.match(/code ([A-Z0-9_]+)/)?.[1];
  assert.equal(code, allowMiss ? 1 : 0, `npm exit=${code} ${error ?? ''} ${lab.log}`);
  assert(!lab.log.some(e => e.includes('?')), 'unexpected request');
  return {code, ms, log:lab.log, error};
}

const lock = dir => join(dir,'package-lock.json');
const hidden = dir => join(dir,'node_modules/.package-lock.json');
const file = (dir,name,f='package.json') => join(dir,key(name),f);
function identity(packages) {
  const entries = Object.keys(packages).filter(Boolean).sort().map(k => {
    const {version,integrity} = packages[k];
    assert(version && integrity?.trim(), 'missing version or integrity');
    return [k,[version,integrity]];
  });
  return hash(JSON.stringify(Object.fromEntries(entries)));
}
function inspect(dir, expected, lab) {
  const installed = read(hidden(dir)).packages;
  const main = read(file(dir,app));
  const wanted = {};
  let bytesOK = true, platformOK = false;
  for (const name of [app,native,common]) {
    const v = name === common ? OLD : expected;
    const ref = fixture(name,v);
    wanted[key(name)] = {version:v,integrity:ref.integrity};
    const manifest = fs.existsSync(file(dir,name)) && read(file(dir,name));
    const marker = file(dir,name,'marker.txt');
    const present = manifest.name === name && manifest.version === v &&
      installed[key(name)]?.version === v && fs.existsSync(marker);
    if (name === native) platformOK = present && main.optionalDependencies?.[name] === v &&
      manifest.os?.includes(process.platform) && manifest.cpu?.includes(process.arch);
    bytesOK &&= present && fs.readFileSync(marker,'utf8') === ref.marker;
  }
  const digest = identity(installed);
  const tree = bytesOK && platformOK && digest === identity(wanted) &&
    read(join(dir,'package.json')).dependencies[app] === expected;
  const origin = meta => ['A','B'].find(id => meta?.resolved?.startsWith(lab[id].origin+'/')) ?? '-';
  const sources = [app,native,common].map(n => origin(installed[key(n)])).join('');
  return {version:main.version, tree, platformOK, digest, sources};
}
function extraChecks(dir, lab) {
  const entries = read(hidden(dir)).packages;
  const digest = identity(entries);
  entries[key(native)].resolved = lab.A.origin+'/different';
  assert.equal(identity(entries), digest);
  entries[key(native)].integrity = '';
  assert.throws(() => identity(entries), /missing/);
  const p = file(dir,native);
  const saved = fs.readFileSync(p);
  fs.writeFileSync(p, JSON.stringify({...read(p), version:OLD}));
  assert(!inspect(dir, NEW, lab).platformOK, 'stale platform manifest');
  fs.writeFileSync(p, saved);
  fs.unlinkSync(file(dir,native,'marker.txt'));
  assert(!inspect(dir, NEW, lab).platformOK, 'missing payload despite intact locks');
}

// [label, seed, timed, expected decision, controls]. Repair controls are
// deliberately invalid starts: observe npm anyway, never admit the sample.
const cases = [
  ['same-A','A','A','ok'], ['same-B','B','B','ok'], ['switch','A','B','ok'],
  ['foreign-dist','B','B','mixed',{fault:'cross'}],
  ['gap-both','A','B','baseline',{gap:true}],
  ['gap-root','A','B','baseline',{gap:true, dropHidden:true}],
  ['gap-hidden','A','B','baseline',{gap:true, dropRoot:true}],
  ['gap-none','A','B','baseline',{gap:true, dropRoot:true, dropHidden:true}],
  ['cold-offline','B','B','exit',{offline:true}],
  ['warm-offline','B','B','warm',{warm:true, offline:true}],
  ['warm-default','B','B','warm',{warm:true}],
  ['moving-tag','B','B','wrong-target',{tag:true}],
  ['unchanged','B','B','no-upgrade',{noop:true}],
  ['platform404','B','B','platform',{fault:'404'}],
  ['repacked','B','B','artifact',{fault:'drift'}],
];

async function runCase(lab, root, [label, from, to, expected, opt={}]) {
  const base = mkdir(join(root,label)), dir = mkdir(join(base,'p'));
  fs.writeFileSync(join(dir,'package.json'), JSON.stringify({name:'ft-lab',private:true}));
  fs.writeFileSync(join(dir,'.npmrc'), '');
  const prep = await install(lab, dir, mkdir(join(base,'prep')), from, OLD, mkdir(join(base,'c0')));
  const start = inspect(dir,OLD,lab);
  assert(start.tree && start.sources === from.repeat(3));
  assert(prep.log.every(e => e.startsWith(from+':')));
  const saved = read(lock(dir)).packages;
  assert.equal(identity(saved),start.digest);
  assert.equal(saved[key(common)].resolved, `${lab[from].origin}/S-${OLD}.tgz`);
  for (const tag of ['C','P','S']) assert(prep.log.includes(`${from}:${tag}${OLD}`));
  lab.old ??= start.digest;
  assert.equal(start.digest, lab.old);
  if (opt.gap) {
    fs.unlinkSync(file(dir,common)); fs.unlinkSync(file(dir,common,'marker.txt'));
    fs.rmdirSync(join(dir,key(common)));
  }
  const before = inspect(dir,OLD,lab);
  assert.equal(before.tree, !opt.gap);
  if (opt.dropRoot) fs.unlinkSync(lock(dir));
  if (opt.dropHidden) fs.unlinkSync(hidden(dir));
  const cache = opt.warm ? lab.primed : mkdir(join(base,'c1'));
  const cold = fs.readdirSync(cache).length === 0;
  assert.equal(cold, !opt.warm);
  lab.fault = opt.fault;
  const version = opt.noop ? OLD : opt.tag ? 'latest' : NEW;
  const timed = await install(lab, dir, mkdir(join(base,'test')), to, version, cache,
    {offline:opt.offline, allowMiss:opt.offline && cold});
  lab.fault = null;
  const after = inspect(dir,NEW,lab);
  const foreign = timed.log.some(e => !e.startsWith(to+':'));
  const fetched = ['C','P'].every(tag => timed.log.includes(`${to}:${tag}${NEW}`));
  const result = verdict({code:timed.code, before:before.version, after:after.version,
    oldTree:before.tree, newTree:after.tree, native:after.platformOK, cold, foreign, fetched});
  const rootP = !!read(lock(dir)).packages[key(native)];
  console.log(`${label} ${from}>${to} prep=${prep.ms}ms/${prep.log.length} timed=${timed.ms}ms exit=${timed.code}${timed.error ? ':'+timed.error : ''} `+
    `${before.version}>${after.version} ${after.sources} ${after.digest.slice(0,12)} rootP=${+rootP} `+
    `[${timed.log.join(' ')}] ${result}`);
  assert.equal(result,expected,label);
  if (result === 'ok') {
    assert.deepEqual([...timed.log].sort(),['C','P',`C${NEW}`,`P${NEW}`].map(x => `${to}:${x}`).sort());
    lab.new ??= after.digest;
    assert.equal(after.digest, lab.new);
  }
  if (label === 'same-B') lab.primed = cache;
  if (label === 'same-A') extraChecks(dir,lab);
  if (opt.gap) {
    const sharedSource = opt.dropRoot ? to : from;
    assert(timed.log.includes(`${sharedSource}:S${OLD}`));
    assert.equal(foreign,!opt.dropRoot);
    assert(fetched);
    assert.equal(after.digest,lab.new);
  }
  if (label === 'switch') {
    assert.equal(after.sources,'BBA');
    assert(!timed.log.some(e => e.startsWith('A:') || e.startsWith('B:S')));
  }
  if (opt.fault === 'cross') {
    assert(timed.log.includes(`A:P${NEW}`));
    assert.equal(after.digest,lab.new);
  }
  if (opt.warm) {
    assert.equal(timed.log.length,0);
    assert(!fetched && after.digest === lab.new);
  }
  if (opt.offline && cold) {
    assert.equal(timed.error,'ENOTCACHED');
    assert.equal(timed.log.length,0);
    assert.equal(after.digest,lab.old);
  }
  if (opt.tag) assert.equal(after.version,latest);
  if (opt.noop) {
    assert.equal(after.digest,lab.old);
    assert.deepEqual(timed.log,[`${to}:C`]);
  }
  if (opt.fault === '404') assert(rootP && !fs.existsSync(file(dir,native)) && timed.log.includes(`${to}:P${NEW}!404`));
  if (opt.fault === 'drift') { assert(fetched); assert.notEqual(after.digest,lab.new); }
}

async function main() {
  checkRules();
  assert.equal(process.platform,'win32');
  assert.equal(path.basename(__dirname),'upgrade-research');
  const parent = fs.realpathSync(__dirname);
  assert.equal(path.basename(path.dirname(parent)), 'scripts');
  assert.equal(fs.realpathSync(process.cwd()),parent);
  const npm = read(join(path.dirname(cli),'../package.json')).version;
  console.log(`Node ${process.version} npm ${npm} ${process.platform}-${process.arch} rules OK`);
  const root = fs.mkdtempSync(join(parent,'run-')), lab = {};
  try {
    lab.A = await registry('A',lab); lab.B = await registry('B',lab);
    for (const row of cases) await runCase(lab,root,row);
    console.log(`PASS ${cases.length} cases old=${lab.old} new=${lab.new}`);
  } finally {
    for (const id of ['A','B']) lab[id]?.server.close();
    // Only this invocation's unique, direct child; never clean a shared target.
    const resolved = fs.realpathSync(root);
    assert.equal(resolved,root);
    assert.equal(path.dirname(resolved),parent);
    assert.match(path.basename(resolved),/^run-[a-zA-Z0-9]{6}$/);
    fs.rmSync(resolved,{recursive:true,maxRetries:3});
  }
}
if (require.main === module) main().catch(err => { console.error(err); process.exitCode=1; });
else guard();
