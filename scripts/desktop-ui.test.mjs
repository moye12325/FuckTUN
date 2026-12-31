import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const src = (file) =>
  readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8");
const base = src("style.css");
test("desktop type scale has one source, including shorthand and browser small", () => {
  for (const [role, size] of Object.entries({
    page: "22px/30px",
    group: "16px/24px",
    body: "14px/22px",
    meta: "13px/20px",
  })) {
    assert.ok(base.includes(`--type-${role}: ${size}`), role);
    assert.ok(base.includes(`var(--type-${role})`), role);
  }
  assert.match(base, /small\s*\{[^}]*var\(--type-meta\)/);
  for (const f of readdirSync(new URL("../src/", import.meta.url)).filter((n) =>
    n.endsWith(".css"),
  )) {
    const declarations =
      src(f).match(/\b(?:line-height|font(?:-size)?)\s*:[^;]+;/g) ?? [];
    assert.deepEqual(
      declarations.filter(
        (d) => !d.includes("var(--type-") && d !== "font: inherit;",
      ),
      [],
      f,
    );
  }
});
test("one navigation rail and keyboard-accessible dialog lifecycle", () => {
  const rail = src("main.tsx").split("<aside>")[1].split("</aside>")[0];
  assert.doesNotMatch(rail, /127\.0\.0\.1|Clash Verge Rev/);
  assert.match(rail, /aria-current/);
  assert.match(base, /:focus-visible\s*\{[^}]*outline:/);
  assert.match(src("Dialog.tsx"), /\.close\(\)/);
  assert.match(src("Dialog.tsx"), /aria-labelledby/);
});
