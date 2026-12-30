import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {verifyPages} from './verify-pages.mjs';

const site = 'https://moye12325.github.io/FuckTUN/';
const read = path => readFileSync(new URL(`../${path}`, import.meta.url));
function fixture(url) {
  assert.ok(url.startsWith(site));
  const path = url.slice(site.length) || 'index.html';
  if (path === 'assets/icon.png') return read('src-tauri/icons/icon.png');
  if (path.startsWith('assets/')) return read(`docs/images/${path.slice(7)}`);
  return Buffer.from(read(`site/${path}`).toString().replaceAll('\r\n', '\n'));
}

test('Pages acceptance checks root, both languages, static dependencies and release images offline', async () => {
  const seen = [];
  await verifyPages(async url => { seen.push(url); return fixture(url); });
  const expected = ['', 'index.html', 'en.html', 'site.js', 'style.css', 'traces.svg',
    ...['icon.png','demo.gif','social-preview.png','home-v0.6.0.png','preview-v0.6.0.png','result-v0.6.0.png'].map(name => `assets/${name}`)];
  assert.deepEqual(seen.sort(), expected.map(path => site + path).sort());
});

for (const path of ['', 'en.html', 'assets/result-v0.6.0.png', 'site.js']) {
  test(`Pages rejects stale HTTP 200 content: ${path || '/'}`, async () => {
    await assert.rejects(verifyPages(async url => url === site + path ? Buffer.from('v0.6.0') : fixture(url)), /content mismatch/);
  });
}
