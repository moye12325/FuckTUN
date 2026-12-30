// Manual public Pages acceptance only. No request on import, build, or application startup.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const site = 'https://moye12325.github.io/FuckTUN/';
const read = path => readFileSync(new URL(`../${path}`, import.meta.url));
const text = bytes => bytes.toString('utf8').replaceAll('\r\n', '\n');

export async function verifyPages(load) {
  for (const path of ['', 'index.html', 'en.html', 'site.js', 'style.css', 'traces.svg']) {
    const expected = read(`site/${path || 'index.html'}`);
    const live = await load(site + path);
    if (text(live) !== text(expected)) throw new Error(`${path || '/'}: content mismatch`);
  }
  const version = JSON.parse(text(read('package.json'))).version;
  const screens = ['home', 'preview', 'result'].map(name => `${name}-v${version}.png`);
  for (const file of ['icon.png', 'demo.gif', 'social-preview.png', ...screens]) {
    const dir = file === 'icon.png' ? 'src-tauri/icons' : 'docs/images';
    const live = await load(`${site}assets/${file}`);
    if (!read(`${dir}/${file}`).equals(live)) throw new Error(`${file}: content mismatch`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3 || process.argv[2] !== '--live') {
    console.error('Manual deployment check: node scripts/verify-pages.mjs --live');
    process.exitCode = 2;
  } else {
    try {
      await verifyPages(async url => {
        const response = await fetch(url, {redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20000)});
        if (response.status !== 200) throw new Error(`${url}: HTTP ${response.status}`);
        return Buffer.from(await response.arrayBuffer());
      });
      console.log('Live Pages matches both languages and all published assets.');
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
