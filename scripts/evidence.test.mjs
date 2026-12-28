import test from "node:test";
import assert from "node:assert/strict";
import { evidencePanel } from "../src/evidence.ts";

const row = (declared, reason = "clean") => ({ declared, reason });
const rows = [row("inherit"), row("empty"), row("default")];
const matches = ["match", "match", "match"];
const panel = (input = rows, check = null, busy = false, disabled = false) =>
  evidencePanel({ rows: input, check, busy, disabled });
const statuses = (view) => view.cards.map((card) => card.status);

test("fixed targets distinguish inheritance, explicit bypass and inferred registry", () => {
  const view = panel();
  const [github, gitlab, npm] = view.cards;
  assert.deepEqual(
    view.cards.map((card) => card.title),
    ["GitHub HTTPS", "GitLab HTTPS", "npm"],
  );
  assert.match(github.declaration, /继承/);
  assert.match(gitlab.declaration, /空值.*绕过/);
  assert.match(npm.declaration, /默认.*推测/);
  assert.deepEqual(statuses(view), ["idle", "idle", "idle"]);
  assert.equal(view.canVerify, true);
  const explicit = panel([row("proxy"), row("proxy"), row("official")]);
  assert.match(explicit.cards[0].declaration, /代理/);
  assert.match(explicit.cards[2].declaration, /官方源/);
});

test("a matching readback does not erase global, exclusion or detour evidence", () => {
  const input = [
    row("proxy", "global"),
    row("proxy"),
    row("mirror", "excluded"),
  ];
  const view = panel(input, matches);
  assert.deepEqual(statuses(view), matches);
  assert.match(view.cards[0].conflict, /全局/);
  assert.match(view.cards[2].conflict, /排除/);
  assert.match(view.cards[2].next, /重复/);
  const npm = panel([...rows.slice(0, 2), row("mirror", "detour")], matches)
    .cards[2];
  assert.equal(npm.status, "match");
  assert.match(npm.declaration, /镜像/);
  assert.match(npm.conflict, /可能绕行/);
  assert.match(npm.next, /对照|排除/);
  assert.doesNotMatch(JSON.stringify([view, npm]), /已直连|已生效|已走代理/);
});

test("blocked rows never inherit a match, even during a partial replay", () => {
  for (const [reason, expected] of [
    ["duplicate", /重复/],
    ["protected", /保护/],
    ["override", /覆盖/],
    ["complex", /复杂/],
    ["mixed", /混合|并存/],
  ]) {
    const input = [row("proxy", reason), ...rows.slice(1)];
    const view = panel(input, matches);
    assert.deepEqual(statuses(view), ["blocked", "match", "match"]);
    assert.equal(view.canVerify, true);
    assert.match(view.cards[0].conflict, expected);
    assert.ok(view.cards[0].next);
    assert.deepEqual(statuses(panel(input, matches, true)), [
      "blocked",
      "busy",
      "busy",
    ]);
  }
  const protectedRows = rows.map(() => row("protected", "protected"));
  assert.equal(panel(protectedRows).canVerify, false);
  assert.deepEqual(
    statuses(panel(protectedRows, matches)),
    Array(3).fill("blocked"),
  );
});

test("readback failures are distinct; busy hides stale results and locks the action", () => {
  const check = ["mismatch", "unknown", "blocked"];
  const view = panel(rows, check);
  assert.deepEqual(statuses(view), check);
  assert.match(view.cards[0].next, /版本/);
  assert.deepEqual(statuses(panel(rows, matches, true)), Array(3).fill("busy"));
  assert.equal(panel(rows, matches, true).canVerify, false);
  assert.equal(panel(rows, matches, false, true).canVerify, false);
});

test("wrong cardinality cannot shift positive evidence onto another target", () => {
  for (const input of [[], rows.slice(1), [...rows, row("proxy")]]) {
    assert.deepEqual(statuses(panel(input, matches)), Array(3).fill("blocked"));
    assert.equal(panel(input).canVerify, false);
  }
  for (const check of [[], matches.slice(1), [...matches, "match"]]) {
    assert.deepEqual(statuses(panel(rows, check)), Array(3).fill("unknown"));
  }
});

test("unrecognized strings cannot enter the view model or grant replay", () => {
  for (const raw of [
    "SYNTHETIC_PRIVATE_VALUE",
    "__proto__",
    "constructor",
    "toString",
  ]) {
    const view = panel(
      [row(raw), row("empty", raw), row("official")],
      ["match", "match", raw],
    );
    assert.deepEqual(statuses(view), ["blocked", "blocked", "unknown"]);
    assert.ok(!JSON.stringify(view).includes(raw));
  }
});

test("an untrusted declaration cannot be revived by a permissive reason", () => {
  const input = [row("protected"), row("official"), row("inherit")];
  const view = panel(input, matches);
  assert.deepEqual(statuses(view), ["blocked", "blocked", "blocked"]);
  assert.equal(view.canVerify, false);
  assert.match(view.cards[0].conflict, /保护/);
});

import { refreshResult } from "../src/evidence.ts";
test("failure clears old snapshots without obscuring completed writes or claiming a refresh", async () => {
  const fail = async () => {
    throw new Error("sensitive");
  };
  const failed = await refreshResult(fail);
  assert.equal(failed.data, undefined);
  assert.match(failed.warning, /扫描失败/);
  assert.doesNotMatch(JSON.stringify(failed), /sensitive|已重新读取/);
  const report = { matched: false, message: "文件回读未确认。" };
  for (const read of [fail, async () => ({ rev: 1 })]) {
    const result = await refreshResult(read, report);
    assert.match(result.warning, /回读未确认/);
    assert.equal(result.message, "");
  }
  const done = await refreshResult(fail, {
    matched: true,
    message: "已执行撤销。",
  });
  assert.match(done.warning, /已执行撤销.*扫描失败/);
  const ok = await refreshResult(async () => ({ rev: 2 }), {
    matched: true,
    message: "已写入",
  });
  assert.deepEqual(ok, { data: { rev: 2 }, message: "已写入", warning: "" });
});
