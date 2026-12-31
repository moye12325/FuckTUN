// Offline design studies only. Run from the repository root, never inside Tauri.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "lucide-react";

const out = "src-tauri/target/d0";
mkdirSync(out, { recursive: true });
const css = readFileSync(new URL("study.css", import.meta.url), "utf8");
const icon = (name, size = 16) =>
  renderToStaticMarkup(createElement(icons[name], { size, strokeWidth: 1.75 }));
const logo = (name) =>
  `<img width="24" height="24" alt="" src="data:image/svg+xml;base64,${readFileSync(`src/art/${name}.svg`).toString("base64")}">`;
const next = (label) =>
  `<button class="link">${label}${icon("ChevronRight")}</button>`;
const action = (label, glyph) =>
  `<button>${glyph ? icon(glyph) : ""}${label}</button>`;
const brand = `<svg viewBox="0 0 40 40" width="28"><rect width="40" height="40" rx="9" fill="var(--lime)"/><path d="M7 33 14 7h21l-2 6H20l-1 4h10l-2 6H17l-3 10zm14 0 2-6h6l-2 6z" fill="#141611"/></svg>`;
function rail(advanced) {
  const sections = [
    ["House", "首页"],
    ["Blocks", "开发工具"],
    ["History", "变更记录"],
    ["SlidersHorizontal", "高级工具"],
  ];
  return `<aside><div class="brand">${brand}FuckTUN</div><nav>${sections
    .map(
      ([glyph, text], i) =>
        `<div class="${i === (advanced ? 3 : 0) ? "active" : ""}">${icon(glyph, 18)}${text}</div>`,
    )
    .join("")}</nav>
    <div class="language">${icon("Languages", 18)}简体中文${icon("ChevronsUpDown")}</div>
    <small>v0.6.0　·　Windows</small></aside>`;
}
const title = (text) =>
  `<header><h1>${text}</h1>${action("重新扫描", "RefreshCw")}</header>`;
function home(alert) {
  const row = (
    name,
    detail,
    value,
    warn = false,
  ) => `<div class="tool ${warn ? "warn" : ""}">
    <div class="identity">${logo(name)}<b>${name}</b><small>${detail}</small></div>
    <div><div class="setting">${value}</div>${warn ? `<div class="notice">${icon("TriangleAlert")}与 Clash 端口 7897 不同</div>` : ""}</div>
    <div class="actions">${warn ? `<button class="link">本次忽略</button><button class="primary">核对设置</button>` : next("查看设置")}</div></div>`;
  return `${title("开发工具概览")}
    <section class="entry surface"><div class="port">${icon("Waypoints", 20)}<b>本地代理</b><span>Clash Verge Rev</span></div>
      <code>127.0.0.1:7897</code><div class="online">${icon("CircleCheck")}端口已监听</div>${action("编辑端口", "Pencil")}</section>
    <div class="heading"><h2>常用工具</h2>${next("软件源中心")}</div>
    <section class="surface tools"><div class="labels"><span>工具与目标</span><span>用户代理设置</span><span>操作</span></div>
    ${row("GitHub", "Git HTTPS", `本地代理 <code>127.0.0.1:${alert ? "40123" : "7897"}</code>`, alert)}
    ${row("GitLab", "Git HTTPS", "不使用 Git 代理")}
    ${row("npm", alert ? "默认源待核对" : "npmmirror", "未设置代理")}
    ${row("pip", "Python", "未设置代理")}
    ${row("Conda", "", "未设置代理")}</section>
    <div class="note"><span>${icon("Info")}这里只显示用户设置，未测速。项目或环境变量可能覆盖这些设置。</span>${next("检查项目设置")}</div>
    <section class="help"><h2>下载还是慢？</h2><div>${icon("Bot", 18)}排查 Agent${icon("ChevronRight")}</div><div>${icon("Activity", 18)}检查站点响应${icon("ChevronRight")}</div><div>${icon("FlaskConical", 18)}对比下载速度${icon("ChevronRight")}</div></section>`;
}
function preview() {
  return `${title("GitHub 的 Git HTTPS 设置")}
    <section class="surface edit"><h2>${logo("GitHub")} GitHub</h2><p>当前代理　<code>http://127.0.0.1:40123</code></p>
    <div>${icon("CircleDot")}使用本地代理</div><div>${icon("Circle")}不使用 Git 代理</div></section>
    <div class="shade"><section class="modal">
      <header><h2>${logo("GitHub")}确认修改 GitHub 的 Git HTTPS 代理</h2>${icon("X", 20)}</header>
      <div class="diff"><div><span>当前</span><code>http://127.0.0.1:40123</code></div>${icon("ArrowRight", 20)}<div><span>修改后</span><code>http://127.0.0.1:<b>7897</b></code></div></div>
      <dl><dt>写入文件</dt><dd>用户级 <code>.gitconfig</code>，只改 <code>github.com</code> 的 HTTPS 代理。</dd>
      <dt>影响范围</dt><dd>所有使用这份设置的项目，包括 IDE 和 Agent 调用的 Git。<br>不改 GitLab、SSH 或 gh 的设置。</dd>
      <dt>覆盖风险</dt><dd>项目设置、环境变量、命令参数或 URL 重写可能改变结果。</dd>
      <dt>如何撤销</dt><dd>退出前可在「变更记录」撤销。不会自动保留恢复点。<br>如果文件已被其他程序修改，不能直接覆盖。</dd></dl>
      <button class="link">${icon("ChevronRight")}查看配置依据和可能读取设置的工具</button>
      <footer><label><i></i>我同意在以上范围内修改 Git 设置</label><div>${action("返回调整")}<button disabled>写入并核对</button></div></footer>
    </section></div>`;
}
const select = (value) =>
  `<button class="select">${value}${icon("ChevronDown")}</button>`;
