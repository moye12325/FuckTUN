<h1 align="center">
  <img src="src-tauri/icons/icon.png" alt="" width="48" height="48" align="absmiddle">
  FuckTUN
</h1>

<p align="center">
  <strong>Windows 开发工具代理与软件源管理器</strong><br>
  只让 GitHub 走代理，或测一测 npm 镜像直连是否更快。无需 TUN，不改系统代理。
</p>

<p align="center">
  <a href="https://github.com/moye12325/FuckTUN/releases/tag/v0.6.0"><img alt="正式版 v0.6.0" src="https://img.shields.io/badge/release-v0.6.0-befa65"></a>
  <a href="https://github.com/moye12325/FuckTUN/actions/workflows/windows.yml"><img alt="Windows CI" src="https://github.com/moye12325/FuckTUN/actions/workflows/windows.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

<p align="center">
  <strong>简体中文</strong> · <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="#安装"><strong>下载与安装 · Windows x64</strong></a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="https://moye12325.github.io/FuckTUN/">官网</a> ·
  <a href="docs/TERMINAL-QUICKSTART.md">使用手册</a> ·
  <a href="docs/ROADMAP.md">路线图</a> ·
  <a href="CONTRIBUTING.md">贡献指南</a>
</p>

<p align="center">
  <img src="docs/images/home-v0.6.0.png" width="100%" alt="首页按工具查看代理与源">
</p>

v0.6.0 · 合成配置实拍 · [预览影响范围](docs/images/preview-v0.6.0.png) · [查看复核结果](docs/images/result-v0.6.0.png) · [旧版 v0.4.1 演示](docs/images/demo.gif)

> **正在测试 feat/terminal-hub？** [v0.7 开发预览上手指南](docs/PREVIEW-07.md) · [离线验收记录](docs/PREVIEW-07-ACCEPTANCE.md)。开发版取消了整窗代理终端，新增端口提示、可选单项恢复点、单站点轻量检查和下载确认。下方安装链接、截图和功能说明仍对应正式版 v0.6.0。

## 功能特性

- **首页与按主机配置 Git**：通过首页向导为 `github.com` 单独设置代理，其他 HTTPS 仓库保持原配置，SSH 不受影响。
- **项目只读诊断（首批）**：手动选择本地可信目录，对照 npm 本地/全局安装与普通 Git 工作树的代理和源声明，不执行项目命令、不写项目文件。
- **独立管理源与代理**：保留 npm 的 `registry`，单独调整 `noproxy`；也可以只换源，不动代理，并提示受影响的 pnpm / Bun 版本。
- **配置复核与安全撤销**：写入和撤销按字节回读，支持受支持版本 Git/npm 的离线复核；预览差异后再写入，有未撤销备份时关闭窗口弹窗确认。
- **对比实际任务耗时**：用同一仓库或软件包对比直连与本地代理；可选本地三轮汇总测速历史（默认关闭）。Claude Code 升级在临时目录中模拟，不更新本机 CLI。
- **按工具授权**：预览共享读者，不写 Clash 公共规则，不给 Agent 注入代理。v0.6.0 的可选临时终端需另行授权，整个窗口及子进程都可能受影响。

## 安装

**Windows x64** · 便携版 · 需要 WebView2 Runtime · 无需管理员权限

[下载 v0.6.0 ZIP][zip] · [SHA-256 校验文件][checksum] · [发布说明][release] · [所有版本][releases]

便携版未签名。将 ZIP 和 `.sha256` 下载到同一目录，在该目录打开 PowerShell：

```powershell
$zip = 'FuckTUN-v0.6.0-windows-x64.zip'
$expected = ((Get-Content "$zip.sha256" -Raw).Trim() -split '\s+')[0]
(Get-FileHash $zip -Algorithm SHA256).Hash -eq $expected
```

仅在结果为 `True` 时继续。完整解压 ZIP，进入 `v0.6.0` 目录，保留 `WebView2Loader.dll` 并运行 `FuckTUN.exe`。

> [!WARNING]
> v0.4.0 对临时工作区和跨站下载的限制不足。请先升级至 v0.6.0（或 v0.4.1 及以上），再运行 npm 冷安装实验。

## 快速开始

**界面语言**：v0.6.0 默认简体中文，可在侧栏切换英文并记住本地选择；部分原生诊断和测速结果仍显示中文。[三分钟上手指南](docs/TERMINAL-QUICKSTART.md)

FuckTUN 不提供代理服务。使用代理前，请先启动本机 HTTP 代理，或使用 Clash Verge Rev 的混合端口。

### 为 GitHub 单独设置代理

1. 确保 Git for Windows 已加入 `PATH`。打开 **首页** 查看 GitHub / GitLab 当前用户层声明，点击 **设置 GitHub 代理**（也可在 **代理规则 → Git HTTPS** 中逐项编辑）。
2. 选择 **使用本地代理** 并核对端口，点击 **预览修改** 对照 `−` 旧值和 `+` 新值。
3. 核对影响范围和差异，点击 **授权以上范围 → 应用并检查**（也可 **返回调整** 取消），写入后可在结果页按需复核 Git 设置或进入 **项目诊断**。

要保留其他主机的设置，不必编辑对应行。**继承**会移除主机级设置，仍可能使用默认代理；**直连**会为该主机写入空代理值。

> [!IMPORTANT]
> **变更记录**可逆序撤销本次运行最近 20 次写入。退出后配置仍然生效，但撤销记录会清空。请提前备份重要配置。

