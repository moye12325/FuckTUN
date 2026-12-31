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
