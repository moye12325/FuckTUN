import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../", import.meta.url);
const text = path => readFileSync(new URL(path, root), "utf8").replaceAll("\r\n", "\n");
const repo = "https://github.com/moye12325/FuckTUN";
const screenshots = ["home", "preview", "result"].map(name => `${name}-v0.6.0.png`);
const pages = [["index.html", "zh-CN", "en.html", "README.md"], ["en.html", "en", "index.html", "README.en.md"]];

for (const [file, lang, other, readme] of pages) {
  const html = existsSync(new URL(`site/${file}`, root)) ? text(`site/${file}`) : "";
  test(`${lang}: static navigation, local UI assets and click-only demo`, () => {
    assert.ok(html.includes(`<html lang="${lang}">`), `Missing localized site/${file}`);
    assert.ok(html.includes(`href="${other}"`));
    assert.match(html, /class="meta">[^<]*<a href="#install"/);
    assert.match(html, /<meta name="viewport"/);
    assert.ok(html.includes('property="og:image" content="https://moye12325.github.io/FuckTUN/assets/social-preview.png"'));
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes(`id="${id}"`), id);
    for (const [, path] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (path.startsWith("#")) continue;
      if (path.startsWith(repo)) {
        if (path.includes("/blob/main/")) assert.ok(existsSync(new URL(path.split("/blob/main/")[1], root)), path);
      } else assert.match(path, /^(assets\/[-.\w]+|[-.\w]+\.(?:css|js|html))$/);
    }
    assert.doesNotMatch(html, /<(?:script|img|link)[^>]+(?:https?:|demo\.gif)/i);
    assert.match(html, /<a [^>]*href="assets\/demo\.gif"/);
    for (const image of screenshots) assert.ok(html.includes(`href="assets/${image}"`), image);
    assert.ok(html.includes(`${repo}/wiki/Home${lang === "en" ? "" : "-zh"}`));
  });

  test(`${lang}: footer and README link separately to MIT and the author's statement`, () => {
    const target = lang === "en" ? "AUTHOR-STATEMENT.md#english" : "AUTHOR-STATEMENT.md";
    const footer = html.split("<footer>")[1].split("</footer>")[0];
    for (const path of ["LICENSE", target]) {
      assert.ok(footer.includes(`href="${repo}/blob/main/${path}"`), path);
      assert.ok(text(readme).includes(`](${path})`), path);
    }
    const [zh, en] = text("AUTHOR-STATEMENT.md").split("\n## English\n");
    const statement = lang === "en" ? en : zh;
    assert.ok(statement?.includes("](LICENSE)"), "Each language must link to the original MIT license");
    assert.match(statement, lang === "en" ? /does not add any conditions/i : /不附加任何许可条件/);
  });

  test(`${lang}: pinned preview, verification and safety guidance match the README`, () => {
    const doc = text(readme);
    assert.ok(html.includes(lang === "en" ? "Allow this scope" : "授权以上范围"));
    assert.match(html, /HEAD/);
    assert.doesNotMatch(html, /v0\.5\.0/);
    for (const key of ["zip", "checksum", "release"]) {
      const url = doc.split(`[${key}]: `)[1].split("\n")[0];
      assert.ok(url.includes("v0.6.0") && html.includes(`href="${url}"`), url);
    }
    assert.ok(html.includes(doc.split("```powershell\n")[1].split("\n```")[0]), "PowerShell verification");
    for (const word of ["WebView2 Runtime", "WebView2Loader.dll", "True", "FuckTUN.exe", "v0.4.0", "22.22.3", "10.9.8", "20", lang === "en" ? "unsigned" : "未签名"]) {
      assert.ok(html.includes(word), word);
    }
  });

  test(`${lang}: complete Claude Code cold install sample, no ranking`, () => {
    const row = text("docs/BENCHMARK.md").split("### v0.3.0")[1].split("| Claude Code | ")[1];
    const times = row.split(" | ").slice(0, 4);
    assert.deepEqual([...html.matchAll(/\b\d+\.\d{3}(?= s<)/g)].map(m => m[0]), times);
    for (const label of ["Claude Code", "v0.3.0", "npmmirror", "docs/BENCHMARK.md", "Clash"]) assert.ok(html.includes(label), label);
    assert.match(html, lang === "en" ? /cold install[\s\S]*timed out[\s\S]*no ranking/i : /冷安装[\s\S]*超时[\s\S]*不排名/);
  });
}

test("build emits standalone pages and exact repository assets in site-dist", () => {
  assert.ok(existsSync(new URL("scripts/build-site.mjs", root)), "Missing static build");
  assert.doesNotMatch(text("scripts/build-site.mjs"), /dist\/site/);
  execFileSync(process.execPath, ["scripts/build-site.mjs"], { cwd: root });
  for (const [file] of pages) {
    const html = text(`site-dist/${file}`);
    assert.equal(html, text(`site/${file}`));
    for (const [, path] of html.matchAll(/(?:src|href)="(?!#|https:)([^"]+)"/g)) {
      assert.ok(existsSync(new URL(`site-dist/${path}`, root)), path);
    }
  }
  const css = text("site-dist/style.css");
  assert.doesNotMatch(css, /@import|https?:/);
  assert.match(css, /prefers-reduced-motion/);
  for (const [, path] of css.matchAll(/url\("([^"]+)"\)/g)) assert.ok(existsSync(new URL(`site-dist/${path}`, root)), path);
  for (const file of [...screenshots, "icon.png", "social-preview.png", "demo.gif"]) {
    const source = file === "icon.png" ? "src-tauri/icons/" : "docs/images/";
    assert.ok(readFileSync(new URL(`site-dist/assets/${file}`, root)).equals(readFileSync(new URL(source + file, root))), file);
  }
});

test('Pages staging is manual on the isolated branch, publishing still needs its environment', () => {
  const workflow = text('.github/workflows/pages.yml');
  assert.match(workflow, /branches: \[main\]/);
  assert.match(workflow, /github.event_name == 'workflow_dispatch' && github.ref == 'refs\/heads\/feat\/terminal-hub'/);
  assert.match(workflow, /inputs.release == 'v0.6.0'/);
  assert.match(workflow, /name: github-pages/);
  assert.match(workflow, /gh release view v0.6.0/);
});
