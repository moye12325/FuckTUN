import { useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  ShieldCheck,
  Terminal as TerminalIcon,
} from "lucide-react";
import { validPort, type ProbeRow, type ShellEntry, type Snapshot } from "./api";
import { gitSetting } from "./guidance";
import { useText } from "./Language";
import type { Translate } from "./i18n";
import { QuickProbe } from "./QuickProbe";
import {
  DEFAULT_DIRECT_DOMAINS,
  npmMismatch,
  shellPayload,
} from "./terminalHub";

const icons = {
  GitHub: new URL("./art/GitHub.svg", import.meta.url).href,
  GitLab: new URL("./art/GitLab.svg", import.meta.url).href,
  npm: new URL("./art/npm.svg", import.meta.url).href,
  pip: new URL("./art/pip.svg", import.meta.url).href,
  Conda: new URL("./art/Conda.svg", import.meta.url).href,
};

export function Target({
  name,
  detail,
}: {
  name: keyof typeof icons;
  detail: string;
}) {
  return (
    <div className="ft-target">
      <img src={icons[name]} alt="" />
      <b>{name}</b>
      <small>{detail}</small>
    </div>
  );
}

export function describe(t: Translate, setting: ReturnType<typeof gitSetting>) {
  switch (setting.kind) {
    case "direct":
      return t("显式禁用代理");
    case "unset":
      return t("未设置 · 继承");
    case "inherited":
      return t("继承通用规则");
    case "loopback":
      return setting.value;
    default:
      return t("需手动核对");
  }
}

