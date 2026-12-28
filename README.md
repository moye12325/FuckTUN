<h1 align="center">
  <img src="src-tauri/icons/icon.png" alt="" width="48" height="48" align="absmiddle">
  FuckTUN
</h1>

<p align="center">
  <strong>Windows 开发工具代理与软件源管理器</strong><br>
  只让 GitHub 走代理，或测一测 npm 镜像直连是否更快。无需 TUN，不改系统代理。
</p>

<p align="center">
  <a href="https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1"><img alt="预览版 v0.4.1" src="https://img.shields.io/badge/preview-v0.4.1-befa65"></a>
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
  <a href="docs/USAGE.md">使用手册</a> ·
  <a href="docs/ROADMAP.md">路线图</a> ·
  <a href="CONTRIBUTING.md">贡献指南</a>
</p>

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/rules-v0.4.1.png">
  <img src="docs/images/demo.gif" alt="只改 GitHub 的代理端口，预览差异，再保持 npm 镜像不变进入对照测速" width="100%">
</picture>

<p align="center">
  <sub>14 秒 · v0.4.1 · 示例配置　|　<a href="docs/images/rules-v0.4.1.png">代理规则</a> · <a href="docs/images/sources-v0.4.1.png">软件源中心</a>　·　<a href="docs/images/lab-v0.4.1.png">网络实验室</a></sub>
</p>

## 功能特性

- **按主机配置 Git**：为 `github.com` 指定代理，其他 HTTPS 仓库可以沿用原配置。SSH 不受影响。
- **独立管理源与代理**：保留 npm 的 `registry`，单独调整 `noproxy`；也可以只换源，不动代理。
- **对比实际任务耗时**：用同一仓库或软件包对比直连与本地代理。Claude Code 升级在临时目录中模拟，不更新本机 CLI。
- **预览配置变更**：读取已有用户配置，写入前展示差异。遇到冲突或不支持的配置时停止写入。
- **临时终端**：只给新 PowerShell 及其子进程设置代理环境变量，不影响已打开的 IDE。
- **Clash Verge Rev 联动**：手动预览并添加当前订阅的域名规则，不自动切换节点。规则也会影响其他经过 Clash 的应用。

## 安装

**Windows x64** · 便携版 · 需要 WebView2 Runtime · 无需管理员权限

[下载 v0.4.1 ZIP][zip] · [SHA-256 校验文件][checksum] · [发布说明][release] · [所有版本][releases]

预览版未签名。将 ZIP 和 `.sha256` 下载到同一目录，在该目录打开 PowerShell：

```powershell
$zip = 'FuckTUN-v0.4.1-windows-x64.zip'
$expected = ((Get-Content "$zip.sha256" -Raw).Trim() -split '\s+')[0]
(Get-FileHash $zip -Algorithm SHA256).Hash -eq $expected
```

仅在结果为 `True` 时继续。完整解压 ZIP，进入 `v0.4.1` 目录，保留 `WebView2Loader.dll` 并运行 `FuckTUN.exe`。

> [!WARNING]
> v0.4.0 对临时工作区和跨站下载的限制不足。请先升级至 v0.4.1，再运行 npm 冷安装实验。

## 快速开始

**界面语言**：v0.4.1 为简体中文。未发布的开发版可在侧栏切换英文，部分诊断和测速结果仍显示中文。

FuckTUN 不提供代理服务。使用代理前，请先启动本机 HTTP 代理，或使用 Clash Verge Rev 的混合端口。

### 为 GitHub 单独设置代理

1. 确保 Git for Windows 已加入 `PATH`。打开 **配置检查** 查看已有配置，再到 **代理规则** 核对本地代理端口。
2. 进入 **代理规则 → Git HTTPS**，在 `github.com` 行点击 **编辑**。
3. 选择 **使用本地代理**，点击 **预览变更**。核对域名和端口，有变更时点击 **确认写入**，也可取消。

