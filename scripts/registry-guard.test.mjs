import assert from 'node:assert/strict'
import cp from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import test from 'node:test'
import tls from 'node:tls'
import { gzipSync } from 'node:zlib'

const guard = join(import.meta.dirname, '../src-tauri/src/bench/registry-guard.cjs')
const npm = join(dirname(process.execPath), 'node_modules/npm')
const bundled = JSON.parse(fs.readFileSync(join(npm, 'package.json'))).version
const official = 'https://registry.npmjs.org/'
const mirror = 'https://registry.npmmirror.com/'
const proxy = 'http://127.0.0.1:7890'

// Preload this file BEFORE the guard. Even a completely absent policy cannot
// launch git or open a connection to anything but our non-forwarding fixture.
function offlineTransport() {
  const stop = () => process.exit(97)
  cp.ChildProcess.prototype.spawn = cp.spawnSync = cp.execSync = cp.execFileSync = stop
  const fault = process.env.FT_TEST_RUNTIME
  if (fault === 'node') Object.defineProperty(process.versions, 'node', { value: '22.22.2' })
  if (fault && fault !== 'node') {
    const read = fs.readFileSync
    fs.readFileSync = function (file, ...args) {
      if (file !== join(npm, 'package.json')) return read.call(this, file, ...args)
      if (fault === 'missing') throw new Error('synthetic read failure')
      return fault === 'invalid' ? '{' : '{"version":"10.9.7"}'
    }
  }
  const port = Number(process.env.FT_TEST_PORT)
  if (process.env.FT_TEST_TLS) {
    // Stop real TLS after npm and Node have normalized the direct connection,
    // but before the original TCP connect or DNS lookup.
    net.Socket.prototype.connect = function () { process.exit(this instanceof tls.TLSSocket ? 42 : 97) }
    return
  }
  if (!port) {
    http.get = http.request = https.get = https.request = () => {}
    net.Socket.prototype.connect = function () { return this }
    return
  }
  const connect = net.Socket.prototype.connect
  net.Socket.prototype.connect = function () {
    return connect.call(this, { host: '127.0.0.1', port })
  }
  // Exercise npm's real requests, redirects, agents and CONNECT, replacing
  // only the TLS handshake and the final TCP destination with plain loopback.
  tls.connect = options => options.socket || net.connect(options)
}

function sandbox(t) {
  const parent = fs.realpathSync(tmpdir())
  const workspace = fs.mkdtempSync(join(parent, 'ft-guard-'))
  const root = join(workspace, 'project')
  t.after(() => {
    const path = fs.realpathSync(workspace)
    assert.equal(path, workspace)
    assert.equal(dirname(path), parent)
    assert.match(basename(path), /^ft-guard-[a-zA-Z0-9]{6}$/)
    fs.rmSync(path, { recursive: true, maxRetries: 3 })
  })
  fs.mkdirSync(root)
  for (const file of ['.npmrc', 'user.rc', 'global.rc']) fs.writeFileSync(join(root, file), '')
  fs.writeFileSync(join(root, 'package.json'), '{"name":"ft-lab","private":true}')
  const env = {
    SystemRoot: process.env.SystemRoot, PATH: dirname(process.execPath),
    HOME: root, USERPROFILE: root, APPDATA: root, LOCALAPPDATA: root, TEMP: root, TMP: root, TMPDIR: root,
    npm_config_userconfig: join(root, 'user.rc'), npm_config_globalconfig: join(root, 'global.rc'),
    npm_config_cache: join(root, 'cache'), npm_config_prefix: join(root, 'prefix'),
    FT_REGISTRY: official, FT_PROXY: '', FT_NPM_VERSION: bundled,
  }
  const args = ['--no-global-search-paths', '--require', import.meta.filename, '--require', guard]
  return { root, env, args, cwd: root, windowsHide: true, timeout: 15000 }
}

function probe(t, code, expected = 86, overrides = {}) {
  const opts = sandbox(t)
  Object.assign(opts.env, overrides)
  const result = cp.spawnSync(process.execPath, [...opts.args, '-e', code], opts)
  assert.equal(result.status, expected)
  assert.equal(result.stdout.length + result.stderr.length, 0)
}

