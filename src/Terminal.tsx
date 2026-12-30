import type { Message } from "./i18n";
import { useText } from "./Language";
import { useState } from "react";
import { DirectPresets } from "./DirectPresets";
import { api } from "./api";
import { shellPayload } from "./terminalHub";
import { SquareTerminal, ArrowUpRight } from "lucide-react";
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
export function Terminal({
  testing,
  installed,
  port,
  setPort,
}: {
  testing: boolean;
  installed: string[];
  port: string;
  setPort: (value: string) => void;
}) {
  const t = useText();
  const [presets, select] = useState<string[]>([]);
  const request = shellPayload(port, presets);
  const [msg, notify] = useState<Message>();
  return (
    <>
      <div className="band">
        <div>
          <h2>
            <SquareTerminal />
            {t("独立 PowerShell")}
          </h2>
          <p>{t("只影响新窗口及其子进程，不写 Windows 环境变量。")}</p>
        </div>
        <div className="address">
          <span>127.0.0.1 :</span>
          <input
            aria-label={t("临时代理端口")}
            disabled={testing}
            maxLength={5}
            value={port}
            onChange={(e) => setPort(e.target.value)}
          />
        </div>
      </div>
      <section>
        <h2>{t("本次会话")}</h2>
        <p>
          {t(
            "设置 HTTP_PROXY、HTTPS_PROXY、ALL_PROXY。所选例外仅追加到新窗口的 NO_PROXY。",
          )}
        </p>
        <DirectPresets selected={presets} onChange={select} />
        <div className="controls">
          <button
            className="primary"
            disabled={testing || !request}
            onClick={async () => {
              try {
                if (!request) return;
                await api.terminal(request);
                notify("已请求打开 PowerShell。请在新窗口中运行开发命令。");
              } catch {
                notify("无法打开 PowerShell，请检查端口与绕过地址。");
              }
            }}
          >
            {t("打开代理终端")}
            <ArrowUpRight />
          </button>
        </div>
        {msg && <p role="status">{t(msg)}</p>}
        <small>
          {t(
            "例如 uv sync、go mod download。原生配置可能优先；已运行的 IDE、容器、后台服务不受影响。关闭窗口前请结束子进程。",
          )}
        </small>
      </section>
      <section className="inventory">
        <h2>
          {t("开发工具")}{" "}
          <small>
            {t("PATH 中发现 {count} 个", { count: installed.length })}
          </small>
        </h2>
        <p>
          {t(
            "亮色仅表示找到了命令，不代表工具支持代理变量或已通过测速。其他读取环境变量的命令也可以在新窗口中使用。",
          )}
        </p>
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
    </>
  );
}
