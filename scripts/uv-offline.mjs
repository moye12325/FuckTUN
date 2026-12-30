// Windows-only offline evidence. Never echo uv output, file contents or paths.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pypi = 'https://pypi.org/simple/';
const tuna = 'https://pypi.tuna.tsinghua.edu.cn/simple/';
const pin = '69a60e42e824019a3e97577670e58f76652ed98f0b16f75ec46981012459929e';
function check(ok) { if (!ok) throw new Error(); }

function exercise(settings) {
  const simple = `[[index]]\nurl="${pypi}"\ndefault=true\n`;
  const named = `# 保留 ${tuna}\r\n[[index]]\r\nname = "main"\r\n  url\t= "${tuna}" # ${tuna}\r\ndefault = true`;
  for (const [text, from, to] of [[simple, pypi, tuna], [named, tuna, pypi]]) {
    const swapped = text.replace(`"${from}"`, `"${to}"`);
    for (const [input, expected, other] of [[text, from, to], [swapped, to, from]]) {
      const out = settings(input);
      const parts = out.split(expected);
      check(parts.length === 2 && !out.includes(other));
      check(out.split('default: true,').length === 2);
      check(parts[1].split('\n', 12).some(line => line.trim() === 'default: true,'));
    }
  }
  const extra = settings(simple.replace('default=true', ''));
  check(extra.includes(pypi) && extra.includes('default: false,') && !extra.includes('default: true,'));
  const override = settings(simple, { UV_DEFAULT_INDEX: tuna });
  check(override.includes(pypi) && override.includes(tuna));
}

function run() {
  check(process.platform === 'win32' && process.arch === 'x64' && process.argv.length === 3);
  const exe = process.argv[2];
  check(/^[a-z]:\\[^:]+\\uv\.exe$/i.test(exe) && realpathSync.native(exe) === exe);
  check(createHash('sha256').update(readFileSync(exe)).digest('hex') === pin);
  const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const parent = join(repo, 'portable', 'm4tmp');
  check(process.cwd() === repo && realpathSync.native(parent) === parent);
  const root = mkdtempSync(join(parent, 'uv-offline-'));
  const dirs = [];
  const make = dir => { mkdirSync(dir); dirs.push(dir); return dir; };
  let file;
  try {
    const cwd = make(join(root, 'empty'));
    const env = { SystemRoot: process.env.SystemRoot, UV_OFFLINE: '1', UV_PYTHON_DOWNLOADS: 'never' };
    for (const key of ['HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA',
      'TEMP', 'TMP', 'XDG_CONFIG_HOME', 'XDG_CACHE_HOME', 'XDG_DATA_HOME', 'UV_CACHE_DIR',
      'UV_PYTHON_INSTALL_DIR', 'UV_TOOL_DIR', 'UV_TOOL_BIN_DIR']) {
      env[key] = make(join(root, key));
    }
    env.WIN_PD_OVERRIDE_APPDATA = env.APPDATA;
    env.WIN_PD_OVERRIDE_LOCAL_APPDATA = env.LOCALAPPDATA;
    env.WIN_PD_OVERRIDE_COMMON_APPDATA = env.PROGRAMDATA;
    function uv(args, overrides) {
      const result = spawnSync(exe, ['--offline', '--no-cache', '--no-python-downloads', ...args], {
        cwd, env: { ...env, ...overrides }, windowsHide: true, shell: false,
        stdio: ['ignore', 'pipe', 'pipe'], timeout: 12000, maxBuffer: 65536, encoding: 'utf8',
      });
      check(!result.error && result.status === 0 && result.stderr === '');
      return result.stdout;
    }
    check(/^uv 0\.12\.8(?: \([^\r\n]*\))?$/.test(uv(['--no-config', '--version']).trimEnd()));
    const config = join(make(join(env.APPDATA, 'uv')), 'uv.toml');
    exercise((text, overrides) => {
      writeFileSync(config, text, { flag: file ? 'w' : 'wx' });
      file = config;
      const out = uv(['--config-file', file, 'pip', 'install', '--show-settings', '--dry-run', 'sample'], overrides);
      check(lstatSync(file).isFile() && readFileSync(file).equals(Buffer.from(text)));
      return out;
    });
  } finally {
    if (file) unlinkSync(file);
    for (const dir of dirs.reverse()) rmdirSync(dir);
    rmdirSync(root);
  }
}

try {
  run();
  console.log('PASS uv 0.12.8: 4 default declarations + 2 negative controls');
} catch {
  console.error('FAIL uv offline evidence');
  process.exitCode = 1;
}
