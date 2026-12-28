import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { chart } from './render-benchmark.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url));
const text = path => read(path).toString().replaceAll('\r\n', '\n');
for (const lang of ['zh', 'en']) {
  test(`${lang}: published bars use the two recorded runs and do not rank a timeout`, () => {
    const file = `docs/images/npm-${lang}.svg`;
    const svg = text(file);
    assert.equal(svg, chart(text('docs/BENCHMARK.md'), lang));
    assert.deepEqual([...svg.matchAll(/>(\d+\.\d{3}) s</g)].map(m => m[1]),
      ['44.894', '7.538', '8.231', '41.567', '10.817', '7.903', '9.022']);
    assert.match(svg, lang === 'zh' ? /120 s 超时/ : /120 s timeout/);
    assert.match(svg, lang === 'zh' ? /不排名/ : /no ranking/i);
    const doc = text(lang === 'zh' ? 'README.md' : 'README.en.md');
    for (const link of [file, 'docs/images/demo.gif', 'CHANGELOG.md', 'SECURITY.md', 'CONTRIBUTING.md']) assert.ok(doc.includes(link), link);
  });
}
test('unexpected or incomplete benchmark rows cannot silently change the chart', () => {
  const source = text('docs/BENCHMARK.md');
  for (const missing of ['44.894', '120 s 超时', '10.817', '7.903']) {
    assert.throws(() => chart(source.replace(missing, ''), 'en'));
  }
});
test('lightweight release demo and 2:1 social card', () => {
  const gif = read('docs/images/demo.gif');
  assert.equal(gif.toString('ascii', 0, 6), 'GIF89a');
  assert.ok(gif.length < 1500000);
  const png = read('docs/images/social-preview.png');
  assert.equal(png.toString('ascii', 1, 4), 'PNG');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1280, 640]);
  assert.ok(png.length < 1000000);
});
