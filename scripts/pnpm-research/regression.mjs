// In-memory research model. No filesystem, process, environment or network APIs.
const urls = { A: 'https://registry.npmjs.org/', B: 'https://registry.npmmirror.com/' };
const limit = 8192;

function inspect(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length > limit ||
      bytes.some(b => b > 126 || (b < 32 && ![9, 10, 13].includes(b)))) return null;
  const text = bytes.toString('ascii');
  if (/\r(?!\n)/.test(text)) return null;
  let entry = null;
  for (const line of text.matchAll(/[^\r\n]+/g)) {
    if (/^[ \t]*(?:[#;].*)?$/.test(line[0])) continue;
    const match = /^([ \t]*registry[ \t]*=[ \t]*)(\S+)[ \t]*$/.exec(line[0]);
    if (entry || !match) return null;
    const code = Object.keys(urls).find(key => match[2] === urls[key]);
    if (!code) return null;
    entry = { code, start: line.index + match[1].length };
  }
  return entry;
}

export function parseSharedRegistry(bytes) {
  return inspect(bytes)?.code ?? null;
}

export function parseRegistryReply(result) {
  if (result?.status !== 0 || result.signal !== null || result.error !== undefined ||
      !Buffer.isBuffer(result.stderr) || result.stderr.length !== 0 ||
      !Buffer.isBuffer(result.stdout) || result.stdout.length > limit) return null;
  for (const [code, url] of Object.entries(urls)) {
    if (['\n', '\r\n'].some(eol => result.stdout.equals(Buffer.from(url + eol)))) return code;
  }
  return null;
}

// All fields are mandatory, with null meaning known absent, not unknown.
const keys = ['project', 'npmEnv', 'redirect', 'pnpmEnv', 'legacy', 'auth', 'yaml'];
function extraLayers(layers) {
  if (!layers || Object.getPrototypeOf(layers) !== Object.prototype ||
      Reflect.ownKeys(layers).length !== keys.length || !keys.every(k => Object.hasOwn(layers, k))) return null;
  return keys.filter(k => layers[k] !== null);
}

// An intentionally partial model, not a general pnpm/npm precedence algorithm.
export function modelPair(shared, layers) {
  const extra = extraLayers(layers);
  const code = parseSharedRegistry(shared);
  if (!extra || extra.length > 1 || (shared !== null && !code)) return null;
  // Only the exact plain fixtures and the two comment-preserving trip templates
  // have CLI observations. Passing the byte parser alone does not qualify a fixture.
  if (code && !shared.equals(Buffer.from(`registry=${urls[code]}\n`))) {
    const trip = Object.values(urls).some(original => shared.equals(
      Buffer.from(`# keep ${original}\r\n registry = ${urls[code]}  \r\n; keep tail\r\n`)));
    if (!trip || extra.length) return null;
  }
  if (!extra.length) return (code ?? 'A').repeat(2);
  const key = extra[0];
  const value = layers[key];
  const isBytes = text => Buffer.isBuffer(value) && value.equals(Buffer.from(text));
  const rcA = isBytes(`registry=${urls.A}\n`);
  if (shared === null) return key === 'legacy' && isBytes(`registry=${urls.B}\n`) ? 'BA' : null;
  if (key === 'project' && rcA) return 'AA';
  if (code !== 'B') return null;
  if ((key === 'npmEnv' && value === urls.A) || (key === 'redirect' && rcA)) return 'AA';
  if ((key === 'pnpmEnv' && value === urls.A) || (['legacy', 'auth'].includes(key) && rcA) ||
      (key === 'yaml' && isBytes(`registry: ${urls.A}\n`))) return 'BB';
  return null;
}

// Do not infer shared provenance from agreement or from the model's prediction.
export function qualifySharedRead(input) {
  const { layers, shared, pnpm, npm } = input ?? {};
  const code = parseSharedRegistry(shared);
  return code && extraLayers(layers)?.length === 0 && modelPair(shared, layers) !== null && pnpm === code && npm === code
    ? 'shared-declaration-corroborated' : 'unconfirmed';
}

// This returns only byte copies, never a write capability or a path.
export function planBytes(bytes, target) {
  const entry = inspect(bytes);
  if (!entry || !['A', 'B'].includes(target) || target === entry.code) return null;
  const before = Buffer.from(bytes);
  const after = Buffer.concat([before.subarray(0, entry.start), Buffer.from(urls[target]),
    before.subarray(entry.start + urls[entry.code].length)]);
  if (parseSharedRegistry(after) !== target) return null;
  const replace = (expected, next) => current =>
    Buffer.isBuffer(current) && current.equals(expected) ? Buffer.from(next) : null;
  return { apply: replace(before, after), undo: replace(after, before) };
}

// Validate the recorded protocol; the test separately checks every expected value.
export function decodeCapture(text) {
  if (typeof text !== 'string' || text.length > limit || /[^\x20-\x7e\n]/.test(text)) return null;
  const lines = text.split('\n');
  if (lines.shift() !== 'win32 x64 node=22.22.3 pnpm=10.30.3 npm=10.9.8' ||
      lines.shift() !== 'default-delegation-blocked') return null;
  const reads = new Map();
  for (const id of ['absent', 'explicit-A', 'explicit-B', 'project-match', 'project', 'env-npm', 'redirect',
    'env-pnpm', 'legacy-only', 'legacy-both', 'modern-auth', 'modern-yaml']) {
    const row = /^([\w-]+) ([AB]{2})$/.exec(lines.shift());
    if (row?.[1] !== id) return null;
    reads.set(id, row[2]);
  }
  const roundTrips = [];
  for (const id of ['forward', 'reverse']) {
    const row = /^(forward|reverse) ([AB]{2}>[AB]{2}>[AB]{2})$/.exec(lines.shift());
    if (row?.[1] !== id) return null;
    roundTrips.push(row[2]);
  }
  return lines.length === 2 && lines[0] === 'queries=36' && lines[1] === '' ? { reads, roundTrips } : null;
}