// A single regular package.json, no lifecycle or executable files.
function tarball(manifest) {
  const data = Buffer.from(JSON.stringify(manifest))
  const header = Buffer.alloc(512)
  const oct = (off, n, size) => header.write(n.toString(8).padStart(size - 1, '0') + '\0', off)
  header.write('package/package.json')
  oct(100, 0o644, 8); oct(108, 0, 8); oct(116, 0, 8); oct(124, data.length, 12); oct(136, 1, 12)
  header.fill(32, 148, 156); header.write('0', 156); header.write('ustar\x0000', 257)
  oct(148, header.reduce((sum, b) => sum + b, 0), 7)
  return gzipSync(Buffer.concat([header, data, Buffer.alloc(1024 + (512 - data.length % 512) % 512)]))
}

async function install(t, { registry = official, via = '', dist, redirect, metadata = registry, git, tlsProbe, parentCwd } = {}) {
  const opts = sandbox(t)
  // Discovery of this parent by npm would expand the install outside the lab.
  const parent = dirname(opts.root)
  if (parentCwd) opts.cwd = parent
  const trap = JSON.stringify({ name: 'ft-parent', private: true, workspaces: ['project'],
    dependencies: { 'ft-parent-trap': '1.0.0' } })
  fs.writeFileSync(join(parent, 'package.json'), trap)
  const requests = [], tunnels = []
  const server = http.createServer((req, res) => {
    requests.push([req.headers.host, req.url])
    const name = req.url.split(/[/.]/)[1]
    const version = '1.0.0'
    const manifest = { name, version }
    if (name === 'ft-main') manifest.optionalDependencies = { 'ft-opt': git ? 'git+https://git.invalid/test.git' : version }
    const body = tarball(manifest)
    if (req.url === '/ft-opt.tgz' && redirect) {
      res.writeHead(302, { Location: redirect }).end()
    } else if (req.url.endsWith('.tgz')) {
      res.end(body)
    } else {
      const integrity = 'sha512-' + createHash('sha512').update(body).digest('base64')
      const tarball = name === 'ft-opt' && dist ? dist : `${registry}${name}.tgz`
      const pack = { ...manifest, dist: { tarball, integrity } }
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ name, versions: { [version]: pack }, 'dist-tags': { latest: version } }))
    }
  })
  server.on('connect', (req, socket) => {
    assert.deepEqual(Object.keys(req.headers).sort(), ['host', 'proxy-connection'])
    tunnels.push(req.url)
    socket.write('HTTP/1.1 200 OK\r\n\r\n')
    server.emit('connection', socket)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  if (via === 'fixture') via = `http://127.0.0.1:${server.address().port}`
  if (via === 'mismatch') via = `http://127.0.0.1:${server.address().port === 7890 ? 7891 : 7890}`
  Object.assign(opts.env, {
    FT_TEST_PORT: server.address().port, FT_TEST_TLS: tlsProbe, FT_REGISTRY: registry, FT_PROXY: via,
    ...(via ? { HTTP_PROXY: via, HTTPS_PROXY: via, npm_config_proxy: via, npm_config_https_proxy: via } : { NO_PROXY: '*' }),
  })
  const child = cp.spawn(process.execPath, [...opts.args, join(npm, 'bin/npm-cli.js'), 'install',
    '--ignore-scripts', '--include=optional', '--no-fund', '--no-audit', '--fetch-retries=0',
    `--registry=${metadata}`, '--package-lock=true', '--bin-links=false', '--no-update-notifier',
    '--workspaces=false', '--global=false', '--prefix', opts.root, 'ft-main@1.0.0'], opts)
  let output = ''
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { output += chunk })
  const [status] = await once(child, 'close')
  assert(!requests.some(([, path]) => path.startsWith('/ft-parent-trap')), 'parent workspace dependency requested')
  assert.deepEqual(fs.readdirSync(parent).sort(), ['package.json', 'project'])
  assert.equal(fs.readFileSync(join(parent, 'package.json'), 'utf8'), trap)
  assert(!output.trim(), 'unexpected child output')
  const logs = join(opts.root, 'cache/_logs')
  assert(!fs.existsSync(logs) || !fs.readdirSync(logs).length)
  const host = new URL(registry).host
  assert(requests.every(([authority]) => authority === host))
  assert(tunnels.every(target => target === `${host}:443`))
  if (!via) assert.deepEqual(tunnels, [])
  return { status, paths: requests.map(([, path]) => path), tunnels, root: opts.root }
}