### 不换 npm 源，对比两条路径

在 **软件源中心 → npm** 选择 **保持当前源测速**，在 **网络实验室** 选择任务，点击 **开始对照测速**。此入口要求明确配置了受支持的公共默认源，且没有认证或覆盖冲突。

如果 npmmirror 直连更快，可单独预览向 `noproxy` 追加 `registry.npmmirror.com`，保留现有排除项和 `registry`。

> [开发分支网络实验室指南](docs/LAB-GUIDE.md) · 预览版增加 Git 连接检查、第二套 Node/npm 配对、pnpm / uv / Cargo 公共元数据对照、只读复测建议、SVG 导出和手选环境趋势。以下为正式版能力，不要把元数据检测当成安装测速。

v0.6.0 的 npm 实验仅支持 Node.js `22.22.3` 与 npm `10.9.8`，可能下载数百 MB。单轮仅供参考，超时或产物不一致时不排名。配置和耗时都不能证明 Clash 的实际出站。[测速方法](docs/BENCHMARK.md) · [实验限制](docs/LAB-V041.md)

### 开代理一定更快吗？

B 组里，npm 官方源直连用了 **41.567 秒**，使用本地代理用了 **10.817 秒**。换成 npmmirror，使用代理反而多了 1.119 秒。再看 A 组，官方源的代理请求甚至超时了。

![Claude Code 冷安装两次独立单轮实测，含官方源代理 120 秒超时样本](docs/images/npm-zh.svg)

A、B 是两次独立的单轮冷安装，B 来自 v0.3.0 发布验收。这不是升级测试，也不是开启和关闭 FuckTUN 的对比。图中按请求参数分组，不代表实际出站。[查看原始记录与限制](docs/BENCHMARK.md)

## 支持的工具

v0.6.0 可检查 **18** 种工具的用户层配置线索，其中 **7** 种可编辑用户配置，**4** 种提供内置实验；另支持独立 npm 项目与普通 Git 工作树的只读项目诊断。

| 工具 | 可编辑的用户配置 | 网络实验室 |
| --- | --- | --- |
| Git | HTTPS 主机代理 | GitHub / GitLab 浅克隆 |
| npm | 代理、排除列表、公共默认源 | Claude Code、Codex、Gemini CLI 冷安装；Claude Code 模拟升级 |
| pip | 代理、单一全局索引 | 下载 NumPy wheel |
| Conda | 代理、单一 `pkgs/main` 渠道 | 下载索引，不求解依赖 |
| uv | 已有的单一公共默认索引 | — |
| Cargo | HTTP 代理 | — |
| Yarn 2+ | HTTP / HTTPS 代理 | — |

**只读识别：** pnpm、Bun、PDM、Poetry、Go、Maven、Gradle、NuGet、.NET CLI、Mamba、Micromamba。不同工具可识别的配置项不同。

项目配置、环境变量和命令参数可能覆盖用户设置。[三分钟排错](docs/TERMINAL-QUICKSTART.md) · [Wiki](https://github.com/moye12325/FuckTUN/wiki/Home-zh)

## 构建与开发

项目基于 Tauri 2、Rust、React 和 TypeScript。除运行环境外，还需 Git for Windows、Node.js（CI 使用 `22.22.3`）、npm、Rust stable 和 Windows C++ 构建工具。

以下命令检出发行标签，不依赖默认分支。

```powershell
git clone --branch v0.6.0 https://github.com/moye12325/FuckTUN.git
cd FuckTUN
npm.cmd ci
npm.cmd run tauri dev
```

构建便携版可执行文件：

```powershell
npm.cmd run build
cargo build --locked --release --manifest-path src-tauri/Cargo.toml
```

输出目录为 `src-tauri/target/release/`。开发窗口也会读取用户配置，测试写入请使用隔离环境。

## 参与贡献

欢迎[报告问题][bug]、[提出功能建议][issues]或提交 Pull Request。开发环境、测试命令及提交流程见[贡献指南](CONTRIBUTING.md)。

请使用最小化的虚构配置复现问题，不要公开完整配置、令牌、订阅链接、内网域名或私人路径。

[新手任务][first] · [贡献者][people] · [更新日志](CHANGELOG.md) · [私密安全反馈](SECURITY.md)

## 许可证

本项目采用 [MIT 许可证](LICENSE)。

## 作者立场声明

我明确反对 Anthropic（Claude 的开发公司）及其关联企业、上下游企业、合作伙伴和研究机构使用本项目的代码。我欢迎 Google、OpenAI 及其他开发者使用本项目。

**无法阻止，不代表认同。**

这仅代表我个人的立场，不附加任何许可条件。[阅读完整声明 →](AUTHOR-STATEMENT.md)

[first]: https://github.com/moye12325/FuckTUN/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22
[people]: https://github.com/moye12325/FuckTUN/graphs/contributors
[zip]: https://github.com/moye12325/FuckTUN/releases/download/v0.6.0/FuckTUN-v0.6.0-windows-x64.zip
[checksum]: https://github.com/moye12325/FuckTUN/releases/download/v0.6.0/FuckTUN-v0.6.0-windows-x64.zip.sha256
[release]: https://github.com/moye12325/FuckTUN/releases/tag/v0.6.0
[releases]: https://github.com/moye12325/FuckTUN/releases
[bug]: https://github.com/moye12325/FuckTUN/issues/new?template=bug.md
[issues]: https://github.com/moye12325/FuckTUN/issues
