import test from "node:test";
import assert from "node:assert/strict";
import { english, textFor, readLanguage, saveLanguage } from "../src/i18n.ts";

test("only an explicit supported language overrides Simplified Chinese", () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  for (const invalid of [null, "", "EN", "fr", "constructor", "zh-TW"]) {
    assert.equal(readLanguage({ getItem: () => invalid }), "zh-CN");
  }
  assert.equal(readLanguage(storage), "zh-CN");
  assert.equal(values.size, 0);
  for (const language of ["en", "zh-CN"]) {
    saveLanguage(language, storage);
    assert.equal(readLanguage(storage), language);
    assert.deepEqual([...values], [["fucktun.ui.language", language]]);
  }
});

test("blocked storage never exposes an exception or prevents in-memory translation", () => {
  const deny = () => {
    throw new Error("private storage error");
  };
  const storage = { getItem: deny, setItem: deny };
  assert.equal(readLanguage(storage), "zh-CN");
  assert.doesNotThrow(() => saveLanguage("en", storage));
  assert.equal(textFor("en")("代理规则"), "Proxy rules");
});

test("both languages cover navigation, Git preview, approval and undo distinctly", () => {
  const zh = textFor("zh-CN"),
    en = textFor("en");
  for (const key of [
    "代理规则",
    "软件源中心",
    "网络实验室",
    "临时终端",
    "Clash 联动",
    "配置检查",
    "变更记录",
    "项目诊断",
    "选择项目",
    "清除结果",
    "重新扫描",
    "添加规则",
    "编辑",
    "精确域名",
    "使用本地代理",
    "禁用 Git 代理（空值）",
    "继承 · 移除此项",
    "预览变更",
    "确认写入",
    "返回编辑",
    "取消",
    "确认撤销",
    "保持当前源测速",
  ]) {
    assert.equal(zh(key), key);
    assert.match(en(key), /[a-z]/i);
  }
  assert.equal(en("预览变更"), "Preview changes");
  assert.equal(en("确认写入"), "Confirm write");
  assert.equal(en("确认撤销"), "Confirm undo");
});

test("templates keep the same fields and never translate or re-parse inserted values", () => {
  const fields = (s) => (s.match(/\{\w+\}/g) ?? []).sort();
  for (const [key, translation] of Object.entries(english)) {
    assert.ok(translation.trim(), key);
    assert.doesNotMatch(translation, /\p{Script=Han}/u, key);
    assert.deepEqual(fields(key), fields(translation), key);
  }
  const tool = "取消 $& {tool} <test>";
  assert.equal(textFor("en")("配置 {tool}", { tool }), `Configure ${tool}`);
  assert.equal(textFor("zh-CN")("配置 {tool}", { tool }), `配置 ${tool}`);
});

test("write conflicts remain actionable but arbitrary exceptions stay hidden", async () => {
  const { editorFailure } = await import("../src/i18n.ts");
  const en = textFor("en");
  assert.equal(
    editorFailure("来源已变化，请重新扫描", true),
    "来源已变化，请重新扫描",
  );
  for (const e of [
    new Error("private"),
    "来源已变化，请重新扫描 private",
    "constructor",
    {
      toString() {
        throw Error("private");
      },
    },
  ]) {
    assert.match(en(editorFailure(e, true)), /Write not confirmed/);
    assert.match(en(editorFailure(e, false)), /Preview unavailable/);
  }
});

test("guided steps are accessible in both languages", () => {
  for (const key of [
    "网络概览",
    "设置 GitHub 代理",
    "预览修改",
    "应用并检查",
    "撤销本次修改",
    "网络测速",
    "首页",
    "网络诊断",
    "设置",
  ])
    assert.match(textFor("en")(key) ?? "", /[a-z]/i);
});
