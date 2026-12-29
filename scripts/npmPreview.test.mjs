import test from "node:test";
import assert from "node:assert/strict";
import { npmPreviewHint } from "../src/npmPreview.ts";

const A = "https://registry.npmjs.org/";
const B = "https://registry.npmmirror.com/";
const row = (tool, purpose, layer = "共享 .npmrc") =>
  Object.freeze({
    tool,
    purpose,
    layer,
    endpoint: A,
    review: false,
    switchable: tool === "npm",
    bypass: false,
  });
const npm = row("npm", "默认 registry", "用户 .npmrc");
const old = row("pnpm", "10 · 源候选");
const modern = row("pnpm", "11 / 12 · 源候选");
const bun = row("bun", "1.5 · 源候选");
const shared = Object.freeze([npm, old, modern, bun]);
const hint = (sources, key = "registry") => npmPreviewHint("npm", key, sources);
const limit = "优先级和实际生效情况未知。";
const unknown = `pnpm、Bun 的换源影响待核对。${limit}`;

test("only npm is in scope; unknown keys do not inherit registry semantics", () => {
  for (const tool of ["git", "pnpm", "bun", "pip", "clash", "NPM", undefined]) {
    assert.equal(npmPreviewHint(tool, "registry", shared), null);
  }
  for (const key of [
    "",
    "Registry",
    " registry",
    "@private:registry",
    "__proto__",
    "toString",
    null,
  ]) {
    assert.equal(hint(shared, key), `pnpm、Bun 联动待核对。${limit}`);
  }
});

test("shared declarations: one short, conditional warning in either row order", () => {
  const expected = `换源可能影响 pnpm、Bun。${limit}`;
  assert.equal(hint(shared), expected);
  assert.equal(hint([bun, row("uv", "other"), modern, npm, old]), expected);
  assert.equal(hint(shared.map((r) => ({ ...r, endpoint: B }))), expected);
});

test("pnpm generations are distinct; neither equal nor unequal URLs imply sharing", () => {
  for (const layer of ["auth.ini", "config.yaml"]) {
    for (const endpoint of [A, B]) {
      assert.equal(
        hint([npm, old, { ...modern, layer, endpoint }, bun]),
        `换源可能影响 pnpm 10、Bun；pnpm 11/12 有独立配置。${limit}`,
      );
    }
  }
  for (const layer of [".bunfig.toml"]) {
    assert.equal(
      hint([npm, { ...old, review: true }, modern, { ...bun, layer }]),
      `换源可能影响 pnpm 11/12；Bun 有独立配置；pnpm 10 待核对。${limit}`,
    );
  }
});

test("missing or protected declarations are not evidence of no impact", () => {
  const missing = { layer: "未发现声明", endpoint: null };
  for (const input of [
    null,
    undefined,
    [],
    {},
    [null],
    [npm],
    [old, modern, bun],
    [npm, ...[old, modern, bun].map((r) => ({ ...r, ...missing }))],
    [npm, ...[old, modern, bun].map((r) => ({ ...r, review: true }))],
  ]) {
    assert.equal(hint(input), unknown);
  }
  assert.equal(
    hint([npm, old, bun]),
    `换源可能影响 pnpm 10、Bun；pnpm 11/12 待核对。${limit}`,
  );
  assert.equal(
    hint([npm, old, modern]),
    `换源可能影响 pnpm；Bun 待核对。${limit}`,
  );
});

test("implicit npm default, conflict, duplicate or untrusted base suppress the shared claim", () => {
  for (const change of [
    { layer: "默认推测" },
    { layer: "进程环境" },
    { purpose: "unknown" },
    { endpoint: null },
    { endpoint: B },
    { review: true },
    { switchable: false },
    { bypass: true },
  ]) {
    assert.equal(hint([{ ...npm, ...change }, old, modern, bun]), unknown);
  }
  assert.equal(hint([...shared, npm]), unknown);
});

test("unexpected rows and malformed fields fail closed without exposing input", () => {
  const secret = "https://synthetic:secret@private.invalid/";
  const expected = `换源可能影响 pnpm；Bun 待核对。${limit}`;
  for (const change of [
    { purpose: secret },
    { review: undefined },
    { review: true },
    { endpoint: secret },
    { endpoint: B },
    { endpoint: null },
    { layer: secret },
    { layer: "auth.ini" },
    { switchable: true },
  ]) {
    assert.equal(
      hint([
        npm,
        old,
        modern,
        { ...bun, ...change, note: secret, route: secret },
      ]),
      expected,
    );
  }
  assert.equal(hint([...shared, bun]), expected);
  assert.equal(
    hint([...shared, { ...old, purpose: secret }]),
    `换源可能影响 Bun；pnpm 待核对。${limit}`,
  );
  assert.equal(
    hint([npm, { ...old, layer: "rc" }, modern, bun]),
    `换源可能影响 pnpm 11/12、Bun；pnpm 10 待核对。${limit}`,
  );
});

