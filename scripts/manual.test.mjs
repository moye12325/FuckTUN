import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = file => readFileSync(new URL('../docs/' + file, import.meta.url),'utf8');
for (const en of [false,true]) {
  test(`v0.6 manual covers configuration, reversal and evidence (${en?'en':'zh'})`, () => {
    const guide = read(`TERMINAL-QUICKSTART${en?'.en':''}.md`);
    for (const key of ['v0.6.0','WebView2Loader.dll','SHA256','GitLab','SSH','.npmrc','pnpm','doctor --json','HEAD','405','20','Clash','Agent',...(en?['Allow this scope','Undo this change','Config checks']:['授权以上范围','撤销本次修改','配置检查'])]) assert.ok(guide.includes(key),key);
    assert.doesNotMatch(guide,/TODO|3 秒测通断|开发预览/);
  });
}

test('v0.6 download version matches the desktop and lockfiles', () => {
  for (const path of ['package.json','package-lock.json','src-tauri/tauri.conf.json']) {
    const data = JSON.parse(read('../'+path));
    assert.equal(data.version, '0.6.0');
    if (data.packages) assert.equal(data.packages[''].version, data.version);
  }
  for (const file of ['Cargo.toml','Cargo.lock']) {
    assert.ok(/name\s*=\s*"fucktun"\s+version\s*=\s*"0\.6\.0"/.test(read('../src-tauri/'+file)));
  }
});