function lab() {
  return `${title("网络实验室")}<div class="tabs"><span>项目诊断</span><span>配置检查</span><b>网络实验室</b><span>工具清单</span></div>
    <div class="heading"><h2>对比下载速度</h2><span>隔离运行，不更新本机 CLI</span></div>
    <section class="conditions surface">
      <div><b>测试任务</b>${select(`${logo("npm")}Claude Code · npm`)}${select("模拟升级")}<code>2.1.357 → 2.1.358</code></div>
      <div><b>软件源</b>${select("双源对照")}<span>npm 官方源与 npmmirror 镜像</span></div>
      <div><b>代理端口</b><div class="field"><code>127.0.0.1:7897</code>${icon("Pencil")}</div><span>每个源分别测试直连参数和代理参数，共 4 组</span></div>
      <div><b>测试轮数</b>${select("3 轮 · 取中位数")}<span>每次先准备旧版，再用空缓存升级，只计升级耗时</span></div>
    </section>
    <button class="link details">${icon("ChevronRight")}查看测试分组、工具要求和比较条件</button>
    <section class="limit"><div>${icon("TriangleAlert", 18)}<b>需要 24 个阶段，超过每批 12 个阶段的上限</b></div>
    <p>4 组 × 3 轮 × 每次 2 个阶段（准备、升级）</p>
    <div>${action("改为 1 轮")}${action("仅用官方源")}</div></section>
    <div class="start"><div><label>${icon("Download")}实际下载可能超过 1 GB，并占用共享带宽。</label><span>调整后需另行确认下载。每阶段最多 120 秒，可中途停止。</span></div><button disabled>${icon("Play")}开始对照测速</button></div>
    <div class="history">${icon("History", 18)}本地历史记录<span>已关闭</span>${icon("ChevronRight")}</div>`;
}
for (const [key, view] of Object.entries({
  home: home(false),
  ports: home(true),
  confirm: preview(),
  lab: lab(),
})) {
  writeFileSync(
    `${out}/${key}.html`,
    `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><title>FuckTUN · 静态设计稿</title><style>${css}</style><body>${rail(key === "lab")}<main>${view}</main></body></html>`,
  );
}
