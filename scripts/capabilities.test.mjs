import test from "node:test";
import assert from "node:assert/strict";
import { capabilities, toolIds, selectTools } from "../src/capabilities.ts";

const evidence = {
  installed: ["node", "pnpm", "dotnet", "git"],
  sources: [
    { tool: "pnpm", layer: "其他层", review: true },
    { tool: "pnpm", layer: "共享 .npmrc" },
    { tool: "dotnet", layer: "用户文件" },
    { tool: "npm", layer: "用户文件", review: true, bypass: true },
    { tool: "nuget", layer: "未发现声明" },
    { tool: "pip", layer: "已保护", review: true },
  ],
  git: { error: "" },
};
test("catalog separates seven writers and four lab targets from shared readers", () => {
  assert.equal(toolIds.length, 18);
  assert.deepEqual(toolIds.filter((id) => capabilities[id].edit).sort(), [
    "cargo",
    "conda",
    "git",
    "npm",
    "pip",
    "uv",
    "yarn",
  ]);
  assert.deepEqual(toolIds.filter((id) => capabilities[id].lab).sort(), [
    "conda",
    "git",
    "npm",
    "pip",
  ]);
  assert.match(capabilities.conda.lab, /索引/);
  assert.match(capabilities.poetry.read, /发布/);
  assert.deepEqual(selectTools(evidence, "全部工具", "", "all", true), toolIds);
  assert.ok(
    !selectTools(evidence, "全部工具", "", "all", false).includes("git"),
  );
});
test("discovery never infers a companion, shared config or test status", () => {
  assert.deepEqual(selectTools(evidence, ".NET", "", "found", true), [
    "dotnet",
  ]);
  assert.deepEqual(selectTools(evidence, ".NET", " NuGeT ", "all", false), [
    "nuget",
  ]);
  assert.deepEqual(selectTools(evidence, "全部工具", "dotnet", "all", true), [
    "dotnet",
  ]);
  assert.deepEqual(selectTools(evidence, "全部工具", "MAVEN", "all", true), [
    "mvn",
  ]);
  assert.deepEqual(
    selectTools(evidence, "全部工具", "micromamba", "all", true),
    ["micromamba"],
  );
  assert.deepEqual(selectTools(evidence, "JavaScript", "npm", "found", false), [
    "pnpm",
  ]);
});
test("review filter aggregates duplicate declarations without labelling absent CLI as an error", () => {
  assert.deepEqual(
    selectTools(evidence, "全部工具", "", "review", false).sort(),
    ["npm", "pip", "pnpm"],
  );
  assert.deepEqual(
    selectTools(
      { ...evidence, git: { error: "unknown" } },
      "全部工具",
      "git",
      "review",
      true,
    ),
    ["git"],
  );
});
test("protected proxy rows require review even with a public source", () => {
  const tools = ["git", "pip", "cargo", "yarn"];
  const data = {
    ...evidence,
    sources: tools.slice(1).map((tool) => ({ tool, review: false })),
    ...Object.fromEntries(
      tools.map((tool) => [
        tool,
        { error: "", rows: [{ editable: true }, { editable: false }] },
      ]),
    ),
  };
  assert.deepEqual(selectTools(data, "全部工具", "", "review", true), tools);
});
test("individual discovery and the proof column retain version boundaries", () => {
  assert.deepEqual(
    selectTools(
      { ...evidence, installed: ["micromamba"] },
      "Python / Conda",
      "",
      "found",
      true,
    ),
    ["micromamba"],
  );
  assert.match(capabilities.pnpm.proof, /10\.30\.3.*11\.29\.1.*12\.31\.0/);
  assert.match(capabilities.dotnet.proof, /显式/);
});

test("npm capability discloses both experiments and verified runtime", () => {
  assert.match(capabilities.npm.lab, /冷安装.*升级/);
  assert.match(capabilities.npm.proof, /22\.22\.3.*10\.9\.8/);
});

import { publicRouteRequest } from "../src/terminalHub.ts";
test("uv uses only the fixed index toggle and pnpm stays read-only", () => {
  assert.equal(publicRouteRequest("uv", "public-source", null), true);
  assert.equal(publicRouteRequest("uv", "registry", null), false);
  assert.equal(
    publicRouteRequest("uv", "public-source", "http://127.0.0.1:7897"),
    false,
  );
  assert.equal(publicRouteRequest("pnpm", "public-source", null), false);
  assert.equal(capabilities.pnpm.edit, null);
});
test("home npm focus excludes pnpm without changing normal search", () => {
  assert.deepEqual(selectTools(evidence, "全部工具", "", "all", false, "npm"), [
    "npm",
  ]);
  assert.ok(
    selectTools(evidence, "全部工具", "npm", "all", false).includes("pnpm"),
  );
});
