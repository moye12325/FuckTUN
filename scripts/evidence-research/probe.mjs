// Offline only. Launch via run.ps1, never through npm. No inputs or project imports.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = dirname(fileURLToPath(import.meta.url));
const gitExe = String.raw`C:\Program Files\Git\mingw64\bin\git.exe`;
const npmRoot = join(dirname(process.execPath), 'node_modules', 'npm');
const proxies = Object.fromEntries(['A','B','C','D'].map(x => [x, `http://${x.toLowerCase()}.invalid:8080`]));
const { A, B, C, D } = proxies;
const hosts = ['github', 'gitlab'].map(name => `https://${name}.com`);
const repo = '/evidence-fixture-only/sample.git';
const http = v => `[http]\nproxy = ${v}\n`;
const rule = (u, v) => `[http "${u}"]\nproxy = ${v}\n`;
const include = '[include]\npath = fragment.cfg\n';
const ordinary = { HTTP_PROXY: B, HTTPS_PROXY: C, ALL_PROXY: D, NO_PROXY: 'skip.invalid' };
function injected(key, v) {
  return { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: key, GIT_CONFIG_VALUE_0: v };
}

// Expected Git vectors are always [Hub, Lab]. Real hostnames only in memory/argv.
function gitCases(g) {
  g('G01 absent', ['miss','miss']);
  g('G02 global', ['A','A'], { file: http(A) });
  g('G03 explicit empty', ['empty','empty'], { file: http('') });
  g('G04 bare', ['empty','empty'], { file: '[http]\nproxy\n' });
  g('G05 broken', ['error:128','error:128'], { file: '[http\n' });
  const hub = rule(hosts[0], B);
  g('G06 host vs later generic', ['B','A'], { stdin: hub + http(A) });
  g('G07 path vs host', ['C','D'], { stdin: rule(hosts[0] + '/evidence-fixture-only', C) + hub + rule(hosts[1], D) });
  g('G08 empty override', ['A','empty'], { stdin: http(A) + rule(hosts[1], '') });
  g('G09 duplicate', ['C','A'], { stdin: http(A) + hub + rule(hosts[0], C) });
  g('G10 other path/scheme', ['A','A'], { stdin: http(A) + rule(hosts[0] + '/other', B) + rule(hosts[1].replace('https:', 'http:'), C) });
  const inc = { file: http(A) + include, fragment: http(B) };
  g('G11 include auto', ['B','B'], inc);
  g('G12 include off', ['A','A'], { ...inc, flags: ['--no-includes'] });
  g('G13 global auto', ['A','A'], { ...inc, flags: ['--global'] });
  g('G14 global include on', ['B','B'], { ...inc, flags: ['--global','--includes'] });
  g('G15 missing include', ['miss','miss'], { file: include });
  g('G16 transport env only', ['miss','miss'], { env: ordinary });
  g('G17 transport env + file', ['A','A'], { file: http(A), env: ordinary });
  const env = injected('http.proxy', C);
  g('G18 config env', ['C','C'], { file: http(A), env });
  g('G19 global only', ['A','A'], { file: http(A), env, flags: ['--global'] });
  g('G20 command override', ['D','D'], { file: http(A), env, cli: ['-c', `http.proxy=${D}`] });
  g('G21 env per host', ['B','A'], { file: http(A), env: injected(`http.${hosts[0]}.proxy`, B) });
  g('G22 stdin file only', ['A','A'], { stdin: http(A), env });
  g('G23 unrelated', ['miss','miss'], { file: '[http]\nextraHeader = sentinel\n[remote "origin"]\nproxy = ' + B + '\n' });
  g('G24 file auto', ['A','A'], { ...inc, flags: ['--file','global.cfg'] });
  g('G25 file include on', ['B','B'], { ...inc, flags: ['--file','global.cfg','--includes'] });
  g('G26 missing but masked', ['A','A'], { file: http(A) + include });
  const conditional = name => ({ file: http(A) + `[includeIf "gitdir:**/${name}.git"]\npath = fragment.cfg\n`, fragment: http(B) });
  g('G27 condition yes', ['B','B'], conditional('fixture'));
  g('G28 condition no', ['A','A'], conditional('other'));
  g('G29 specific vs generic CLI', ['B','D'], { file: http(A), env: injected(`http.${hosts[0]}.proxy`, B), cli: ['-c', `http.proxy=${D}`] });
  g('G30 empty env', ['empty','empty'], { file: http(A), env: injected('http.proxy', '') });
  g('G31 stdin no include', ['A','A'], { stdin: http(A) + include, fragment: http(B) });
  g('G32 empty under transport env', ['empty','empty'], { file: http(''), env: ordinary });
  g('G33 unrelated subpath', ['A','A'], { stdin: http(A) + rule(hosts[0] + '/evidence-fixture', B) });
  g('G34 pinned stdin', ['B','A'], { stdin: http(A) + hub + include, fragment: http(D), env });
}