要保留其他主机的设置，不必编辑对应行。**继承**会移除主机级设置，仍可能使用默认代理；**直连**会为该主机写入空代理值。

> [!IMPORTANT]
> **变更记录**可逆序撤销本次运行最近 20 次写入。退出后配置仍然生效，但撤销记录会清空。请提前备份重要配置。

### 不换 npm 源，对比两条路径

在 **软件源中心 → npm** 选择 **保持当前源测速**，在 **网络实验室** 选择任务，点击 **开始对照测速**。此入口要求明确配置了受支持的公共默认源，且没有认证或覆盖冲突。

如果 npmmirror 直连更快，可单独预览向 `noproxy` 追加 `registry.npmmirror.com`，保留现有排除项和 `registry`。

npm 实验仅支持 Node.js `22.22.3` 与 npm `10.9.8`，可能下载数百 MB。单轮仅供参考，超时或产物不一致时不排名。配置和耗时都不能证明 Clash 的实际出站。[测速方法](docs/BENCHMARK.md) · [实验限制](docs/LAB-V041.md)

### 开代理一定更快吗？

B 组里，npm 官方源直连用了 **41.567 秒**，使用本地代理用了 **10.817 秒**。换成 npmmirror，使用代理反而多了 1.119 秒。再看 A 组，官方源的代理请求甚至超时了。

![Claude Code 冷安装两次独立单轮实测，含官方源代理 120 秒超时样本](docs/images/npm-zh.svg)

A、B 是两次独立的单轮冷安装，B 来自 v0.3.0 发布验收。这不是升级测试，也不是开启和关闭 FuckTUN 的对比。图中按请求参数分组，不代表实际出站。[查看原始记录与限制](docs/BENCHMARK.md)

## 支持的工具

v0.4.1 可检查 **18** 种工具的配置线索，其中 **6** 种可编辑用户配置，**4** 种提供内置实验。

| 工具 | 可编辑的用户配置 | 网络实验室 |
| --- | --- | --- |
| Git | HTTPS 主机代理 | GitHub / GitLab 浅克隆 |
| npm | 代理、排除列表、公共默认源 | Claude Code、Codex、Gemini CLI 冷安装；Claude Code 模拟升级 |
| pip | 代理、单一全局索引 | 下载 NumPy wheel |
| Conda | 代理、单一 `pkgs/main` 渠道 | 下载索引，不求解依赖 |
| Cargo | HTTP 代理 | — |
| Yarn 2+ | HTTP / HTTPS 代理 | — |

**只读识别：** pnpm、Bun、uv、PDM、Poetry、Go、Maven、Gradle、NuGet、.NET CLI、Mamba、Micromamba。不同工具可识别的配置项不同。

项目配置、环境变量和命令行参数可能覆盖用户设置。[配置文件与支持范围](docs/USAGE.md) · [排查 IDE 中的 Git](docs/USAGE.md#git-in-ide)

## 构建与开发

项目基于 Tauri 2、Rust、React 和 TypeScript。除运行环境外，还需 Git for Windows、Node.js（CI 使用 `22.22.3`）、npm、Rust stable 和 Windows C++ 构建工具。

以下命令检出 `main`，包含尚未发布的 v0.4.2 候选功能。如需构建 v0.4.1，请在 `cd FuckTUN` 后先运行 `git switch --detach v0.4.1`。

```powershell
git clone https://github.com/moye12325/FuckTUN.git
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
[zip]: https://github.com/moye12325/FuckTUN/releases/download/v0.4.1/FuckTUN-v0.4.1-windows-x64.zip
[checksum]: https://github.com/moye12325/FuckTUN/releases/download/v0.4.1/FuckTUN-v0.4.1-windows-x64.zip.sha256
[release]: https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1
[releases]: https://github.com/moye12325/FuckTUN/releases
[bug]: https://github.com/moye12325/FuckTUN/issues/new?template=bug.md
[issues]: https://github.com/moye12325/FuckTUN/issues
