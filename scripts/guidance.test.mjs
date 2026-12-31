import test from "node:test";
import assert from "node:assert/strict";
import { gitSetting, receiptFor, receiptStatus } from "../src/guidance.ts";
const row = (key, value, editable = true) => ({ key, value, editable });
const url = "http://127.0.0.1:7897";
const scan = (...rows) => ({
  git: { rows, error: "" },
  history: ["git · github.com"],
  rev: 4,
});
const hub = (v) => row("github.com", v);
test("unconfigured, global inheritance and explicit bypass are distinct; GitLab is independent", () => {
  assert.equal(gitSetting(scan(), "github.com").kind, "unset");
  const s = scan(row("*", url, false), row("gitlab.com", ""));
  assert.equal(gitSetting(s, "github.com").kind, "inherited");
  assert.equal(gitSetting(s, "gitlab.com").kind, "direct");
  assert.equal(gitSetting(scan(hub(url)), "github.com").kind, "loopback");
});
test("ambiguous, protected and invalid git values never become usable routing evidence", () => {
  for (const s of [
    scan(hub(url), hub("")),
    scan(row("github.com", url, false)),
    scan(hub("http://127.0.0.1:0")),
    scan(hub("private")),
    { ...scan(), git: { error: "err", rows: [] } },
  ]) {
    assert.deepEqual(gitSetting(s, "github.com"), { kind: "unknown" });
  }
});
test("only tie undo to a freshly rescanned guided change, not another tip", () => {
  const s = scan(hub(url));
  const r = receiptFor(s, true, url);
  assert.equal(r.canUndo, true);
  assert.equal(r.saved, true);
  assert.equal(
    receiptFor({ ...s, history: ["npm · proxy"] }, true, url).canUndo,
    false,
  );
  assert.equal(receiptFor(s, false, url).saved, false);
  assert.equal(receiptFor(scan(hub("")), true, url).saved, false);
  assert.equal(receiptFor(undefined, true, url), undefined);
});
test("a replay applies only to the same confirmed file snapshot and never implies a network path", () => {
  const r = receiptFor(scan(hub(url)), true, url);
  const v = { rev: 4, values: ["match", "unknown", "blocked"] };
  assert.equal(receiptStatus(r, v, 4), "match");
  assert.equal(receiptStatus(r, v, 5), "stale");
  assert.equal(receiptStatus(r, { ...v, rev: 3 }, 4), "idle");
  assert.equal(receiptStatus(r, { ...v, values: ["match"] }, 4), "unknown");
  assert.equal(receiptStatus({ ...r, saved: false }, v, 4), "unknown");
});
test("an unsupported scope or ambiguous global rule cannot be described as ordinary inheritance", () => {
  for (const rows of [
    [row("其他作用域 / 引用或重写", "", false)],
    [row("*", "已隐藏", false)],
    [row("*", url, false), row("*", "", false)],
  ])
    assert.equal(gitSetting(scan(...rows), "gitlab.com").kind, "unknown");
});
import { portFinding, verifiedEntry } from "../src/guidance.ts";
test("a mismatch is not an outage and only the scanned endpoint has listener evidence", () => {
  const entry = { port: 7897, online: true };
  const active = gitSetting(scan(hub(url)), "github.com");
  assert.equal(portFinding(active, entry), null);
  assert.deepEqual(portFinding(active, { port: 3128, online: false }), {
    kind: "different",
    port: 7897,
  });
  assert.deepEqual(portFinding(active, { ...entry, online: false }), {
    kind: "offline",
    port: 7897,
  });
  assert.deepEqual(portFinding(active, { port: null, online: false }), {
    kind: "unknown",
    port: 7897,
  });
  for (const kind of ["unknown", "inherited", "direct", "unset"])
    assert.equal(portFinding({ kind }, entry), null);
  assert.equal(verifiedEntry("7897", entry), true);
  for (const v of ["7898", "7897x", "", "-5"])
    assert.equal(verifiedEntry(v, entry), false);
  assert.equal(verifiedEntry("7897", { ...entry, online: false }), false);
});
import { receiptNext } from "../src/guidance.ts";
test("retry only on saved, current settings and a matching listener or explicit bypass", () => {
  const info = { online: true, port: 7897 };
  const receipt = receiptFor(scan(hub(url)), true, url);
  for (const s of ["unknown", "blocked", "mismatch", "stale"])
    assert.equal(receiptNext(receipt, s, info), "review");
  assert.equal(
    receiptNext({ ...receipt, saved: false }, "idle", info),
    "review",
  );
  assert.equal(receiptNext(receipt, "idle", info), "retry");
  assert.equal(
    receiptNext(receipt, "match", { ...info, online: false }),
    "port",
  );
  assert.equal(receiptNext(receipt, "match", { ...info, port: 7898 }), "port");
  assert.equal(
    receiptNext({ ...receipt, expected: "" }, "idle", {
      online: false,
      port: null,
    }),
    "retry",
  );
});