const reg = x => `https://${x}.invalid/`;
const keys = ['registry','proxy','https-proxy','noproxy','@probe:registry'];
const globalRc = `registry=${reg('g')}\n`;
const userRc = `registry=${reg('u')}\nproxy=${A}\nhttps-proxy=${B}\nnoproxy=old.invalid\n@probe:registry=${reg('s')}\ntag=sentinel\n`;
const project = `registry=${reg('p')}\nhttps-proxy=${C}\n@probe:registry=${reg('t')}\n`;
const none = [reg('g'),'null','null','','undefined'];
const userValues = [reg('u'), A, B, 'old.invalid', reg('s')];
const override = {
  NPM_CONFIG_REGISTRY: reg('e'), NPM_CONFIG_PROXY: C, NPM_CONFIG_HTTPS_PROXY: D,
  NPM_CONFIG_NOPROXY: 'env.invalid', 'NPM_CONFIG_@PROBE:REGISTRY': reg('z'),
};
function npmCases(n) {
  n('N01 global file', none);
  n('N02 user', userValues, { user: userRc });
  n('N03 project', [reg('p'), A, C, 'old.invalid', reg('t')], { user: userRc, project });
  n('N04 global mode', userValues, { user: userRc, project, cli: ['--global'] });
  n('N05 config env', [reg('e'), C, D, 'env.invalid', reg('z')], { user: userRc, project, env: override });
  n('N06 CLI', [reg('c'), C, D, 'env.invalid', reg('z')], { user: userRc, env: override, cli: [`--registry=${reg('c')}`] });
  n('N07 transport env only', none, { env: ordinary });
  n('N08 transport env + file', userValues, { user: userRc, env: ordinary });
  n('N09 proxy only', [reg('g'),A,'null','','undefined'], { user: `proxy=${A}\n` });
  n('N10 noproxy array', ['one.invalid,two.invalid'], { user: 'noproxy[]=one.invalid\nnoproxy[]=two.invalid\n', only: 'noproxy' });
  n('N11 noproxy scalar', ['one.invalid,two.invalid'], { user: 'noproxy=one.invalid,two.invalid\n', only: 'noproxy' });
  n('N12 noproxy empty', [''], { user: 'noproxy=\n', only: 'noproxy' });
  n('N13 scope only', [reg('s')], { user: userRc, only: '@probe:registry' });
  n('N14 registry only', [reg('u')], { user: userRc, only: 'registry' });
  n('N15 env empty', [reg('u')], { user: userRc, env: { NPM_CONFIG_REGISTRY: '' }, only: 'registry' });
  n('N16 proxy empty', [''], { user: 'proxy=\n', only: 'proxy' });
  n('N17 no scope', ['undefined'], { only: '@probe:registry' });
  n('N18 noproxy absent', [''], { only: 'noproxy' });
  n('N19 NO_PROXY', [''], { env: { NO_PROXY: 'skip.invalid' }, only: 'noproxy' });
  n('N20 no_proxy', [''], { env: { no_proxy: 'skip.invalid' }, only: 'noproxy' });
  n('N21 config no_proxy', ['old.invalid'], { env: { NPM_CONFIG_NO_PROXY: 'env.invalid' }, user: userRc, only: 'noproxy' });
  n('N22 location user', [reg('p')], { user: userRc, project, cli: ['--location=user'], only: 'registry' });
  const after = userRc.replace('old.invalid','old.invalid,u.invalid');
  n('N23 append exclusion', [reg('u'),A,B,'old.invalid,u.invalid',reg('s')], { user: after });
  n('N24 masked append', ['env.invalid'], { user: after, env: { NPM_CONFIG_NOPROXY: 'env.invalid' }, only: 'noproxy' });
  n('N25 redirected rc', [reg('r')], { user: userRc, redirect: true, only: 'registry' });
  n('N26 pinned rc', [reg('u')], { user: userRc, redirect: true, pin: true, only: 'registry' });
  n('N27 config env vs scope', [reg('s')], { user: userRc, env: { NPM_CONFIG_REGISTRY: reg('e') }, only: '@probe:registry' });
  n('N28 https only', [reg('g'),'null',B,'','undefined'], { user: `https-proxy=${B}\n` });
  n('N29 pinned before', userValues.slice(0,4), { user: userRc, project, pinnedGlobal: true });
  n('N30 pinned after', [reg('u'),A,B,'old.invalid,u.invalid'], { user: after, project, pinnedGlobal: true });
}


