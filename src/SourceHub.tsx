import { useState } from "react";
import { Database, FlaskConical, Route, CloudCog } from "lucide-react";
import type { Snapshot } from "./api";
import type { Native } from "./Bench";
const groups = {
  全部工具: [],
  JavaScript: ["npm", "pnpm", "bun", "yarn"],
  "Python / Conda": ["pip", "conda", "uv", "pdm", "poetry"],
  "Go / JVM": ["go", "mvn", "gradle"],
  Rust: ["cargo"],
} satisfies Record<string, Snapshot["sources"][number]["tool"][]>;

export function SourceHub({
  data,
  settings,
  lab,
  clash,
  edit,
  testing,
}: {
  data: Snapshot;
  settings: (t: Native) => void;
  lab: (s: string) => void;
  clash: (host: string) => void;
  testing: boolean;
  edit: (
    tool: Native,
    key: "registry" | "mirror-bypass" | "public-source",
  ) => void;
}) {
  const [group, setGroup] = useState("全部工具");
  const members: string[] = groups[group as keyof typeof groups];
  const rows = data.sources.filter(
    ({ tool }) => !members.length || members.includes(tool),
  );
  return (
    <div className="sourceHub">
      <div className="band">
        <div>
          <h2>
            <Database />
            软件源与网络路径
          </h2>
          <p>
            只读识别用户文件与本进程环境。项目、全局配置、其他终端和命令参数可能改变结果。
          </p>
        </div>
      </div>
      <div className="tabs hubGroups" role="group" aria-label="按工具生态筛选">
        {Object.keys(groups).map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={group === name}
            className={group === name ? "active" : ""}
            onClick={() => setGroup(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="hubList">
        {rows.map((row, i) => {
          const { tool, endpoint } = row;
          const javascript = tool === "pnpm" || tool === "bun";
          if (
            javascript ||
            tool === "uv" ||
            tool === "pdm" ||
            tool === "poetry" ||
            tool === "go" ||
            tool === "mvn" ||
            tool === "gradle"
          ) {
            const npm = data.sources.find((item) => item.tool === "npm");
            const differs =
              javascript &&
              endpoint &&
              npm?.endpoint &&
              endpoint !== npm.endpoint;
            return (
              <section key={i} className="hubItem">
                <div className="hubTop">
                  <h2>
                    {
                      {
                        pnpm: "pnpm",
                        bun: "Bun",
                        uv: "uv",
                        pdm: "PDM",
                        poetry: "Poetry",
                        go: "Go",
                        mvn: "Maven",
                        gradle: "Gradle",
                      }[tool]
                    }{" "}
                    <small>{row.purpose}</small>
                  </h2>
                  <small>{row.layer}</small>
                </div>
                <div className={endpoint ? "hubUrl" : "hubUrl muted"}>
                  {endpoint ??
                    (tool === "gradle"
                      ? "未扫描项目仓库"
                      : "未确认单一公共地址")}
                </div>
                <p className={differs ? "warn" : ""}>
                  {differs && "与 npm 默认源不同。"}
                  {row.note}
                </p>
                {row.route && (
                  <div className="hubEvidence">
                    <Route size={15} aria-hidden="true" />
                    <span>{row.route}</span>
                  </div>
                )}
                <small>
                  只读 ·{" "}
                  {data.installed.includes(tool)
                    ? "PATH 中已发现"
                    : "PATH 中未发现"}{" "}
                  · 未核实本机版本和实际路径
                </small>
              </section>
            );
          }
          const canTest = tool !== "cargo" && tool !== "yarn";
          const host = endpoint && new URL(endpoint).hostname;
          return (
            <section key={i} className="hubItem">
              <div className="hubTop">
                <h2>
                  {
                    {
                      conda: "Conda",
                      cargo: "Cargo",
                      yarn: "Yarn",
                      pip: "pip",
                      npm: "npm",
                    }[tool]
                  }{" "}
                  <small>{row.purpose}</small>
                </h2>
                <small>{row.layer}</small>
              </div>
              <div className={endpoint ? "hubUrl" : "hubUrl muted"}>
                {endpoint ?? "未确认单一公共地址"}
              </div>
              <p className={row.bypass ? "warn" : ""}>{row.note}</p>
              {data[tool].rows.length > 0 && (
                <small>
                  用户代理相关项：{data[tool].rows.map((r) => r.key).join("、")}{" "}
                  · 未核实实际路径
                </small>
              )}
              {data[tool].error && <small>{data[tool].error}</small>}
              <div className="hubButtons">
                <button onClick={() => settings(tool)}>
                  <Route />
                  代理规则
                </button>
                {canTest && (endpoint || row.purpose === "defaults") && (
                  <button
                    disabled={testing}
                    onClick={() => lab(tool === "npm" ? "claude" : tool)}
                  >
                    <FlaskConical />
                    {tool === "npm" ? "双源实验" : "官方基准"}
                  </button>
                )}
                {host && (
                  <button
                    className="plain"
                    disabled={!!data.clash.error}
                    onClick={() => clash(host)}
                  >
                    <CloudCog />
                    Clash 规则
                  </button>
                )}
                {row.bypass && (
                  <button
                    disabled={testing}
                    className="primary"
                    onClick={() => edit(tool, "mirror-bypass")}
                  >
                    追加镜像直连
                  </button>
                )}
                {row.switchable && (
                  <button
                    disabled={testing}
                    onClick={() =>
                      edit(tool, tool === "npm" ? "registry" : "public-source")
                    }
                  >
                    {tool === "pip"
                      ? "切换全局索引"
                      : tool === "conda"
                        ? "切换 main 渠道"
                        : "切换默认源"}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>
      <p>
        源地址不等于全部下载域名。内置实验只使用公开预设，不复现项目访问，也不验证
        Clash 最终出站。
      </p>
    </div>
  );
}
