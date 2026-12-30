import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { english } from "../src/i18n.ts";

test("both confirmation dialogs require fresh scope approval", () => {
  for (const file of ["main", "DirectRoutes"]) {
    const code = readFileSync(`src/${file}.tsx`, "utf8");
    assert.ok(code.includes("<ScopeReview"));
    assert.match(code, /approved !== (view\.)?diff.token/);
  }
  const api = readFileSync("src/api.ts", "utf8");
  assert.match(api, /invoke<boolean>\("apply", \{ rev, token, scope \}\)/);
});

test("scope labels distinguish npm readers, Git protocol and projects in both languages", () => {
  const labels = Object.entries(english);
  for (const pair of [[/npm.*pnpm.*Bun.*脚本/, /npm.*pnpm.*Bun.*script/i], [/Git HTTPS.*跨项目.*SSH/, /Git HTTPS.*projects.*SSH/i]]) {
    assert.ok(labels.some(([zh,en]) => pair[0].test(zh) && pair[1].test(en)));
  }
});