test("proxy and exclusion edits never turn registry observations into routing claims", () => {
  for (const inputs of [shared, [], null]) {
    for (const key of ["proxy", "https-proxy"]) {
      assert.equal(hint(inputs, key), `pnpm、Bun 的代理联动待核对。${limit}`);
    }
    for (const key of ["noproxy", "mirror-bypass"]) {
      assert.equal(
        hint(inputs, key),
        `pnpm、Bun 的代理排除联动待核对。${limit}`,
      );
    }
  }
});

test("all layer combinations fit a short inline note; no raw fields or safety promises", () => {
  const variants = (r, layers) =>
    layers.map((layer) => ({ ...r, layer, note: "secret", route: "secret" }));
  for (const p10 of variants(old, [old.layer, "待核对"])) {
    for (const next of variants(modern, [
      modern.layer,
      "config.yaml",
      "待核对",
    ])) {
      for (const b of variants(bun, [bun.layer, "XDG .npmrc", "待核对"])) {
        const text = hint([npm, p10, next, b]);
        assert.ok(text.endsWith(limit));
        assert.ok(text.length <= 54, text);
        assert.doesNotMatch(
          text,
          /[\r\n]|secret|https?:|不会影响|必然|已生效|已安装/,
        );
      }
    }
  }
});

test("an independent declaration does not guarantee immunity from npm changes", () => {
  const input = [
    npm,
    { ...old, review: true },
    { ...modern, layer: "auth.ini" },
    { ...bun, layer: "XDG .npmrc" },
  ];
  assert.equal(
    hint(input),
    `pnpm 11/12 有独立配置；pnpm 10、Bun 待核对。${limit}`,
  );
  assert.doesNotMatch(hint(input), /不同|不影响|优先使用|不受影响/);
});

test("mirror bypass review is not a registry conflict; XDG alias is uncertain", () => {
  const mirror = shared.map((row) => ({ ...row, endpoint: B }));
  const alerted = { ...mirror[0], bypass: true, review: true };
  assert.equal(hint([alerted, ...mirror.slice(1)]), hint(mirror));
  assert.equal(
    hint([{ ...alerted, switchable: false }, ...mirror.slice(1)]),
    unknown,
  );
  assert.equal(
    hint([{ ...npm, bypass: true, review: true }, old, modern, bun]),
    unknown,
  );
  assert.equal(
    hint([npm, old, modern, { ...bun, layer: "XDG .npmrc" }]),
    `换源可能影响 pnpm；Bun 待核对。${limit}`,
  );
});

import { npmSummary } from "../src/npmPreview.ts";
test("joint registry and proxy card uses only eligible explicit registries and redacted declarations", () => {
  const explicit = { ...npm, lab_registry: A };
  const proxy = {
    key: "https-proxy",
    value: "http://127.0.0.1:7897",
    editable: true,
  };
  const summarize = (row, rows) => npmSummary([row], { rows, error: "" });
  assert.equal(summarize(explicit, []), "noProxy");
  assert.equal(summarize(explicit, [proxy]), "proxy");
  const mirror = {
    ...explicit,
    endpoint: B,
    lab_registry: B,
    bypass: true,
    review: true,
  };
  assert.equal(summarize(mirror, [proxy]), "mirrorProxy");
  assert.equal(
    summarize({ ...mirror, bypass: false, review: false }, [
      proxy,
      { ...proxy, key: "noproxy", value: "registry.npmmirror.com" },
    ]),
    "checkExclusion",
  );
  for (const r of [
    npm,
    { ...explicit, endpoint: B },
    { ...explicit, switchable: false },
    { ...explicit, review: true },
    { ...explicit, endpoint: "private", lab_registry: "private" },
  ])
    assert.equal(summarize(r, [proxy]), "unknown");
  assert.equal(summarize(explicit, [{ ...proxy, editable: false }]), "unknown");
  assert.equal(
    npmSummary([explicit, explicit], { rows: [], error: "" }),
    "unknown",
  );
});
