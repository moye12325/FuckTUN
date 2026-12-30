import { NpmSummary } from "./NpmSummary";
import { npmSummary } from "./npmPreview";
import { useText } from "./Language";
import { useState } from "react";
import {
  Database,
  FlaskConical,
  Route,
  CloudCog,
  Search,
  ListChecks,
} from "lucide-react";
import type { Snapshot } from "./api";
import type { Native } from "./Bench";
import {
  capabilities,
  groups,
  isNative,
  selectTools,
  type Facet,
  type Group,
} from "./capabilities";

function Matrix({
  ids,
  installed,
}: {
  ids: ReturnType<typeof selectTools>;
  installed: string[];
}) {
  const t = useText();
  return (
    <div className="capTable">
      <table aria-label={t("工具能力矩阵")}>
        <thead>
          <tr>
            <th>{t("开发工具")}</th>
            <th>PATH</th>
            <th>{t("读取范围")}</th>
            <th>{t("可修改并撤销")}</th>
            <th>{t("专属测速")}</th>
            <th>{t("开发验证")}</th>
          </tr>
        </thead>
        <tbody>
          {ids.map((id) => {
            const item = capabilities[id];
            return (
              <tr key={id}>
                <th scope="row">{item.name}</th>
                <td>
                  {installed.includes(id) ? (
                    <span className="green">{t("已发现")}</span>
                  ) : (
                    <span className="muted">{t("未发现")}</span>
                  )}
                </td>
                <td>{item.read}</td>
                <td>
                  {item.edit ?? <span className="muted">{t("只读")}</span>}
                </td>
                <td>{item.lab ?? <span className="muted">—</span>}</td>
                <td className="muted">{item.proof}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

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
  lab: (s: string, mode?: "current" | "dual") => void;
  clash: (host: string) => void;
  testing: boolean;
  edit: (
    tool: Native | "uv",
    key: "registry" | "mirror-bypass" | "public-source",
  ) => void;
}) {
  const t = useText();
  const [group, setGroup] = useState<Group>("全部工具");
  const [matrix, showMatrix] = useState(false);
  const [facet, setFacet] = useState<Facet>("all");
  const [query, setQuery] = useState("");
  const ids = selectTools(data, group, query, facet, matrix);
  const rows = data.sources.filter(({ tool }) => ids.includes(tool));
  return (
    <div className="sourceHub">
      <div className="band">
        <div>
          <h2>
            {matrix ? <ListChecks /> : <Database />}
            {matrix ? t("工具能力矩阵") : t("软件源与网络路径")}
          </h2>
          <p>
            {matrix
              ? t(
                  "列出本版支持上限，并非当前配置都可写。开发验证不代表本机版本或实际出站。",
                )
              : t(
                  "只读识别用户文件与本进程环境。项目、全局配置、其他终端和命令参数可能改变结果。",
                )}
          </p>
        </div>
        <button onClick={() => showMatrix(!matrix)}>
          {matrix ? <Database /> : <ListChecks />}
          {matrix ? t("返回软件源") : t("工具能力")}
        </button>
      </div>
      <div className="hubFilters">
        <div
          className="tabs hubGroups"
          role="group"
          aria-label={t("按工具生态筛选")}
        >
          {groups.map((name) => (
            <button
              type="button"
              key={name}
              aria-pressed={group === name}
              className={group === name ? "active" : ""}
              onClick={() => setGroup(name)}
            >
              {name === "全部工具" ? t(name) : name}
            </button>
          ))}
        </div>
        <label className="search">
          <Search aria-hidden="true" />
          <input
            type="search"
            value={query}
            aria-label={t("搜索工具")}
            placeholder={t("搜索工具")}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div className="hubFacets">
        <div className="tabs" role="group" aria-label={t("按识别结果筛选")}>
          {(
            [
              ["all", t("不限状态")],
              ["found", t("PATH 已发现")],
              ["review", t("需复核")],
            ] as const
          ).map(([id, title]) => (
            <button
              key={id}
              aria-pressed={facet === id}
              className={facet === id ? "active" : ""}
              onClick={() => setFacet(id)}
            >
              {title}
            </button>
          ))}
        </div>
        <small role="status">
          {t("{count} 个工具", { count: ids.length })}
        </small>
      </div>
      {facet === "review" && (
        <p>
          {t(
            "筛选受保护、覆盖待核对或有镜像绕行提示的工具，保留相关配置供对照。未列出不代表已生效。",
          )}
        </p>
      )}
      {!ids.length ? (
        <div className="hubEmpty">
          <p>{t("没有匹配的工具")}</p>
          <button
            onClick={() => {
              setQuery("");
              setGroup("全部工具");
              setFacet("all");
            }}
          >
            {t("清除筛选")}
          </button>
        </div>
      ) : matrix ? (
        <Matrix ids={ids} installed={data.installed} />
      ) : (
        <div className="hubList">
          {rows.map((row, i) => {
            const { tool, endpoint } = row;
            const javascript = tool === "pnpm" || tool === "bun";
            if (!isNative(tool)) {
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
                      {capabilities[tool].name} <small>{row.purpose}</small>
                    </h2>
                    <small className={row.review ? "warn" : ""}>
                      {row.layer}
                    </small>
                  </div>
                  <div className={endpoint ? "hubUrl" : "hubUrl muted"}>
                    {endpoint ??
                      (tool === "gradle"
                        ? t("未扫描项目仓库")
                        : t("未确认单一公共地址"))}
                  </div>
                  <p className={differs ? "warn" : ""}>
                    {differs && t("与 npm 默认源不同。")}
                    {row.note}
                  </p>
                  {row.route && (
                    <div className="hubEvidence">
                      <Route size={15} aria-hidden="true" />
                      <span>{row.route}</span>
                    </div>
                  )}
                  <small>
                    {!(tool === "uv" && row.switchable) && t("只读 ·")}{" "}
                    {data.installed.includes(tool)
                      ? t("PATH 中已发现")
                      : t("PATH 中未发现")}{" "}
                    {t("· 未核实本机版本和实际路径")}
                  </small>
                  {tool === "uv" && row.switchable && (
                    <div className="controls">
                      <button
                        disabled={testing}
                        onClick={() => edit("uv", "public-source")}
                      >
                        {t("切换 uv 默认索引")}
                      </button>
                    </div>
                  )}
                </section>
              );
            }
            const canTest = !!capabilities[tool].lab;
            const host = endpoint && new URL(endpoint).hostname;
            return (
              <section key={i} className="hubItem">
                <div className="hubTop">
                  <h2>
                    {capabilities[tool].name} <small>{row.purpose}</small>
                  </h2>
                  <small className={row.review ? "warn" : ""}>
                    {row.layer}
                  </small>
                </div>
                <div className={endpoint ? "hubUrl" : "hubUrl muted"}>
                  {endpoint ?? t("未确认单一公共地址")}
                </div>
                {tool === "npm" && (
                  <NpmSummary insight={npmSummary(data.sources, data.npm)} />
                )}
                {(tool !== "npm" ||
                  !row.lab_registry ||
                  !row.switchable ||
                  (!row.bypass &&
                    data.npm.rows.some((r) => r.key === "noproxy"))) && (
                  <p className={row.bypass ? "warn" : ""}>{row.note}</p>
                )}
                {data[tool].rows.length > 0 && (
                  <small>
                    {t("用户代理相关项：")}
                    {data[tool].rows.map((r) => r.key).join(t("、"))}{" "}
                    {t("· 未核实实际路径")}
                  </small>
                )}
                {data[tool].error && <small>{data[tool].error}</small>}
                <div className="hubButtons">
                  <button onClick={() => settings(tool)}>
                    <Route />
                    {t("代理规则")}
                  </button>
                  {tool === "npm" && row.lab_registry && (
                    <button
                      disabled={testing}
                      onClick={() => lab("claude", "current")}
                    >
                      <FlaskConical />
                      {t("保持当前源测速")}
                    </button>
                  )}
                  {canTest && (endpoint || row.purpose === "defaults") && (
                    <button
                      disabled={testing}
                      onClick={() =>
                        tool === "npm" ? lab("claude", "dual") : lab(tool)
                      }
                    >
                      <FlaskConical />
                      {tool === "npm" ? t("双源实验") : t("官方基准")}
                    </button>
                  )}
                  {host && (
                    <button
                      className="plain"
                      disabled={!!data.clash.error}
                      onClick={() => clash(host)}
                    >
                      <CloudCog />
                      {t("Clash 规则")}
                    </button>
                  )}
                  {row.bypass && (
                    <button
                      disabled={testing}
                      className="primary"
                      onClick={() => edit(tool, "mirror-bypass")}
                    >
                      {t("追加镜像直连")}
                    </button>
                  )}
                  {row.switchable && (
                    <button
                      disabled={testing}
                      onClick={() =>
                        edit(
                          tool,
                          tool === "npm" ? "registry" : "public-source",
                        )
                      }
                    >
                      {tool === "pip"
                        ? t("切换全局索引")
                        : tool === "conda"
                          ? t("切换 main 渠道")
                          : t("切换默认源")}
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
      <p>
        {matrix
          ? t(
              "“—”表示无专属测速；仅本次运行可撤销。合成配置仅验证样例文件，PATH 中未发现不代表未安装。",
            )
          : t(
              "源地址不等于全部下载域名。内置实验只使用公开预设，不复现项目访问，也不验证 Clash 最终出站。",
            )}
      </p>
    </div>
  );
}