if (process.execArgv.includes(import.meta.filename)) {
  offlineTransport()
} else {
  test('trusted bundled runtime', () => {
    assert.ok(['v22.22.3/10.9.8', 'v22.23.5/10.9.9'].includes(`${process.version}/${bundled}`))
  })
  test('runtime mismatches and unreadable or malformed npm metadata exit 87', t => {
    probe(t, '', 87, { FT_NPM_VERSION: undefined })
    probe(t, '', 87, { FT_NPM_VERSION: bundled === '10.9.8' ? '10.9.9' : '10.9.8' })
    for (const FT_TEST_RUNTIME of ['node', 'npm', 'missing', 'invalid']) probe(t, '', 87, { FT_TEST_RUNTIME })
  })
  test('literal registry and loopback proxy only, fail closed when missing', t => {
    for (const FT_REGISTRY of [undefined, official.slice(0, -1), `${mirror}x`, 'https://user:secret@registry.npmjs.org/']) {
      probe(t, '', 86, { FT_REGISTRY })
    }
    for (const FT_PROXY of [undefined, 'http://localhost:80', 'http://127.1:80', 'https://127.0.0.1:80',
      'http://user:secret@127.0.0.1:80', 'http://127.0.0.1:0', `${proxy}0`, `${proxy}/`, `${proxy}?x`]) {
      probe(t, '', 86, { FT_PROXY })
    }
    for (const port of [1, 80, 65535]) probe(t, '', 0, { FT_PROXY: `http://127.0.0.1:${port}` })
  })
  test('proxy settings cannot override the selected route or add credentials', t => {
    probe(t, '', 86, { HTTPS_PROXY: 'http://other.invalid:80' })
    probe(t, '', 86, { FT_PROXY: proxy, npm_config_https_proxy: 'http://user:secret@127.0.0.1:7890' })
  })
  test('request overloads, userinfo, overrides and plaintext', t => {
    probe(t, `require('https').get(new URL('${official}pkg'), {port:443})`, 0)
    probe(t, `require('https').request({hostname:'registry.npmjs.org',port:'',auth:'',path:'/pkg'})`, 0)
    for (const code of [
      `require('http').get('http://registry.npmjs.org:443/')`,
      `require('https').request('${mirror}')`,
      `require('https').request('${official}', {hostname:'other.invalid'})`,
      `require('https').get('https://user:secret@registry.npmjs.org/')`,
      `require('https').request({host:'registry.npmjs.org',auth:'user:secret'})`,
      `require('https').request({host:'registry.npmjs.org',port:444})`,
      `require('https').request({host:'registry.npmjs.org',servername:'other.invalid'})`,
      `require('https').request({host:'registry.npmjs.org',headers:{Host:'other.invalid'}})`,
      `require('https').request({host:'registry.npmjs.org',headers:{authorization:'secret'}})`,
    ]) probe(t, code)
  })
  test('TCP before lookup, mode separation and raw CONNECT authority', t => {
    const dial = (host, port) => `require('net').connect(${port}, '${host}')`
    probe(t, dial('registry.npmjs.org', 443), 0)
    probe(t, dial('registry.npmmirror.com', 443))
    probe(t, dial('registry.npmjs.org', 80))
    probe(t, dial('127.0.0.1', 7890))
    probe(t, `require('net').connect({path:'pipe'})`)
    probe(t, `require('tls').connect({host:'registry.npmjs.org',port:443,servername:'other.invalid'})`)
    for (const code of [dial('registry.npmjs.org', 443), dial('127.0.0.1', 7891), dial('other.invalid', 7890),
      ...['other.invalid:443', 'registry.npmjs.org:80'].map(target =>
        `${dial('127.0.0.1', 7890)}.write('CONNECT ${target} HTTP/1.1\\r\\n\\r\\n')`)]) {
      probe(t, code, 86, { FT_PROXY: proxy })
    }
  })
  test('CONNECT must not send credentials or a conflicting Host', t => {
    for (const header of ['Host: other.invalid:443', 'Proxy-Authorization: secret']) {
      probe(t, `require('net').connect(7890, '127.0.0.1').write('CONNECT registry.npmjs.org:443 HTTP/1.1\\r\\n${header}\\r\\n\\r\\n')`,
        86, { FT_PROXY: proxy })
    }
  })
  test('sync and async child processes are fatal', t => {
    for (const method of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) {
      probe(t, `require('child_process').${method}('git')`)
    }
  })
  test('explicit prefix isolates the project even when launched from the parent workspace', async t => {
    const { status, root } = await install(t, { parentCwd: true })
    assert.equal(status, 0)
    assert(fs.existsSync(join(root, 'node_modules/ft-main/package.json')))
  })
  test('only a matching observed loopback connection gets the per-cache peer marker', async t => {
    for (const via of ['', 'mismatch', 'fixture']) {
      const { root, status } = await install(t, { via })
      assert.equal(status, 0)
      const marker = join(root, 'cache', 'ft-peer')
      if (via === 'fixture') assert.equal(fs.readFileSync(marker, 'utf8'), '1')
      else assert.equal(fs.existsSync(marker), false)
    }
  })
  test('real direct npm TLS parameters reach the offline TCP boundary', async t => {
    const { status, paths } = await install(t, { tlsProbe: true })
    assert.equal(status, 42)
    assert.deepEqual(paths, [])
  })
  for (const [registry, via] of [[official, ''], [mirror, proxy]]) {
    test(`npm installs optional tarball after same-origin redirect (${via ? 'proxy' : 'direct'})`, async t => {
      const result = await install(t, { registry, via, redirect: '/ft-opt.final.tgz' })
      assert.equal(result.status, 0)
      assert.deepEqual(result.paths.sort(), ['/ft-main', '/ft-main.tgz', '/ft-opt', '/ft-opt.final.tgz', '/ft-opt.tgz'])
      assert.equal(result.tunnels.length > 0, !!via)
      for (const file of ['package-lock.json', 'node_modules/ft-main/package.json', 'node_modules/ft-opt/package.json']) {
        assert(fs.existsSync(join(result.root, file)), file)
      }
    })
  }
  for (const [name, options] of Object.entries({
    'foreign metadata': { metadata: mirror },
    'foreign optional tarball': { dist: mirror + 'ft-opt.tgz' },
    'default npmjs rewrite on mirror': { registry: mirror, dist: official + 'ft-opt.tgz' },
    'plaintext optional tarball': { dist: 'http://registry.npmjs.org/ft-opt.tgz' },
    'userinfo in optional tarball': { dist: 'https://user:secret@registry.npmjs.org/ft-opt.tgz' },
    'foreign redirect': { redirect: mirror + 'ft-opt.final.tgz' },
    'foreign redirect via proxy': { via: proxy, redirect: mirror + 'ft-opt.final.tgz' },
    'foreign port via proxy': { via: proxy, dist: 'https://registry.npmjs.org:444/ft-opt.tgz' },
    'optional git': { git: true },
  })) {
    test(`npm exits 86: ${name}`, async t => {
      const { status, paths } = await install(t, options)
      assert.equal(status, 86)
      if (options.metadata) assert.deepEqual(paths, [])
      if (options.dist) assert(!paths.includes('/ft-opt.tgz'))
      if (options.redirect) assert(paths.includes('/ft-opt.tgz') && !paths.includes('/ft-opt.final.tgz'))
    })
  }
}
