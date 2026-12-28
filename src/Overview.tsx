import { ArrowRight, ChevronRight, ShieldCheck } from "lucide-react";
import type { Snapshot } from "./api";
import { gitSetting } from "./guidance";
import { useText } from "./Language";
import type { Translate } from "./i18n";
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
  nav,
  settings,
}: {
  data: Snapshot;
  nav: (page: "guide" | "sources" | "project") => void;
  settings: (tool: "git" | "npm" | "pip" | "conda") => void;
}) {
  const t = useText();
  const npm = data.evidence.length === 3 ? data.evidence[2] : undefined;
  const source =
    npm?.declared === "official"
      ? "npmjs"
      : npm?.declared === "mirror"
        ? "npmmirror"
        : t("默认源待核对");
  const packageSetting = (tool: "npm" | "pip" | "conda") => {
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
    ],
    [
      "GitLab",
      "HTTPS",
      describe(t, gitSetting(data, "gitlab.com")),
      () => settings("git"),
    ],
    ["npm", source, packageSetting("npm"), () => nav("sources")],
    ["pip", "Python", packageSetting("pip"), () => settings("pip")],
    ["Conda", "", packageSetting("conda"), () => settings("conda")],
  ] as const;
  return (
    <div className="ft-overview">
      <section className="band ft-hero">
        <div>
          <h2>{t("只让 GitHub 走代理？")}</h2>
          <p>{t("单独设置 Git HTTPS，不改 GitLab，也不用开启 TUN。")}</p>
          <button className="primary" onClick={() => nav("guide")}>
            {t("设置 GitHub 代理")}
            <ArrowRight />
          </button>
        </div>
      </section>
      <div className="ft-line ft-heading">
        <h2>{t("常用工具")}</h2>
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
        {entries.map(([name, detail, status, action]) => (
          <div className="ft-grid" key={name}>
            <Target name={name} detail={detail} />
            <span>{status}</span>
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
          {t("仅展示扫描结果，不代表实际网络路径。")}
        </p>
        <button className="plain" onClick={() => nav("project")}>
          {t("检查项目覆盖")}
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}
