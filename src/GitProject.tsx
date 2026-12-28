import { GitBranch } from "lucide-react";
import { useText } from "./Language";
import { gitInsight, type GitReport } from "./project";
const rule = {
  none: "未声明",
  empty: "显式清空代理",
  local: "本地代理声明",
  unknown: "未知",
} as const;
const explanation = {
  ssh: "origin 声明为 SSH，不套用 HTTPS 规则。",
  unknown: "远程地址或配置无法安全判定。请在本机核对引用、改写及认证。",
  environment: "检测到环境覆盖线索，无法判断最终设置。",
  unconfigured: "这两层未声明代理，不代表直连。",
  userOnly: "项目层未声明该目标或通用代理。请核对其他配置层。",
  projectOnly: "项目单独声明了代理规则，其他仓库可能不同。",
  mixedScopes: "通用和站点规则范围不同，不能只按文件顺序判断。",
  different: "两层同范围声明不同，请核对项目是否有意覆盖用户设置。",
  both: "两层都有同类声明，具体地址和实际路径未比对。",
} as const;
export function GitProject({ git }: { git: GitReport }) {
  const t = useText();
  const { origin } = git;
  const host =
    origin === "github" ? "GitHub" : origin === "gitlab" ? "GitLab" : null;
  return (
    <section className="projectSources gitProject">
      <h2>
        <GitBranch />
        Git · origin{host ? ` / ${host} HTTPS` : ""}
      </h2>
      {host && (origin === "github" || origin === "gitlab") && (
        <table>
          <thead>
            <tr>
              <th>{t("配置来源")}</th>
              <th>{host} HTTPS</th>
              <th>http.proxy</th>
            </tr>
          </thead>
          <tbody>
            {(["user", "project"] as const).map((layer) => (
              <tr key={layer}>
                <th scope="row">
                  {layer === "user" ? ".gitconfig" : ".git/config"}
                </th>
                <td>{t(rule[git[layer][origin]])}</td>
                <td>{t(rule[git[layer].general])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="blue">{t(explanation[gitInsight(git)])}</p>
      <p>
        {t(
          "只看现有仓库的 fetch 声明，不代表新 clone。未读系统、XDG 或命令行设置。",
        )}
      </p>
    </section>
  );
}
