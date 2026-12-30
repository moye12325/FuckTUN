import { copyFileSync, mkdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const out = new URL("site-dist/", root);
mkdirSync(new URL("assets/", out), { recursive: true });

// Publish only named files, never the desktop build or unrelated docs.
function copy(from, to) {
  copyFileSync(new URL(from, root), new URL(to, out));
}
for (const file of ["index.html", "en.html", "style.css", "site.js", "traces.svg"]) {
  copy(`site/${file}`, file);
}
copy("src-tauri/icons/icon.png", "assets/icon.png");
for (const file of ["home-v0.6.0.png", "preview-v0.6.0.png", "result-v0.6.0.png", "demo.gif", "social-preview.png"]) {
  copy(`docs/images/${file}`, `assets/${file}`);
}
console.log("Static site: site-dist/");
