import { useText } from "./Language";
const groups = [
  [
    "Python",
    "python",
    "pip",
    "conda",
    "uv",
    "poetry",
    "pipx",
    "pdm",
    "mamba",
    "micromamba",
  ],
  ["JavaScript", "node", "npm", "pnpm", "yarn", "bun", "deno"],
  [
    "编译与依赖",
    "cargo",
    "rustup",
    "go",
    "mvn",
    "gradle",
    "dotnet",
    "nuget",
    "composer",
    "gem",
    "bundle",
    "flutter",
    "dart",
  ],
  ["命令行与 AI", "git", "gh", "curl", "wget", "claude", "codex", "gemini"],
] as const;
export function Terminal({ installed }: { installed: string[] }) {
  const t = useText();
  return (
    <section className="inventory">
      <div className="callout">
        <h3>{t("终端正常，只有 Agent 慢？")}</h3>
        <p>
          {t(
            "在普通 PowerShell 和 Agent 的 PowerShell 子终端，分别从解压目录运行：",
          )}
        </p>
        <code>{".\\fucktun.exe doctor | Out-Host"}</code>
        <p>
          {t(
            "比较两边的代理端口、排除项和源变量。不同就先检查 Agent 的启动方式；相同再检查项目覆盖。",
          )}
        </p>
        <small>{t("只读本次继承的变量，不读配置文件，不联网。")}</small>
      </div>
      <h2>
        {t("开发工具")}{" "}
        <small>
          {t("PATH 中发现 {count} 个", { count: installed.length })}
        </small>
      </h2>
      <p>{t("只检查是否能找到命令，不启动程序，也不改变终端的代理。")}</p>
      {groups.map(([label, ...items]) => (
        <article key={label}>
          <b>
            {label === "Python" || label === "JavaScript" ? label : t(label)}
          </b>
          <div>
            {items.map((command) => (
              <span
                title={
                  installed.includes(command)
                    ? t("在 PATH 中")
                    : t("未在 PATH 中找到")
                }
                className={installed.includes(command) ? "found" : ""}
                key={command}
              >
                {command}
              </span>
            ))}
          </div>
        </article>
      ))}
    </section>
  );
}
