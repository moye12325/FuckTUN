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
  ArrowUpRight,
  Database,
  Check,
  CircleAlert,
  CloudCog,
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
  ChevronRight,
  SquareTerminal,
} from "lucide-react";
import {
  api,
  validPort,
  type ProbeRow,
  type Snapshot,
  type Tool,
  type Preview,
  type Row,
} from "./api";
import { PROBE_TARGETS, PUBLIC_ROUTES, ROUTE_HOSTS } from "./terminalHub";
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
  clash: "Clash 规则",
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
  clash: "当前订阅前置规则 · 仅新增精确域名，不修改订阅下载文件",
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
  clash: [],
};
const hosts = {
  npm: ["registry.npmjs.org"],
  pip: ["pypi.org", "files.pythonhosted.org"],
  conda: ["repo.anaconda.com", "conda.anaconda.org"],
  cargo: ["index.crates.io", "static.crates.io"],
  yarn: ["registry.yarnpkg.com", "registry.npmjs.org"],
};
const pages = [
  ["home", "网络概览", House],
  ["guide", "Git 网络设置", GitBranch],
  ["rules", "代理规则", Route],
  ["sources", "软件源中心", Database],
  ["project", "项目诊断", FolderSearch],
  ["bench", "网络实验室", Gauge],
  ["session", "临时终端", SquareTerminal],
  ["sync", "Clash 联动", CloudCog],
  ["audit", "配置检查", ShieldCheck],
  ["history", "变更记录", History],
] as const;
type WriteReport = { matched: boolean; message: Message };
type Page = (typeof pages)[number][0];
const sections = [
  ["首页", House, ["home", "guide"]],
  ["开发工具", Blocks, ["rules", "sources"]],
  ["变更记录", History, ["history"]],
  ["高级工具", Settings, ["project", "audit", "bench", "session", "sync"]],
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
  const [group, setGroup] = useState("");
  const [diff, setDiff] = useState<Preview>();
  const [err, error] = useState("");
  const [busy, setBusy] = useState(false);
  const [hit, setHit] = useState<string | null>(null);
  const clash = tool === "clash",
    exclude = host === "noproxy";
  const key = tool === "yarn" ? host : host.trim().toLowerCase();
  const hint = npmPreviewHint(tool, key, data.sources);
  useEffect(() => {
    if (!clash) return;
    let active = true;
    const timer = setTimeout(
      () =>
        api
          .hit(key)
          .then((v) => {
            if (active) setHit(v);
          })
          .catch(() => {}),
      180,
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, clash]);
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
      : clash
        ? group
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
        const matched = await api.apply(data.rev, diff.token);
        done({
          matched,
          message: !matched
            ? "已执行写入，但文件回读未确认。请检查外部修改后再操作。"
            : clash
              ? "扩展文件已写入，文件回读一致。请在 Clash 重新加载并核对规则。"
              : "已写入，文件回读一致。请在对应工具中核对生效范围。",
        });
      } else {
        if (
          !guided &&
          !sourceAction &&
          !clash &&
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
            : clash
              ? t("添加 Clash 前置规则")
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
          {clash && (
            <p>
              {t(
                "策略组编号对应 Clash 当前运行配置中的顺序，从 1 开始。无法核对时请勿写入。",
              )}
            </p>
          )}
          <code>{diff.file}</code>
          <pre className="diff">
            − {text(t, diff.from, tool)}
            <br />
            <strong>+ {text(t, diff.to, tool)}</strong>
          </pre>
          <p>
            {t(
              "本次会修改原配置文件。可在本次运行期间撤销，关闭软件后不保留备份。",
            )}
          </p>
        </>
      ) : guided ? (
        busy ? (
          <p>{t("读取本机配置中…")}</p>
        ) : null
      ) : (
        <>
          <fieldset disabled={busy} style={{ display: "contents" }}>
            <label>
              {tool === "git" || clash ? t("精确域名") : t("配置项")}
              {!edit.key ? (
                <select value={host} onChange={(e) => setHost(e.target.value)}>
                  <option value="" disabled>
                    {t("选择公共域名")}
                  </option>
                  {(clash ? ROUTE_HOSTS : PUBLIC_ROUTES.git).map((name) => (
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
            ) : clash ? (
              <>
                <label>
                  {t("出站策略")}
                  <select
                    value={group}
                    onChange={(e) => setGroup(e.target.value)}
                  >
                    <option value="">{t("选择当前订阅中的策略组")}</option>
                    {data.info.groups.map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                  </select>
                </label>
                <p>
                  {t(
                    "策略组编号对应 Clash 当前运行配置中的顺序，从 1 开始。无法核对时请勿写入。",
                  )}
                </p>
                <p>
                  {t("快选：")}
                  {data.info.groups.slice(0, 3).map((g) => (
                    <button
                      key={g}
                      className="quick"
                      onClick={() => setGroup(g)}
                    >
                      {g}
                    </button>
                  ))}
                </p>
                <p>
                  {t("运行配置中首条相关域名规则：")}
                  {hit || t("未找到")}
                  {t("。不包含规则集、进程、IP 等动态匹配。")}
                </p>
                <code>
                  DOMAIN,{key},{group || "…"}
                </code>
              </>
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
      {clash && (
        <div className="callout">
          {t(
            "插入当前订阅前置规则首位，可能覆盖其他应用的出站策略。建议先退出 Clash，写入后重启核对。",
          )}
        </div>
      )}
      {tool === "git" && (
        <div className="callout">
          {t(
            "含条件引用时不写入。仓库、环境变量和 URL 重写仍可能影响结果；空值不证明实际直连。",
          )}
        </div>
      )}
      {tool !== "git" && tool !== "shell" && !clash && !sourceAction && (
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
            (guided && !diff) ||
            (!diff &&
              !guided &&
              (!key ||
                (clash && !group) ||
                (exclude && mode === "proxy" && !list.length)))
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
  const [probeRows, setProbeRows] = useState<ProbeRow[]>([]);
  const [probing, setProbing] = useState(false);
  const [probeError, setProbeError] = useState("");
  async function runQuickProbe() {
    if (probing) return;
    setProbing(true);
    setProbeError("");
    try {
      const p = validPort(port) ? Number(port) : null;
      setProbeRows(await api.quickProbe([...PROBE_TARGETS], p));
    } catch {
      setProbeError(t("连通性检测失败，请稍后重试。"));
    } finally {
      setProbing(false);
    }
  }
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
  async function scan(report?: WriteReport, undoRev?: number, guided?: string) {
    if (!activity.begin("scan")) return;
    setCheck(undefined);
    setReceipt(undefined);
    load(true);
    try {
      if (undoRev !== undefined) {
        const matched = await api.undo(undoRev);
        report = {
          matched,
          message: matched
            ? page === "guide"
              ? "已撤销 GitHub 修改，文件回读一致。"
              : "已撤销，文件回读一致。如涉及 Clash 请重载。"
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
        e === "配置已在外部变更，已阻止覆盖。请重新扫描。"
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
    if (p !== "guide") setReceipt(undefined);
    go(p);
    document.querySelector("main")?.scrollTo(0, 0);
    search("");
  };
  const info = data?.info;
  const selected = page === "sync" ? "clash" : tool;
  const overrides =
    data?.env.filter(
      (k) => k.startsWith(tool.toUpperCase() + "_") && k.includes("PROXY"),
    ) ?? [];
  const raw = data?.[selected].rows || [];
  const suggestions: string[] = presets[selected];
  const isPackage = selected !== "git" && selected !== "clash";
  const rows: Array<Partial<Row> & { key: string }> = [
    ...raw,
    ...suggestions
      .filter((k) => !raw.some((r) => r.key === k))
      .map((key) => ({ key, editable: true })),
  ].filter((r) => r.key.toLowerCase().includes(q.toLowerCase()));
  const linked =
    data?.git.rows.filter(
      (x) =>
        x.editable && x.value && !data.clash.rows.some((y) => y.key === x.key),
    ) || [];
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
            {t("退出后不能撤销")}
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
            {(page === "sync" || (page === "rules" && tool === "git")) && (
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
                data={data}
                port={port}
                setPort={changePort}
                probeRows={probeRows}
                probing={probing}
                probeError={probeError}
                onProbe={runQuickProbe}
                onManageShell={(shell, value) =>
                  open({ tool: "shell", key: shell.id, guided: value ?? "" })
                }
                nav={nav}
                settings={(tool) => {
                  tab(tool);
                  nav("rules");
                }}
              />
            )}
            {page === "guide" && (
              <GuidedGit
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
                  if (p === "bench") {
                    setLabMode("official");
                    if (receipt?.saved && receipt.expected) {
                      // receiptFor only matches canonical loopback endpoints; keep explicit :80.
                      changePort(
                        receipt.expected.slice(
                          receipt.expected.lastIndexOf(":") + 1,
                        ),
                      );
                    }
                    choose("github");
                  }
                  nav(p);
                }}
              />
            )}
            {(page === "rules" || page === "sync") && (
              <>
                {page === "sync" && (
                  <div className="callout">
                    {t(
                      "注意：修改 Clash 规则会同时影响浏览器等所有经过 Clash 的应用。浏览器通常直接走 Clash 自身规则，无需在此修改。",
                    )}
                  </div>
                )}
                <div className="band">
                  <div>
                    <h2>
                      <Network />
                      {page === "sync"
                        ? t("当前订阅 · 前置规则")
                        : t("本地代理入口")}
                    </h2>
                    <p>
                      {page === "sync"
                        ? t(
                            "运行文件 {count} 条规则 · {mode} 模式 · 仅展示可识别的前置域名规则",
                            {
                              count: data.info.count.toLocaleString(),
                              mode: info?.mode || t("未知"),
                            },
                          )
                        : t(
                            "用于新规则、临时终端和测速，不修改 Windows 系统代理。",
                          )}
                    </p>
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
                {page === "sync" && linked.length > 0 && (
                  <div className="links">
                    <b>{t("从 Git 添加到 Clash")}</b>
                    {linked.map((r) => (
                      <button
                        key={r.key}
                        onClick={() => open({ tool: "clash", key: r.key })}
                      >
                        {r.key}
                        <ArrowUpRight />
                      </button>
                    ))}
                  </div>
                )}
                <div className="toolbar">
                  {page === "rules" ? (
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
                  ) : (
                    <h2>
                      {t("前置规则 ·")} {raw.length}
                    </h2>
                  )}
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
                      <span>
                        {selected === "clash" ? t("出站策略") : t("当前配置")}
                      </span>
                      <span>{t("来源")}</span>
                      <span>{t("操作")}</span>
                    </div>
                    {rows.map(({ key, value, editable }, i) => (
                      <div className="tr" key={i}>
                        <div className="target">
                          {isPackage ? (
                            <Package />
                          ) : selected === "clash" ? (
                            <Route />
                          ) : (
                            <GitFork />
                          )}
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
                          {value === undefined
                            ? t("未设置")
                            : selected === "clash"
                              ? t("当前订阅")
                              : files[tool]}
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
                          ) : selected === "clash" &&
                            PUBLIC_ROUTES.git.includes(key) &&
                            !value?.startsWith("重复项") &&
                            (value === "DIRECT" ||
                              data.info.groups.includes(value || "")) ? (
                            <button
                              className="plain"
                              onClick={() =>
                                open({
                                  tool: "git",
                                  key,
                                  value: value === "DIRECT" ? "" : undefined,
                                })
                              }
                            >
                              {t("转 Git")}
                              <ChevronRight />
                            </button>
                          ) : (
                            <small>{t("只读")}</small>
                          )}
                          {selected === "git" && editable && value && (
                            <button
                              className="plain"
                              onClick={() => open({ tool: "clash", key })}
                            >
                              {t("联动")}
                              <ArrowUpRight />
                            </button>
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
                    : selected === "clash"
                      ? t("保存后需在客户端重载核对，不代表已命中。")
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
                {isPackage && (
                  <div className="links">
                    <b>{t("常用源 · 添加到 Clash")}</b>
                    {hosts[selected].map((h) => (
                      <button
                        key={h}
                        disabled={
                          !!data.clash.error ||
                          data.clash.rows.some((x) => x.key === h)
                        }
                        onClick={() => open({ tool: "clash", key: h })}
                      >
                        {h}
                        <ArrowUpRight />
                      </button>
                    ))}
                  </div>
                )}
                {page === "rules" && (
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
                            cargo: "all",
                            yarn: "all",
                          }[tool],
                        );
                      nav(
                        tool === "cargo" || tool === "yarn"
                          ? "session"
                          : "bench",
                      );
                    }}
                  >
                    <Gauge />
                    <div>
                      <b>
                        {tool === "cargo" || tool === "yarn"
                          ? t("只给这次构建使用代理？")
                          : t("直连和代理，哪条更快？")}
                      </b>
                      <p>
                        {
                          {
                            git: t("GitHub / GitLab 浅克隆对照"),
                            npm: t("隔离安装 Claude Code、Codex 或 Gemini CLI"),
                            pip: t("对比 NumPy wheel 下载耗时"),
                            conda: t("对比官方 win-64 索引下载耗时"),
                            cargo: t("打开临时终端，不改 Cargo 配置"),
                            yarn: t("打开临时终端，不改 Yarn 配置"),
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
                clash={(host) => open({ tool: "clash", key: host })}
              />
            )}
            {page === "session" && (
              <Terminal
                testing={testing}
                launchers={data.launchers}
                installed={data.installed}
                port={port}
                setPort={changePort}
              />
            )}
            <div hidden={page !== "bench"}>
              <Bench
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
                <h2>{t("配置来源")}</h2>
                <p>
                  {t(
                    "只读检查当前进程与用户级文件。未扫描项目、系统级 Git、命令行参数或 SSH。",
                  )}
                </p>
                {([...native, "clash"] as const).map((id) => (
                  <article key={id}>
                    <FileCode2 />
                    <div>
                      <b>{id === "clash" ? t("Clash 规则") : names[id]}</b>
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
