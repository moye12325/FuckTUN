import test from "node:test";
import assert from "node:assert/strict";
import { directRequest } from "../src/routeBook.ts";
import { english, textFor } from "../src/i18n.ts";

const book = { count: 2, saved: 1, imported: true, blocked: false };
test("anonymous direct requests are bound to one snapshot and one destination", () => {
  for (const key of ["git"]) {
    assert.deepEqual(directRequest(book, 42, key, "2"), {
      tool: "routes",
      rev: 42,
      key,
      value: "2",
    });
    for (const id of [
      "",
      "0",
      "01",
      "3",
      "private.invalid",
      "1,2",
      "1\n",
      null,
    ]) {
      assert.equal(directRequest(book, 42, key, id), null);
    }
  }
  for (const key of [
    "clash", "gitbash", "pwsh", "powershell",
    "cmd",
    "npm",
    "custom.invalid",
    "clear",
    "save",
  ]) {
    assert.equal(directRequest(book, 42, key, "1"), null);
  }
  assert.equal(directRequest({ ...book, blocked: true }, 42, "git", "1"), null);
});

test("saving a draft and clearing a stored list are separate from tool writes", () => {
  const saved = { ...book, imported: false };
  assert.deepEqual(directRequest(book, 7, "save", null), {
    tool: "routes",
    rev: 7,
    key: "save",
    value: null,
  });
  assert.deepEqual(directRequest(saved, 8, "clear", null), {
    tool: "routes",
    rev: 8,
    key: "clear",
    value: null,
  });
  assert.equal(directRequest(saved, 7, "save", null), null);
  assert.equal(directRequest(book, 7, "clear", null), null);
  assert.equal(directRequest({ ...saved, saved: 0 }, 8, "clear", null), null);
  for (const label of [
    "自定义直连清单",
    "保存直连清单",
    "清空本地清单",
    "放弃导入",
    "导入 .txt",
  ]) {
    assert.ok(english[label]);
    assert.equal(textFor("zh-CN")(label), label);
  }
});