const clean = { SystemRoot: 'C:\\Windows', WINDIR: 'C:\\Windows', PATH: 'C:\\Windows\\System32' };
function invoke(exe, args, cwd, env, input = '') {
  const r = spawnSync(exe, args, { cwd, env, input, shell: false, windowsHide: true,
    timeout: 10000, maxBuffer: 8192, encoding: 'utf8' });
  if (r.error || r.signal || r.status === null) throw Error();
  return { code: r.status, out: r.stdout, noisy: r.stderr.length > 0 };
}
function gitResult(r) {
  if (r.code === 1 && !r.out && !r.noisy) return 'miss';
  if (r.code !== 0) return r.out ? 'unknown' : `error:${r.code}`;
  if (r.noisy) return 'diagnostic';
  if (r.out === '\0') return 'empty';
  if (!r.out) return 'zero-bytes';
  return Object.keys(proxies).find(k => r.out === proxies[k] + '\0') ?? 'unknown';
}
function npmResult(r, names) {
  if (r.code !== 0) return [`error:${r.code}`];
  if (r.noisy) return ['diagnostic'];
  const lines = r.out.replaceAll('\r\n', '\n').split('\n');
  if (lines.pop() !== '' || lines.length !== names.length) return ['unknown'];
  return lines.map((line, i) => {
    const prefix = names.length > 1 ? names[i] + '=' : '';
    return line.startsWith(prefix) ? line.slice(prefix.length) : null;
  });
}
const aliases = new Map([
  ...Object.entries(proxies).map(([k,v]) => [v,k]),
  ...[...'gusptezcr'].map(k => [reg(k),k.toUpperCase()]),
  ['null','null'],['undefined','undef'],['','empty'],['false','false'],['true','true'],
  ['skip.invalid','skip'],['old.invalid','old'],['old.invalid,u.invalid','appended'],['env.invalid','env'],['one.invalid,two.invalid','pair'],
  ['diagnostic','diagnostic'],['error:1','error:1'],['unknown','unknown'],
]);
const label = x => aliases.get(x) ?? 'unrecognized';
function version(r, pattern) {
  const match = pattern.exec(r.out);
  if (r.code || r.noisy || !match) throw Error();
  return match[1];
}
function testRejection() {
  const noisy = { code: 0, noisy: true, out: A + '\0' };
  const extra = { code: 0, noisy: false, out: A + '\0sentinel\0' };
  const lines = { code: 0, noisy: false, out: A + '\nsentinel\n' };
  if (gitResult(noisy) !== 'diagnostic' || gitResult(extra) !== 'unknown' ||
      npmResult(lines, ['proxy'])[0] !== 'unknown' || label('sentinel') !== 'unrecognized' ||
      npmResult(noisy, ['proxy'])[0] !== 'diagnostic') throw Error();
}
function run(root) {
  testRejection();
  const path = name => join(root, name);
  const dir = name => { mkdirSync(path(name)); return path(name); };
  const put = (name, data) => writeFileSync(path(name), data, { flag: 'wx' });
  const home = dir('home'), cwd = dir('work'), tmp = dir('tmp');
  const env = { ...clean, HOME: home, USERPROFILE: home, TMP: tmp, TEMP: tmp,
    APPDATA: dir('roaming'), LOCALAPPDATA: dir('local'), XDG_CONFIG_HOME: dir('xdg') };
  const gitEnv = { ...env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0',
    GIT_DIR: dir('fixture.git'), GIT_WORK_TREE: cwd, GIT_CEILING_DIRECTORIES: root,
    GIT_CONFIG_GLOBAL: path('empty.cfg') };
  dir('fixture.git/objects'); dir('fixture.git/refs');
  put('fixture.git/HEAD', 'ref: refs/heads/probe\n');
  put('fixture.git/config', ''); put('empty.cfg','');
  const npmEnv = { ...env, NPM_CONFIG_CACHE: dir('cache'), NPM_CONFIG_USERCONFIG: path('empty.rc'),
    NPM_CONFIG_GLOBALCONFIG: path('global.rc'), NPM_CONFIG_UPDATE_NOTIFIER: 'false',
    NPM_CONFIG_LOGS_MAX: '0', NPM_CONFIG_OFFLINE: 'true', NPM_CONFIG_IGNORE_SCRIPTS: 'true',
    NPM_CONFIG_AUDIT: 'false', NPM_CONFIG_FUND: 'false', NO_COLOR: '1' };
  put('empty.rc', ''); put('global.rc', globalRc);
  const npm = (here, extra, args) => invoke(process.execPath, ['--no-global-search-paths',
    join(npmRoot,'bin','npm-cli.js'), `--prefix=${here}`, '--workspaces=false', ...args],
    here, { ...npmEnv, ...extra });
  const gv = version(invoke(gitExe, ['--version'], cwd, gitEnv), /^git version (\d+\.\d+\.\d+\.windows\.\d+)\r?\n$/);
  const nv = version(npm(cwd, {}, ['--version']), /^(\d+\.\d+\.\d+)\r?\n$/);
  console.log(`Windows ${process.arch} | Node ${process.version} | Git ${gv} | npm ${nv}`);
  if (process.arch !== 'x64' || process.version !== 'v22.22.3' || gv !== '2.55.0.windows.3' || nv !== '10.9.8') throw Error();
  let calls = 0, failed = 0;
  function check(id, expected, actual, format = x => x) {
    const equal = expected.length === actual.length && expected.every((v,i) => v === actual[i]);
    const vector = actual.map(format).join('/');
    if (equal) console.log('OK  ', id, vector);
    else console.log('FAIL', id, vector, 'expected', expected.map(format).join('/'));
    if (!equal) failed++;
  }
  gitCases((id, expected, { file = '', fragment, stdin, flags = [], env = {}, cli = [] } = {}) => {
    const here = dir(id.slice(0,3));
    const globalFile = join(here, 'global.cfg');
    writeFileSync(globalFile, file, { flag: 'wx' });
    if (fragment !== undefined) writeFileSync(join(here, 'fragment.cfg'), fragment, { flag: 'wx' });
    const actual = hosts.map(host => {
      calls++;
      const source = stdin === undefined ? flags.map(x => x === 'global.cfg' ? globalFile : x) : ['--file', '-', '--no-includes'];
      return gitResult(invoke(gitExe, [...cli, 'config', ...source, '--null', '--get-urlmatch',
        'http.proxy', host + repo], cwd, { ...gitEnv, GIT_CONFIG_GLOBAL: globalFile, ...env }, stdin));
    });
    check(id, expected, actual);
  });
  npmCases((id, expected, { user = '', project = '', cli = [], env = {}, only, redirect, pin, pinnedGlobal } = {}) => {
    const prefix = id.slice(0,3), here = dir(prefix);
    put(`${prefix}/user.rc`, user);
    put(`${prefix}/.npmrc`, project);
    if (redirect) put(`${prefix}/redirect.rc`, `registry=${reg('r')}\n`);
    if (pin) cli = [...cli, `--userconfig=${join(here, 'user.rc')}`];
    if (pinnedGlobal) cli = ['--global', `--userconfig=${join(here,'user.rc')}`, `--globalconfig=${path('global.rc')}`];
    const names = pinnedGlobal ? keys.slice(0,4) : only ? [only] : keys;
    calls++;
    const result = npm(here, { ...env, NPM_CONFIG_USERCONFIG: join(here, redirect ? 'redirect.rc' : 'user.rc') },
      [...cli, 'config', 'get', ...names]);
    check(id, expected, npmResult(result, names), label);
  });
  if (calls !== 98) throw Error();
  console.log(`queries=${calls} failed_cases=${failed}`);
  if (failed) process.exitCode = 1;
}
try {
  if (process.platform !== 'win32' || realpathSync(base).toLowerCase() !== base.toLowerCase() ||
      !base.endsWith('\\scripts\\evidence-research') ||
      !/^prefix\s*=\s*\$\{APPDATA\}[\\/]npm\s*$/.test(readFileSync(join(npmRoot,'npmrc'),'utf8'))) throw Error();
  const root = mkdtempSync(join(base, 'run-'));
  const checkRoot = () => {
    if (dirname(root) !== base || realpathSync(root).toLowerCase() !== root.toLowerCase()) throw Error();
  };
  try { checkRoot(); run(root); } finally {
    checkRoot();
    rmSync(root, { recursive: true, maxRetries: 3 });
  }
} catch {
  console.error('UNKNOWN: isolation, execution, version or cleanup failure');
  process.exitCode = 2;
}
