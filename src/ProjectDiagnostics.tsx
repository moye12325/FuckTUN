import { useState } from "react";
import { FolderSearch, Layers, ShieldCheck } from "lucide-react";
import { useText } from "./Language";
import { api } from "./api";
import {
  compare,
  npmInsight,
  openProject,
  type ProjectState,
  type ProjectReport,
  type Scenario,
} from "./project";
import "./project.css";
import { GitProject } from "./GitProject";
import { NpmSummary } from "./NpmSummary";

const errors = {
  root: "请选择本机固定磁盘上的独立目录，避免链接和用户主目录。",
  manifest:
    "未识别普通 Git 工作树或独立 npm 项目。请检查目录、权限和 64 KiB 限制。",
  workspace: "暂不支持工作区，请选择独立项目。",
  picker: "无法打开目录选择器，请在 Windows 桌面应用中重试。",
} as const;
const registry = {
  official: "npm 官方源",
  mirror: "npmmirror 镜像源",
  none: "未声明",
  unknown: "未知",
} as const;
const origin = {
  user: "用户层",
  project: "项目层",
  none: "未声明",
  unknown: "未知",
} as const;
const status = {
  protected: "受保护或格式不支持",
  unreadable: "文件不可安全读取",
  redirected: "用户配置已重定向，未读取。",
} as const;
const keys = [
  ["proxy", "proxy"],
  ["httpsProxy", "https-proxy"],
  ["bypass", "noproxy"],
] as const;

function Installation({
  global = false,
  result,
}: {
  global?: boolean;
  result?: Scenario;
}) {
  const t = useText();
  return (
    <section>
      <small>{t(global ? "全局安装" : "项目安装")}</small>
      <h2>
        <code>{global ? "npm install -g" : "npm install"}</code>
      </h2>
      <p>
        {t(
          global
            ? "跳过项目 .npmrc，仍读取用户配置。"
            : "项目设置优先，缺少的键再看用户配置。",
        )}
      </p>
      {result ? (
        <>
          <div className="registryChoice">
            <b
              className={
                result.source === "unknown"
                  ? "warn"
                  : result.source === "none"
                    ? "muted"
                    : "green"
              }
            >
              {t(registry[result.registry])}
            </b>
            {(result.source === "user" || result.source === "project") && (
              <small>{t(origin[result.source])}</small>
            )}
          </div>
          <dl>
            {keys.map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{t(origin[result[key]])}</dd>
              </div>
            ))}
          </dl>
          <NpmSummary insight={npmInsight(result)} />
        </>
      ) : (
        <div className="muted">{t("待读取")}</div>
      )}
    </section>
  );
}
function Sources({ report }: { report: ProjectReport }) {
  const t = useText();
  return (
    <section className="projectSources">
      <h2>
        <Layers />
        {t("配置来源")}
      </h2>
      <table>
        <thead>
          <tr>
            <th>.npmrc</th>
            <th>registry</th>
            {keys.map(([key, label]) => (
              <th key={key}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(["project", "user"] as const).map((name) => {
            const layer = report[name];
            return (
              <tr key={name}>
                <th scope="row">{t(origin[name])}</th>
                {layer.status === "ok" ? (
                  <>
                    <td>{t(registry[layer.registry])}</td>
                    {keys.map(([key]) => (
                      <td key={key}>{t(layer[key] ? "已声明" : "未声明")}</td>
                    ))}
                  </>
                ) : (
                  <td className="warn" colSpan={4}>
                    {t(status[layer.status])}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {report.environment.overrideConfig && (
        <p className="warn">{t("检测到 npm_config_*，文件优先级无法确认。")}</p>
      )}
      {report.environment.route && (
        <p className="warn">
          {t("本进程存在代理或排除变量，无法确认代理路径。")}
        </p>
      )}
    </section>
  );
}
export function ProjectDiagnostics() {
  const t = useText();
  const [{ busy, failure, report }, setState] = useState<ProjectState>({});
  const result = report && !report.npmUnavailable ? compare(report) : undefined;
  const changed =
    result &&
    result.local.source === "project" &&
    result.global.source === "user" &&
    result.local.registry !== result.global.registry;
  return (
    <div className="projectView">
      <div className="band">
        <div>
          <h2>
            <FolderSearch />
            {t("项目会覆盖用户设置吗？")}
          </h2>
          <p>
            {t(
              "选择普通 Git 工作树或独立 npm 项目根目录。只读，不运行项目命令。",
            )}
          </p>
        </div>
        <div className="actions">
          <button
            className="primary"
            disabled={busy}
            onClick={() => openProject(api.chooseProject, setState)}
          >
            {t(report ? "重新选择并扫描" : "选择项目")}
          </button>
          {report && (
            <button onClick={() => setState({})}>{t("清除结果")}</button>
          )}
        </div>
      </div>
      {failure && (
        <p role="alert" className="warn">
          {t(errors[failure])}
        </p>
      )}
      <div aria-live="polite" aria-busy={!!busy}>
        {report?.git && <GitProject git={report.git} />}
        {report && !report.git && (
          <p className="muted">
            {t("未识别可读取的普通 Git 工作树，不能排除 Git 覆盖。")}
          </p>
        )}
        {report?.npmUnavailable ? (
          <p>
            {t("未读取 npm 层：缺少支持的独立 package.json 或项目属于工作区。")}
          </p>
        ) : (
          <>
            <div className="projectPair">
              <Installation result={result?.local} />
              <Installation global result={result?.global} />
            </div>
            {changed && (
              <p className="blue">
                {t(
                  result.local.httpsProxy === "user" ||
                    result.local.proxy === "user"
                    ? "项目换了源，但仍继承用户层的代理设置。镜像不等于直连。"
                    : "项目覆盖了用户源。两种命令使用不同的配置层，这本身不是冲突。",
                )}
              </p>
            )}
            {report && <Sources report={report} />}
          </>
        )}
      </div>
      {!report?.npmUnavailable && (
        <div className="projectScope">
          <ShieldCheck />
          <div>
            <b>{t("npm 10 · 手动快照")}</b>
            <p>
              {t(
                "仅比较默认源与代理声明。未读 global 文件，不判断实际出站。本进程不代表其他终端。",
              )}
            </p>
            <p>
              {t("不支持工作区、作用域包或锁文件地址。配置变动后请重新选择。")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
