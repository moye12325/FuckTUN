import { Recovery } from "./RecoveryPanel";
import { completed, type RecoveryAction } from "./recovery";
import { verifiedEntry } from "./guidance";
import { ScopeReview } from "./ScopeReview";
import { editorFailure, type Message, type Translate } from "./i18n";
import { LanguagePicker, LanguageProvider, useText } from "./Language";
import { ProjectDiagnostics } from "./ProjectDiagnostics";
import { npmPreviewHint } from "./npmPreview";
import { refreshResult } from "./evidence.ts";
import { version } from "../package.json";
import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  Blocks,
  ScanLine,
  Settings,
  ArrowRight,
  Database,
  Check,
  CircleAlert,
  FileCode2,
  FolderSearch,
  GitBranch,
  GitFork,
  Gauge,
  History,
  Network,
  Package,
  PenLine,
  Plus,
  RefreshCw,
  Route,
  Search,
  ShieldCheck,
  Undo2,
  X,
  Server,
  SquareTerminal,
} from "lucide-react";
import {
  api,
  validPort,
  type Snapshot,
  type Tool,
  type Preview,
  type Row,
} from "./api";
import { QuickProbe } from "./QuickProbe";
import { probeKey, PUBLIC_ROUTES } from "./terminalHub";
import { Terminal } from "./Terminal";
import { Evidence } from "./Evidence.tsx";
import { Activity, type LabMode } from "./lab";
import { Bench, type Native } from "./Bench";
import { SourceHub } from "./SourceHub";
import { Dialog } from "./Dialog";
import { DirectRoutes } from "./DirectRoutes";
import { Overview } from "./Overview";
import { GuidedGit } from "./GuidedGit";
import { receiptFor, type Receipt } from "./guidance";
import "./style.css";
import "./guide.css";
const names = {
  uv: "uv",
  git: "Git HTTPS",
  npm: "npm",
  pip: "pip",
  conda: "Conda",
  cargo: "Cargo",
  yarn: "Yarn",
  shell: "终端环境",
};
const modes = {
  uv: "用户级 uv.toml · 项目配置与命令参数可能优先",
  git: "用户级 .gitconfig · 仅修改 HTTPS 精确域名，不影响 SSH",
  npm: "用户级 .npmrc · 也可能影响 pnpm，项目配置可能覆盖这里的设置",
  pip: "%APPDATA%\\pip\\pip.ini · install / download 专项优先于 global，虚拟环境可能覆盖用户设置",
  conda:
    "~/.condarc · proxy_servers 按目标协议分开设置。Mamba 和 Micromamba 也可能读取此文件，活动环境可能覆盖",
  yarn: "用户级 .yarnrc.yml · 仅适用于 Yarn 2+，项目配置和环境变量可能优先",
  cargo:
    "Cargo 用户 config.toml · http.proxy 影响所有源。项目配置或环境变量可能优先",
  shell:
    "终端环境 Profile · 仅修改受控标记区块，不影响浏览器与 Windows 系统代理",
} as const;
const native = ["git", "npm", "pip", "conda", "cargo", "yarn"] as const;
const files = {
  git: ".gitconfig",
  npm: ".npmrc",
  pip: "pip.ini",
  conda: ".condarc",
  cargo: "config.toml",
  yarn: ".yarnrc.yml",
};
const presets = {
  git: PUBLIC_ROUTES.git,
  npm: ["https-proxy", "proxy", "noproxy"],
  pip: ["global.proxy", "install.proxy", "download.proxy"],
  conda: ["https", "http"],
  cargo: ["http.proxy"],
  yarn: ["httpsProxy", "httpProxy"],
};
const pages = [
  ["home", "网络概览", House],
  ["guide", "Git 网络设置", GitBranch],
  ["rules", "代理规则", Route],
  ["sources", "软件源中心", Database],
  ["project", "项目诊断", FolderSearch],
  ["bench", "网络实验室", Gauge],
  ["inventory", "工具清单", SquareTerminal],
  ["audit", "配置检查", ShieldCheck],
  ["history", "变更记录", History],
] as const;
type WriteReport = { matched: boolean; message: Message };
type Page = (typeof pages)[number][0];
const sections = [
  ["首页", House, ["home", "guide"]],
  ["开发工具", Blocks, ["rules", "sources"]],
  ["变更记录", History, ["history"]],
  ["高级工具", Settings, ["project", "audit", "bench", "inventory"]],
] as const satisfies readonly (readonly [
  Message,
  typeof House,
  readonly Page[],
])[];
type Edit = { guided?: string; tool: Tool | "uv"; key: string; value?: string };
function text(t: Translate, v: string | null, tool: Tool | "uv") {
  return v === null
    ? t("未设置 · 继承")
    : v === ""
      ? tool === "git"
        ? t("禁用 Git 代理（空值）")
        : t("空值")
      : v;
}
function ruleText(t: Translate, value: string) {
  if (
    value === "其他规则（已隐藏）" ||
    value === "已隐藏" ||
    value === "自定义域名（已隐藏）"
  ) {
    return t(value);
  }
  const count = /^(\d+) 项 · 请在原文件中核对$/.exec(value);
  return count
    ? t("{count} 项 · 请在原文件中核对", { count: count[1] })
    : value;
}
function Editor({
  data,
  edit,
  port,
  close,
  done,
}: {
  data: Snapshot;
  edit: Edit;
  port: string;
  close: () => void;
  done: (s: WriteReport) => void;
}) {
  const t = useText();
  const { tool } = edit;
  const guided = edit.guided !== undefined;
  const [host, setHost] = useState(edit.key);
  const [mode, setMode] = useState(
    edit.value === "" && tool === "git" ? "direct" : "proxy",
  );
  const [p, setP] = useState(port);
  const [list, setList] = useState(() =>
    (edit.value ?? "localhost,127.0.0.1")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );
  const [approved, approve] = useState<number>();
  const [diff, setDiff] = useState<Preview>();
  const [err, error] = useState("");
  const [busy, setBusy] = useState(false);
  const exclude = host === "noproxy";
  const key = tool === "yarn" ? host : host.trim().toLowerCase();
  const hint = npmPreviewHint(tool, key, data.sources);
  const sourceAction =
    (tool === "npm" && (key === "registry" || key === "mirror-bypass")) ||
    ((tool === "pip" || tool === "conda" || tool === "uv") &&
      key === "public-source");
  const value = guided
    ? tool === "shell" && edit.guided === ""
      ? null
      : edit.guided!
    : sourceAction
      ? null
      : mode === "inherit"
        ? null
        : mode === "direct"
          ? ""
          : exclude
            ? list.join(",")
            : `http://127.0.0.1:${p}`;
  useEffect(() => {
    // A guide opens directly at the same one-use native preview as the advanced editor.
    if (guided) void action();
  }, []);
  async function action() {
    setBusy(true);
    error("");
    try {
      if (diff) {
        if (approved !== diff.token) return;
        const matched = await api.apply(data.rev, diff);
        done({
          matched,
          message: !matched
            ? "已执行写入，但文件回读未确认。请检查外部修改后再操作。"
            : "已写入，文件回读一致。请在对应工具中核对生效范围。",
        });
      } else {
        if (
          !guided &&
          !sourceAction &&
          mode === "proxy" &&
          !exclude &&
          !validPort(p)
        )
          return error(t("端口必须在 1 到 65535 之间"));
        setDiff(await api.preview(tool, key, value, data.rev));
      }
    } catch (e) {
      error(t(editorFailure(e, !!diff)));
      setDiff(undefined);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      close={() => {
        if (!busy) close();
      }}
    >
      <h2>
        {guided
          ? t("预览修改")
          : diff
            ? t("确认写入")
            : t("配置 {tool}", { tool: names[tool] })}
      </h2>
      <p>
        {hint
          ? t("用户级 .npmrc · 项目可覆盖。上次扫描：{hint}", { hint })
          : t(modes[tool])}
      </p>
      {sourceAction && (
        <div className="callout">
          {tool === "uv"
            ? t("只替换已有单一默认索引的 URL，不改 pip.ini 或代理。")
            : tool === "pip"
              ? t(
                  "只改用户 pip.ini 的 global.index-url，可能影响 install、download 等命令。不会更改证书或代理。",
                )
              : tool === "conda"
                ? t(
                    "只替换 .condarc 中唯一的 main 地址，不展开 defaults，不改代理或排序。请确认镜像可信度和同步状态。",
                  )
                : key === "registry"
                  ? t(
                      "只改用户 .npmrc 默认 registry。此变更影响安装、更新及可能的发布目标。不会同步代理或凭证，请先核对镜像可信度、同步情况与团队发布流程。",
                    )
                  : t(
                      "只追加 noproxy，镜像域名及其子域可绕过本地代理，不改变 registry。",
                    )}
        </div>
      )}
      {diff ? (
        <>
          <h3>{diff.label}</h3>
          {tool === "shell" && diff.to === null && (
            <p>{t("移除整个托管区块，包括其中的直连例外。")}</p>
          )}
          {tool === "git" && (
            <p>
              {t(
                "仅修改 {key} 的 HTTPS 代理项，其他域名、通用代理和 SSH 配置不变。",
                { key },
              )}
            </p>
          )}
          {tool === "npm" && !sourceAction && (
            <p>
              {t(
                "仅修改用户 .npmrc 的 {key}，不改变 registry 或其他代理项。共用该文件的工具也可能受影响。",
                { key },
              )}
            </p>
          )}
          {guided && tool === "git" && (
            <p>{t("GitLab 保持不变。项目配置仍可覆盖这条用户规则。")}</p>
          )}
          <code>{diff.file}</code>
          <pre className="diff">
            {t("修改前：")}
            {text(t, diff.from, tool)}
            <br />
            <strong>
              {t("修改后：")}
              {text(t, diff.to, tool)}
            </strong>
          </pre>
          {value?.startsWith("http://127.0.0.1:") &&
            !verifiedEntry(
              value.slice(value.lastIndexOf(":") + 1),
              data.info,
            ) && (
              <p className="warn">
                {t(
                  "请核对这个端口。上次扫描没有确认它能连接，保存后下载可能失败。",
                )}
              </p>
            )}
          <ScopeReview diff={diff} approved={approved} approve={approve} />
          <p>{t("将修改原文件。退出前可撤销，不自动保存恢复点。")}</p>
        </>
      ) : guided ? (
        busy ? (
          <p>{t("读取本机配置中…")}</p>
        ) : null
      ) : (
        <>
          <fieldset disabled={busy} style={{ display: "contents" }}>
            <label>
              {tool === "git" ? t("精确域名") : t("配置项")}
              {!edit.key ? (
                <select value={host} onChange={(e) => setHost(e.target.value)}>
                  <option value="" disabled>
                    {t("选择公共域名")}
                  </option>
                  {PUBLIC_ROUTES.git.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              ) : (
                <input
                  readOnly
                  value={
                    sourceAction
                      ? tool === "uv"
                        ? "index.url"
                        : tool === "pip"
                          ? "global.index-url"
                          : tool === "conda"
                            ? "channels[0]"
                            : key === "mirror-bypass"
                              ? "noproxy"
                              : "registry"
                      : host
                  }
                />
              )}
            </label>
            {sourceAction ? (
              <p>
                {tool === "pip" || tool === "uv"
                  ? t(
                      "在 PyPI 与清华镜像之间切换。请先确认团队允许使用该索引。",
                    )
                  : tool === "conda"
                    ? t("在官方 main 与清华镜像之间切换。仅修改用户文件。")
                    : key === "registry"
                      ? t(
                          "在 npm 官方源与 npmmirror 之间切换。预览会显示具体地址。",
                        )
                      : t("保留既有排除项，追加 registry.npmmirror.com。")}
              </p>
            ) : (
              <>
                <label>
                  {t("应用策略")}
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                  >
                    <option value="proxy">
                      {exclude ? t("排除列表") : t("使用本地代理")}
                    </option>
                    {tool === "git" && (
                      <option value="direct">
                        {t("禁用 Git 代理（空值）")}
                      </option>
                    )}
                    <option value="inherit">{t("继承 · 移除此项")}</option>
                  </select>
                </label>
                {mode === "proxy" &&
                  (exclude ? (
                    PUBLIC_ROUTES.npm.map((item) => (
                      <label key={item}>
                        <input
                          type="checkbox"
                          style={{ width: "auto" }}
                          checked={list.includes(item)}
                          onChange={(e) =>
                            setList(
                              e.target.checked
                                ? [...list, item]
                                : list.filter((name) => name !== item),
                            )
                          }
                        />
                        {item}
                      </label>
                    ))
                  ) : (
                    <label>
                      {t("HTTP 代理端口 · 127.0.0.1")}
                      <input
                        value={p}
                        inputMode="numeric"
                        onChange={(e) => setP(e.target.value)}
                      />
                    </label>
                  ))}
              </>
            )}
          </fieldset>
        </>
      )}
      {tool === "git" && (
        <div className="callout">
          {t(
            "含条件引用时不写入。仓库、环境变量和 URL 重写仍可能影响结果；空值不证明实际直连。",
          )}
        </div>
      )}
      {tool !== "git" && tool !== "shell" && !sourceAction && (
        <div className="callout">
          {t("这是工具级配置，不仅限于官方源。请先核对私有源和环境变量。")}
          {data.env.length > 0 && (
            <p>
              {t("检测到：")}
              {data.env.join(" · ")}
            </p>
          )}
        </div>
      )}
      {err && (
        <p className="warn" role="alert">
          {err}
        </p>
      )}
      <footer>
        <button
          disabled={busy}
          onClick={() => (diff && !guided ? setDiff(undefined) : close())}
        >
          {guided ? t("返回调整") : diff ? t("返回编辑") : t("取消")}
        </button>
        <button
          className="primary"
          disabled={
            busy ||
            (!!diff && approved !== diff.token) ||
            (guided && !diff) ||
            (!diff &&
              !guided &&
              (!key || (exclude && mode === "proxy" && !list.length)))
          }
          onClick={action}
        >
          {guided ? t("应用并检查") : diff ? t("确认写入") : t("预览变更")}
          <ArrowRight />
        </button>
      </footer>
    </Dialog>
  );
}
function App() {
  const t = useText();
  const [data, set] = useState<Snapshot>();
  const [page, go] = useState<Page>("home");
  const [receipt, setReceipt] = useState<Receipt>();
  const [tool, tab] = useState<Native>("git");
  const [labMode, setLabMode] = useState<LabMode>("official");
  const [target, choose] = useState("all");
  const [focus, setFocus] = useState<"npm">();
  const [q, search] = useState("");
  const [edit, setEdit] = useState<Edit>();
  const [warning, warn] = useState<Message[]>([]);
  const [message, notice] = useState<Message | "">("");
  const [undo, confirm] = useState(false);
  const [port, changePort] = useState("");
  const [loading, load] = useState(false);
  const [testing, setTesting] = useState(false);
  const [activity] = useState(() => new Activity());
  const [checking, setChecking] = useState(false);
  const [check, setCheck] = useState<{ rev: number; values: string[] }>();
  async function verify(rev: number) {
    if (!activity.begin("verify")) return;
    setCheck(undefined);
    setChecking(true);
    try {
      setCheck({ rev, values: await api.verify(rev) });
    } catch (e) {
      set(undefined);
      notice("");
      warn([
        e === "配置已变化，复核结果失效，请重新扫描。"
          ? e
          : "复核失败，请重新扫描。",
      ]);
    } finally {
      activity.end("verify");
      setChecking(false);
    }
  }
  function setBench(on: boolean) {
    if (on && !activity.begin("bench")) return false;
    if (!on) activity.end("bench");
    setTesting(on);
    return true;
  }
  function open(item: Edit | undefined) {
    if (loading && item) return notice("正在重新读取配置，请稍后编辑。");
    if (testing && item)
      return notice("测速期间暂不能编辑配置，请先停止测速。");
    if (item && activity.active) return notice("操作进行中，请稍后编辑。");
    if (item) setCheck(undefined);
    setEdit(item);
  }
  async function changeDraft(action: "import" | "discard") {
    if (!data || !activity.begin("scan")) return;
    load(true);
    try {
      if (action === "import") {
        if (!(await api.importDirect(data.rev))) return;
      } else {
        await api.discardDirect(data.rev);
      }
    } catch (e) {
      notice(
        e === "来源已变化，请重新扫描"
          ? e
          : "未能读取清单，请检查本地 .txt 文件及域名格式。",
      );
      return;
    } finally {
      load(false);
      activity.end("scan");
    }
    await scan();
  }
  async function scan(
    report?: WriteReport,
    undoRev?: number,
    guided?: string,
    recovery?: RecoveryAction,
  ) {
    if (!activity.begin("scan")) return;
    setCheck(undefined);
    setReceipt(undefined);
    load(true);
    try {
      if (recovery && data?.recovery && data.recovery.state !== "blocked") {
        await api.recovery(
          data.rev,
          recovery,
          recovery === "restore" ? data.recovery.scope : undefined,
        );
        report = { matched: true, message: completed[recovery] };
      }
      if (undoRev !== undefined) {
        const matched = await api.undo(undoRev);
        report = {
          matched,
          message: matched
            ? page === "guide"
              ? "已撤销 GitHub 修改，文件回读一致。"
              : "已撤销，文件回读一致。"
            : "已执行撤销，但文件回读未确认。请检查外部修改。",
        };
      }
      const result = await refreshResult(api.scan, report);
      set(result.data);
      if (result.data) changePort(String(result.data.info.port || ""));
      if (guided !== undefined && report) {
        setReceipt(receiptFor(result.data, report.matched, guided));
        nav("guide");
      }
      if (undoRev !== undefined && page === "guide") nav("home");
      notice(
        guided === undefined && result.message && report ? report.message : "",
      );
      const issues: Message[] = [];
      if (result.warning && report) issues.push(report.message);
      if (!result.data)
        issues.push(
          "扫描失败，旧快照已停用。请在 Windows 桌面应用中重新扫描。",
        );
      warn(issues);
    } catch (e) {
      set(undefined);
      notice("");
      warn([
        recovery
          ? "恢复点操作未确认，请检查文件并重新扫描。"
          : e === "配置已在外部变更，已阻止覆盖。请重新扫描。"
            ? e
            : "撤销失败，请核对文件并重新扫描。",
      ]);
    } finally {
      activity.end("scan");
      load(false);
    }
  }
  useEffect(() => {
    scan();
  }, []);
  useEffect(() => {
    if (message && data) {
      const timer = setTimeout(() => notice(""), 6500);
      return () => clearTimeout(timer);
    }
  }, [message, data]);
  const nav = (p: Page) => {
    setFocus(undefined);
    if (p !== "guide") setReceipt(undefined);
    go(p);
    document.querySelector("main")?.scrollTo(0, 0);
    search("");
  };
  const info = data?.info;
  const selected = tool;
  const overrides =
    data?.env.filter(
      (k) => k.startsWith(tool.toUpperCase() + "_") && k.includes("PROXY"),
    ) ?? [];
  const raw = data?.[selected].rows || [];
  const suggestions: string[] = presets[selected];
  const isPackage = selected !== "git";
  const rows: Array<Partial<Row> & { key: string }> = [
    ...raw,
    ...suggestions
      .filter((k) => !raw.some((r) => r.key === k))
      .map((key) => ({ key, editable: true })),
  ].filter((r) => r.key.toLowerCase().includes(q.toLowerCase()));
  const section = sections.find(([, , ids]) =>
    (ids as readonly Page[]).includes(page),
  )!;
  const title = pages.find((p) => p[0] === page)![1];
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <svg viewBox="0 0 40 40" width="35">
            <rect width="40" height="40" rx="9" fill="currentColor" />
            <path
              d="M7 33 14 7h21l-2 6H20l-1 4h10l-2 6H17l-3 10zm14 0 2-6h6l-2 6z"
              fill="#141611"
            />
          </svg>
          FuckTUN
        </div>
        <nav>
          {sections.map(([label, Icon, ids]) => {
            const id = ids[0];
            return (
              <button
                key={id}
                aria-current={section[0] === label ? "page" : undefined}
                className={section[0] === label ? "selected" : ""}
                onClick={() => nav(id)}
              >
                <Icon />
                {t(label)}
                {(ids as readonly Page[]).includes("bench") && testing && <i />}
              </button>
            );
          })}
        </nav>
        <div className="bottom">
          <div>
            <i className={info?.online ? "" : "off"} />
            Clash Verge Rev
          </div>
          <p>{info?.port ? `127.0.0.1:${info.port}` : t("未检测到端口")}</p>
        </div>
        {data && data.history.length > 0 && (
          <button className="plain ft-reminder" onClick={() => nav("history")}>
            {t("查看撤销与恢复")}
          </button>
        )}
        <LanguagePicker />
        <small>{`v${version}`} &nbsp; / &nbsp; Windows</small>
      </aside>
      <main>
        <header>
          <h1>{t(title)}</h1>
          <div className="actions">
            {page !== "project" && (
              <button
                disabled={loading || testing || checking}
                onClick={() => scan()}
              >
                <RefreshCw className={loading ? "rotate" : ""} />
                {t("重新扫描")}
              </button>
            )}
            {page === "rules" && tool === "git" && (
              <button
                disabled={!data || !!data[selected].error}
                className="primary"
                onClick={() => open({ tool: selected, key: "" })}
              >
                <Plus />
                {t("添加规则")}
              </button>
            )}
          </div>
        </header>
        {section[2].length > 1 && page !== "home" && page !== "guide" && (
          <div className="ft-subnav">
            {section[2].map((id) => (
              <button
                key={id}
                aria-current={id === page ? "page" : undefined}
                onClick={() => nav(id)}
              >
                {t(pages.find((p) => p[0] === id)![1])}
              </button>
            ))}
          </div>
        )}
        {warning.length > 0 && (
          <p className="warn" role="alert">
            {warning.map((key) => t(key)).join(" ")}
          </p>
        )}
        {message && (
          <div className="toast" role="status">
            {t(message)}
            <button
              className="plain"
              aria-label={t("关闭")}
              onClick={() => notice("")}
            >
              <X />
            </button>
          </div>
        )}
        {page === "project" ? (
          <ProjectDiagnostics />
        ) : !data ? (
          <p>
            {loading
              ? t("读取本机配置中…")
              : t("请点击右上角的“重新扫描”后再操作。")}
          </p>
        ) : (
          <>
            {page === "home" && (
              <Overview
                key={data.rev}
                data={data}
                port={port}
                setPort={changePort}
                onManageShell={(shell, value) =>
                  open({ tool: "shell", key: shell.id, guided: value ?? "" })
                }
                nav={(p) => {
                  if (p !== "npm") return nav(p);
                  nav("sources");
                  setFocus("npm");
                }}
                settings={(tool) => {
                  tab(tool);
                  nav("rules");
                  if (tool === "git") search("gitlab.com");
                }}
              />
            )}
            {page === "guide" && (
              <GuidedGit
                initialPort={port}
                key={data.rev}
                data={data}
                check={check}
                busy={loading || checking || testing}
                checking={checking}
                receipt={receipt}
                preview={(guided) =>
                  open({ tool: "git", key: "github.com", guided })
                }
                verify={() => verify(data.rev)}
                undo={() => confirm(true)}
                nav={(p) => {
                  if (p === "rules") tab("git");
                  if (p === "audit" && receipt?.saved && receipt.expected) {
                    changePort(
                      receipt.expected.slice(
                        receipt.expected.lastIndexOf(":") + 1,
                      ),
                    );
                  }
                  nav(p);
                }}
              />
            )}
            {page === "rules" && (
              <>
                <div className="band">
                  <div>
                    <h2>
                      <Network />
                      {t("本地代理入口")}
                    </h2>
                    <p>{t("用于新规则和测速，不修改 Windows 系统代理。")}</p>
                  </div>
                  <div className="address">
                    <span>127.0.0.1 :</span>
                    <input
                      aria-label={t("本地代理端口")}
                      disabled={testing}
                      value={port}
                      placeholder={t("端口")}
                      maxLength={5}
                      onChange={(e) => changePort(e.target.value)}
                    />
                    <span
                      className={
                        info?.online && port === String(info.port)
                          ? "green"
                          : ""
                      }
                    >
                      {info?.online && port === String(info.port)
                        ? t("已监听")
                        : t("未验证")}
                    </span>
                  </div>
                </div>
                {page === "rules" && (
                  <DirectRoutes
                    key={data.rev}
                    data={data}
                    busy={loading || checking || testing}
                    draft={changeDraft}
                    done={(report) => scan(report)}
                  />
                )}
                <div className="toolbar">
                  <div className="tabs">
                    {native.map((t) => (
                      <button
                        className={t === tool ? "active" : ""}
                        key={t}
                        onClick={() => {
                          tab(t);
                          search("");
                        }}
                      >
                        {t === "git" ? <GitBranch /> : <Package />}
                        {names[t]}
                      </button>
                    ))}
                  </div>
                  <label className="search">
                    <Search />
                    <input
                      value={q}
                      onChange={(e) => search(e.target.value)}
                      aria-label={t("搜索域名或配置项")}
                      placeholder={t("搜索域名或配置项")}
                    />
                  </label>
                </div>
                {data[selected].error && (
                  <div className="callout">{data[selected].error}</div>
                )}
                {(!data[selected].error || raw.length > 0) && (
                  <div className="table">
                    <div className="tr head">
                      <span>{isPackage ? t("配置项") : t("目标域名")}</span>
                      <span>{t("当前配置")}</span>
                      <span>{t("来源")}</span>
                      <span>{t("操作")}</span>
                    </div>
                    {rows.map(({ key, value, editable }, i) => (
                      <div className="tr" key={i}>
                        <div className="target">
                          {isPackage ? <Package /> : <GitFork />}
                          <b>
                            {key === "*"
                              ? t("默认代理")
                              : ruleText(t, key)
                                  .replace("DOMAIN-SUFFIX:", "*.")
                                  .replace("DOMAIN-KEYWORD:", t("关键词 · "))}
                          </b>
                        </div>
                        <span
                          title={value && ruleText(t, value)}
                          className={
                            value === undefined
                              ? "muted"
                              : value === ""
                                ? "blue"
                                : "green"
                          }
                        >
                          {value === undefined
                            ? t("继承默认")
                            : value === ""
                              ? selected === "git"
                                ? t("禁用 Git 代理")
                                : t("空值")
                              : ruleText(t, value)}
                        </span>
                        <span className="muted">
                          {value === undefined ? t("未设置") : files[tool]}
                        </span>
                        <div className="rowActions">
                          {editable && !data[selected].error ? (
                            <button
                              className="plain"
                              onClick={() =>
                                open({ tool: selected, key, value })
                              }
                            >
                              <PenLine />
                              {t("编辑")}
                            </button>
                          ) : (
                            <small>{t("只读")}</small>
                          )}
                        </div>
                      </div>
                    ))}
                    {!rows.length && (
                      <p className="empty">{t("没有匹配的规则")}</p>
                    )}
                  </div>
                )}
                <p className="help">
                  <CircleAlert />
                  {t(modes[selected])}
                  {t("。")}
                  {selected === "git"
                    ? t("未设置的常用域名只作快捷入口。继承不保证直连。")
                    : ""}
                </p>
                {page === "rules" && overrides.length > 0 && (
                  <div className="callout">
                    {t("检测到 {keys}，当前环境的设置可能覆盖文件。", {
                      keys: overrides.join(t("、")),
                    })}
                  </div>
                )}
                {selected === "pip" &&
                  raw.some((x) => x.key !== "global.proxy") && (
                    <div className="callout">
                      {t(
                        "已配置 pip 子命令代理。修改 global.proxy 不会替换 install 或 download 的专项设置。",
                      )}
                    </div>
                  )}
                {page === "rules" && tool !== "cargo" && tool !== "yarn" && (
                  <button
                    className="next"
                    onClick={() => {
                      if (!testing)
                        choose(
                          {
                            git: "all",
                            npm: "claude",
                            pip: "pip",
                            conda: "conda",
                          }[tool],
                        );
                      nav("bench");
                    }}
                  >
                    <Gauge />
                    <div>
                      <b>{t("对比同一任务的耗时与成功次数")}</b>
                      <p>
                        {
                          {
                            git: t("GitHub / GitLab 远端查询或浅克隆"),
                            npm: t("隔离安装 Claude Code、Codex 或 Gemini CLI"),
                            pip: t("对比 NumPy wheel 下载耗时"),
                            conda: t("对比官方 win-64 索引下载耗时"),
                          }[tool]
                        }
                      </p>
                    </div>
                    <ArrowRight />
                  </button>
                )}
              </>
            )}
            {page === "sources" && (
              <SourceHub
                focus={focus}
                clearFocus={() => setFocus(undefined)}
                edit={(tool, key) => open({ tool, key })}
                data={data}
                testing={testing}
                settings={(t) => {
                  tab(t);
                  nav("rules");
                }}
                lab={(id, mode) => {
                  setLabMode(mode ?? "official");
                  choose(id);
                  nav("bench");
                }}
              />
            )}
            {page === "inventory" && <Terminal installed={data.installed} />}
            <div hidden={page !== "bench"}>
              <Bench
                visiblePage={page === "bench"}
                scan={{
                  rev: data.rev,
                  port: data.info.port,
                  routes: data.lab_routes,
                }}
                labMode={labMode}
                setLabMode={setLabMode}
                npmSource={
                  data.sources.find((s) => s.tool === "npm")?.lab_registry
                }
                target={target}
                choose={choose}
                settings={(t) => {
                  tab(t);
                  nav("rules");
                }}
                port={port}
                setPort={changePort}
                testing={testing}
                busy={setBench}
                scanning={loading || checking}
              />
            </div>
            {page === "audit" && (
              <section>
                <Evidence
                  rows={data.evidence}
                  check={check?.rev === data.rev ? check.values : null}
                  verify={() => verify(data.rev)}
                  busy={checking}
                  disabled={loading || testing}
                />
                <QuickProbe
                  key={probeKey(data.rev, port)}
                  port={port}
                  disabled={loading || testing || checking}
                  begin={() => {
                    if (!activity.begin("verify")) return false;
                    setChecking(true);
                    return true;
                  }}
                  end={() => {
                    activity.end("verify");
                    setChecking(false);
                  }}
                />
                <h2>{t("配置来源")}</h2>
                <p>
                  {t(
                    "只读检查当前进程与用户级文件。未扫描项目、系统级 Git、命令行参数或 SSH。",
                  )}
                </p>
                {native.map((id) => (
                  <article key={id}>
                    <FileCode2 />
                    <div>
                      <b>{names[id]}</b>
                      <p>
                        {data[id].error ||
                          t("{count} 条已识别 · {scope}", {
                            count: data[id].rows.length,
                            scope: t(modes[id]),
                          })}
                      </p>
                    </div>
                  </article>
                ))}
                <article>
                  <SquareTerminal />
                  <div>
                    <b>{data.git_version || t("未找到 Git")}</b>
                    <p>{data.git_context}</p>
                  </div>
                </article>
                <article>
                  <Server />
                  <div>
                    <b>{t("当前进程代理变量")}</b>
                    <p>{data.env.join(" · ") || t("未检测到常用代理变量")}</p>
                  </div>
                </article>
                <p className="callout">
                  {t(
                    "同一项可能被多处配置覆盖。重复键、含账号或不支持的值将拒绝写入。外部编辑后请重新扫描。",
                  )}
                </p>
              </section>
            )}
            {page === "history" && (
              <Recovery
                key={data.rev}
                rev={data.rev}
                point={data.recovery}
                busy={testing || loading || checking}
                run={(action) => scan(undefined, undefined, undefined, action)}
              />
            )}
            {page === "history" && (
              <section>
                <h2>{t("本次运行")}</h2>
                <p>
                  {t(
                    "按时间倒序保存最近 20 次写入，只能依次撤销。退出软件后内存备份清空，原生配置继续生效。",
                  )}
                </p>
                {data.history.map((h, i) => (
                  <article key={i}>
                    <Check />
                    <b>{h}</b>
                    {!i && (
                      <button
                        disabled={testing || loading || checking}
                        onClick={() => confirm(true)}
                      >
                        <Undo2 />
                        {t("撤销")}
                      </button>
                    )}
                  </article>
                ))}
                {!data.history.length && (
                  <p className="empty">{t("还没有写入记录")}</p>
                )}
              </section>
            )}
            {edit && (
              <Editor
                data={data}
                port={port}
                edit={edit}
                close={() => open(undefined)}
                done={(msg) => {
                  const isGitGuide =
                    edit.tool === "git" ? edit.guided : undefined;
                  open(undefined);
                  scan(msg, undefined, isGitGuide);
                }}
              />
            )}
            {undo && (
              <Dialog close={() => confirm(false)}>
                <h2>{t("撤销最近一次写入？")}</h2>
                {data.history[0] === "npm · registry" && (
                  <p>
                    {t("恢复用户默认源也可能影响共用 .npmrc 的 pnpm、Bun。")}
                  </p>
                )}
                <p>
                  {data.history[0]} {t("· 若文件已被外部修改，将拒绝覆盖。")}
                </p>
                <footer>
                  <button onClick={() => confirm(false)}>{t("取消")}</button>
                  <button
                    className="primary"
                    onClick={async () => {
                      confirm(false);
                      await scan(undefined, data.rev);
                    }}
                  >
                    {t("确认撤销")}
                  </button>
                </footer>
              </Dialog>
            )}
          </>
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <LanguageProvider>
    <App />
  </LanguageProvider>,
);
