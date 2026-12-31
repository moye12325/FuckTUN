'use strict'
// Process-local preload for the isolated, script-free bundled npm install.
const http = require('node:http')
const https = require('node:https')
const net = require('node:net')
const cp = require('node:child_process')
const { dirname, join } = require('node:path')
const { readFileSync } = require('node:fs')
const { urlToHttpOptions } = require('node:url')

const expected = new Map([['22.22.3', '10.9.8'], ['22.23.5', '10.9.9']]).get(process.versions.node)
if (!expected || process.env.FT_NPM_VERSION !== expected) process.exit(87)
try {
  const file = join(dirname(process.execPath), 'node_modules/npm/package.json')
  if (JSON.parse(readFileSync(file, 'utf8')).version !== expected) process.exit(87)
} catch {
  process.exit(87)
}

// Throwing is insufficient: npm may ignore failures of optional dependencies.
const deny = () => process.exit(86)
const { FT_REGISTRY: registry, FT_PROXY: proxy } = process.env
if (!['https://registry.npmjs.org/', 'https://registry.npmmirror.com/'].includes(registry)) deny()
const host = new URL(registry).hostname
const port = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})$/.exec(proxy)?.[1]
if (proxy !== '' && (!port || Number(port) > 65535)) deny()

for (const key of ['HTTP_PROXY', 'HTTPS_PROXY', 'PROXY', 'npm_config_proxy', 'npm_config_https_proxy']) {
  if (process.env[key] && process.env[key] !== proxy) deny()
}

// Don't let pacote rewrite npmjs tarball URLs (including protocol and auth)
// to the configured registry before they reach the request checks.
process.env.npm_config_replace_registry_host = 'never'
process.env.npm_config_loglevel = 'silent'
process.env.npm_config_logs_max = '0'

function check(options) {
  if (!options || (options.hostname || options.host) !== host ||
      (options.host && options.host !== host) || (options.servername && options.servername !== host) ||
      (options.protocol && options.protocol !== 'https:') ||
      ![undefined, '', 443, '443'].includes(options.port) ||
      options.auth || options.username || options.password || options.socketPath ||
      options.method === 'CONNECT') deny()
  if (Array.isArray(options.headers)) deny()
  for (const [key, value] of Object.entries(options.headers || {})) {
    if (/^(proxy-)?authorization$/i.test(key) ||
        (/^host$/i.test(key) && value !== host && value !== `${host}:443`)) deny()
  }
}

// minipass-fetch issues a fresh request for each redirect, even on pooled sockets.
http.request = http.get = deny
for (const method of ['request', 'get']) {
  const send = https[method]
  https[method] = function (input, options) {
    if (typeof input === 'string' || input instanceof URL) {
      const url = URL.parse(input)
      if (!url || url.username || url.password) deny()
      const base = urlToHttpOptions(url)
      check(base)
      if (typeof options === 'object') check({ ...base, ...options })
    } else check(input)
    return send.apply(this, arguments)
  }
}

// Check the actual TCP endpoint before DNS. https-proxy-agent writes its
// CONNECT directly to the loopback socket, not through http.request.
const tunnel = `CONNECT ${host}:443 HTTP/1.1\r\nHost: ${host}:443\r\nProxy-Connection: Keep-Alive\r\n\r\n`
const connect = net.Socket.prototype.connect
net.Socket.prototype.connect = function (...args) {
  const opts = Array.isArray(args[0]) ? args[0][0] : args[0]
  if (!opts || opts.path || (opts.servername && opts.servername !== host) ||
      opts.host !== (proxy ? '127.0.0.1' : host) ||
      String(opts.port) !== (port || '443')) deny()
  if (proxy) {
    const write = this.write
    this.write = function (chunk, ...rest) {
      if (chunk !== tunnel) deny()
      this.write = write
      return write.call(this, chunk, ...rest)
    }
  }
  return connect.apply(this, args)
}

cp.ChildProcess.prototype.spawn = deny
cp.spawnSync = cp.execSync = cp.execFileSync = deny