export function Overview({
  data,
  port,
  setPort,
  probeRows,
  probing,
  probeError,
  onProbe,
  onManageShell,
  nav,
  settings,
}: {
  data: Snapshot;
  port: string;
  setPort: (value: string) => void;
  probeRows: ProbeRow[];
  probing: boolean;
  probeError: string;
  onProbe: () => void;
  onManageShell: (shell: ShellEntry, value: string | null) => void;
  nav: (page: "guide" | "sources" | "project" | "session" | "rules") => void;
  settings: (tool: "git" | "npm" | "pip" | "conda") => void;
}) {
  const t = useText();
  const [directList, setDirectList] = useState(DEFAULT_DIRECT_DOMAINS);
  const portOk = validPort(port);
  const npm = data.evidence.length === 3 ? data.evidence[2] : undefined;
  const source =
    npm?.declared === "official"
      ? "npmjs"
      : npm?.declared === "mirror"
        ? "npmmirror"
        : t("默认源待核对");
  const npmState = npmMismatch(data);
  const packageSetting = (tool: "npm" | "pip" | "conda") => {
    if (tool === "npm") {
      if (npmState === "official_no_proxy") return t("官方源未走代理");
      if (npmState === "mirror_via_proxy") return t("镜像可能绕代理");
    }
    const { rows, error } = data[tool];
    if (error || rows.some((r) => !r.editable)) return t("需手动核对");
    return rows.some((r) => r.key !== "noproxy" && r.value)
      ? t("有代理声明")
      : t("未见代理声明");
  };
  const entries = [
    [
      "GitHub",
      "HTTPS",
      describe(t, gitSetting(data, "github.com")),
      () => nav("guide"),
      "",
    ],
    [
      "GitLab",
      "HTTPS",
      describe(t, gitSetting(data, "gitlab.com")),
      () => settings("git"),
      "",
    ],
    [
      "npm",
      source,
      packageSetting("npm"),
      () => nav("sources"),
      npmState === "official_no_proxy" || npmState === "mirror_via_proxy"
        ? "warn"
        : "",
    ],
    ["pip", "Python", packageSetting("pip"), () => settings("pip"), ""],
    ["Conda", "", packageSetting("conda"), () => settings("conda"), ""],
  ] as const;
  const payload = shellPayload(port, directList);

  return (
    <div className="ft-overview">
      <section className="band ft-hero">
        <div>
          <h2>{t("浏览器归 Clash，开发终端归 FuckTUN")}</h2>
          <p>
            {t(
              "统一管理 cmd / PowerShell / pwsh / Git Bash 与开发工具的代理分流，不开 TUN，不影响浏览器。",
            )}
          </p>
          <div className="ft-hero-actions">
            <button className="primary" onClick={() => nav("guide")}>
              {t("设置 GitHub 代理")}
              <ArrowRight />
            </button>
            <div className="address">
              <span>127.0.0.1 :</span>
              <input
                aria-label={t("本地代理端口")}
                value={port}
                placeholder={t("端口")}
                maxLength={5}
                onChange={(e) => setPort(e.target.value)}
              />
              <span
                className={
                  data.info.online && port === String(data.info.port)
                    ? "green"
                    : "muted"
                }
              >
                {data.info.online && port === String(data.info.port)
                  ? t("已监听")
                  : t("未验证")}
              </span>
            </div>
          </div>
        </div>
      </section>

      <QuickProbe
        rows={probeRows}
        probing={probing}
        error={probeError}
        hasPort={portOk}
        onRun={onProbe}
      />

      <div className="ft-line ft-heading">
        <h2>
          <TerminalIcon size={18} /> {t("终端环境托管（gh / glab / curl / uv 等）")}
        </h2>
        <button className="plain" onClick={() => nav("session")}>
          {t("临时终端")}
          <ChevronRight />
        </button>
      </div>
      <section className="ft-box ft-shells">
        <label className="ft-noproxy">
          <span>{t("统一 NO_PROXY 直连名单（逗号分隔，自动保留本机回环）")}</span>
          <input
            value={directList}
            onChange={(e) => setDirectList(e.target.value)}
            placeholder="gitlab.com,gitee.com,.corp.internal"
          />
        </label>
        <div className="ft-shell-list">
          {(data.shells ?? []).map((shell) => (
            <div className="ft-shell-row" key={shell.id}>
              <div>
                <b>{shell.name}</b>
                <small>
                  {shell.installed ? t("已检测到") : t("未在 PATH 检测到")} ·{" "}
                  <code>{shell.profileFile}</code>
                </small>
              </div>
              <span
                className={
                  shell.status.corrupted
                    ? "warn"
                    : shell.status.managed
                      ? "green"
                      : "muted"
                }
              >
                {shell.status.corrupted
                  ? t("托管标记异常")
                  : shell.status.managed
                    ? t("已托管 · :{port} · 直连 {count} 项", {
                        port: shell.status.port ?? "?",
                        count: shell.status.noProxyCount,
                      })
                    : t("未托管")}
              </span>
              <div className="rowActions">
                {shell.id === "cmd" ? (
                  <button onClick={() => nav("session")}>
                    {t("启动代理窗口")}
                  </button>
                ) : (
                  <>
                    <button
                      aria-label={`${shell.name} · ${shell.status.managed ? t("更新托管") : t("托管代理")}`}
                      disabled={!shell.editable || !payload}
                      onClick={() => onManageShell(shell, payload)}
                    >
                      {shell.status.managed ? t("更新托管") : t("托管代理")}
                    </button>
                    {shell.status.managed && (
                      <button
                        className="plain"
                        aria-label={`${shell.name} · ${t("移除托管")}`}
                        disabled={!shell.editable}
                        onClick={() => onManageShell(shell, null)}
                      >
                        {t("移除托管")}
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="ft-line ft-heading">
        <h2>{t("常用工具配置")}</h2>
        <button className="plain" onClick={() => nav("sources")}>
          {t("软件源中心")}
          <ChevronRight />
        </button>
      </div>
      <section className="ft-list">
        <div className="ft-grid">
          <span>{t("访问目标")}</span>
          <span>{t("用户配置")}</span>
          <span>{t("连接测试")}</span>
          <span>{t("操作")}</span>
        </div>
        {entries.map(([name, detail, status, action, tone]) => (
          <div className="ft-grid" key={name}>
            <Target name={name} detail={detail} />
            <span className={tone}>{status}</span>
            <small>{t("未在此页测试")}</small>
            <button onClick={action} aria-label={`${name} · ${t("查看设置")}`}>
              {t("查看设置")}
            </button>
          </div>
        ))}
      </section>
      <div className="ft-line ft-foot">
        <p>
          <ShieldCheck />
          {t("只管理开发终端与工具配置，不修改 Windows 系统代理，不影响浏览器。")}
        </p>
        <button className="plain" onClick={() => nav("project")}>
          {t("检查项目覆盖")}
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}
