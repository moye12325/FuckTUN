import type { Snapshot, Tool } from "./api";
export type SourceTool = Snapshot["sources"][number]["tool"];
type Id = SourceTool | "git";
export const groups = [
  "全部工具",
  "JavaScript",
  "Python / Conda",
  "Go / JVM",
  ".NET",
  "Rust",
] as const;
export type Group = (typeof groups)[number];
export type Facet = "all" | "found" | "review";
type Capability = {
  name: string;
  group: Group | "Git";
  read: string;
  edit: string | null;
  lab: string | null;
  proof: string;
};
function reader(
  name: string,
  group: Group,
  read: string,
  proof = "合成配置",
): Capability {
  return { name, group, read, edit: null, lab: null, proof };
}
// Product scope, not an assertion that a particular file is safe to change.
export const capabilities: Record<Id, Capability> = {
  git: {
    name: "Git",
    group: "Git",
    read: "HTTPS 域名",
    edit: "域名代理",
    lab: "浅克隆",
    proof: "2.55.0.windows.3 · 取消",
  },
  npm: {
    name: "npm",
    group: "JavaScript",
    read: "默认源与作用域",
    edit: "代理与默认源",
    lab: "冷安装 / 模拟升级",
    proof: "Node 22.22.3 + npm 10.9.8 或 Node 22.23.5 + npm 10.9.9 · 回环",
  },
  pip: {
    name: "pip",
    group: "Python / Conda",
    read: "安装与下载索引",
    edit: "代理与全局索引",
    lab: "Wheel 下载",
    proof: "隔离下载 · 版本未记录",
  },
  conda: {
    name: "Conda",
    group: "Python / Conda",
    read: "渠道与别名",
    edit: "代理与单一 main",
    lab: "索引下载",
    proof: "合成配置",
  },
  cargo: {
    name: "Cargo",
    group: "Rust",
    read: "源替换线索",
    edit: "HTTP 代理",
    lab: null,
    proof: "合成配置",
  },
  yarn: {
    name: "Yarn 2+",
    group: "JavaScript",
    read: "仓库线索",
    edit: "HTTP(S) 代理",
    lab: null,
    proof: "合成配置",
  },
  pnpm: reader(
    "pnpm",
    "JavaScript",
    "分版本源候选",
    "10.30.3 / 11.29.1 / 12.31.0",
  ),
  bun: reader("Bun", "JavaScript", "默认源候选", "1.5.0 · 回环"),
  uv: { ...reader("uv", "Python / Conda", "单一默认索引", "0.12.8 · 显式配置"), edit: "受限默认索引" },
  pdm: reader("PDM", "Python / Conda", "单一公共索引", "2.30.0 · 配置"),
  poetry: reader("Poetry", "Python / Conda", "发布配置提示", "2.5.3 · 配置"),
  go: reader("Go", "Go / JVM", "模块源与回退", "1.27.5 · 配置"),
  mvn: reader("Maven", "Go / JVM", "镜像与代理"),
  gradle: reader("Gradle", "Go / JVM", "JVM 代理线索"),
  nuget: reader("NuGet", ".NET", "共享包源"),
  dotnet: reader(".NET CLI", ".NET", "共享包源", "SDK 10.0.405 · 显式查询"),
  mamba: reader("Mamba", "Python / Conda", "渠道声明"),
  micromamba: reader("Micromamba", "Python / Conda", "渠道声明"),
};
export const toolIds = Object.keys(capabilities) as Id[];
export function isNative(id: SourceTool): id is Exclude<Tool, "git" | "shell"> {
  return id !== "uv" && capabilities[id].edit !== null;
}
export function selectTools(
  data: Snapshot,
  group: Group,
  query: string,
  facet: Facet,
  matrix: boolean,
  focus?: Id,
) {
  const q = query.trim().toLowerCase();
  const review = new Set<Id>();
  if (facet === "review") {
    const protectedRows = (tool: "git" | Exclude<Tool, "git" | "shell">) =>
      data[tool]?.error || data[tool]?.rows?.some((row) => !row.editable);
    if (protectedRows("git")) review.add("git");
    for (const row of data.sources) {
      if (row.review || (isNative(row.tool) && protectedRows(row.tool)))
        review.add(row.tool);
    }
  }
  return toolIds.filter((id) => {
    const item = capabilities[id];
    return (
      (!focus || focus === id) &&
      (matrix || id !== "git") &&
      (group === "全部工具" || item.group === group) &&
      (id.includes(q) || item.name.toLowerCase().includes(q)) &&
      (facet !== "found" || data.installed.includes(id)) &&
      (facet !== "review" || review.has(id))
    );
  });
}
