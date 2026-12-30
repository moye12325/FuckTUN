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
