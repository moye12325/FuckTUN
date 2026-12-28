<p align="center">
  <img src="src-tauri/icons/icon.png" width="72" height="72" alt="FuckTUN">
</p>
<h1 align="center">FuckTUN</h1>
<p align="center"><strong>给开发工具配代理，不必接管整台电脑。</strong><br>Proxy your tools, not your entire machine.</p>
<p align="center">
  <a href="https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1"><strong>下载 Windows x64 便携预览版 v0.4.1</strong></a> ·
  <a href="docs/USAGE.md">使用手册</a> ·
  <a href="docs/ROADMAP.md">路线图</a> ·
  <a href="README.en.md">English</a>
</p>
<p align="center">
  <a href="https://github.com/moye12325/FuckTUN/actions/workflows/windows.yml"><img src="https://github.com/moye12325/FuckTUN/actions/workflows/windows.yml/badge.svg?branch=main" alt="Windows CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-befa65" alt="MIT License"></a>
</p>

**GitHub 想走代理，GitLab 想直连，npm 已经用了国内镜像，还要不要走代理？**

FuckTUN 是一个 Windows 桌面应用。它读取开发工具已有的配置，让你按域名设置 Git HTTPS 代理，或保持 npm 源不变，先对比两条路径的耗时。**不用 TUN，不改系统代理，也不常驻转发流量。**

![Git HTTPS 规则示例：GitHub 使用本地代理，GitLab 禁用 Git 代理，Gitee 继承默认值](docs/images/git-routing.png)

*早期版本实拍，展示的是用户设置，不是默认规则。这里的「直连」指禁用该主机的 Git 代理，不代表已验证网络出站。*

## 快速开始

1. **解压运行。** 从 [Releases](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1) 下载 ZIP 和 `.sha256`，核对摘要后完整解压。保留同目录的 `WebView2Loader.dll`，双击 `FuckTUN.exe`。需要 WebView2 Runtime，使用 Git 功能需安装 Git for Windows。无需管理员权限。预览版未签名。
2. **先看，不改。** 打开「配置检查」，查看已有代理和冲突提示。使用 Clash Verge Rev 时可检查自动识别的混合端口；也可以手填本机 HTTP 代理端口。FuckTUN 本身不提供代理服务。
3. **试一次预览。** 在「代理规则 → Git HTTPS」选择 `github.com` →「使用本地代理」，查看准备改动的内容。可以直接取消；确认写入后，在「变更记录」中可逆序撤销本次运行最近 20 次写入。

> **退出软件不会还原配置。** 退出后撤销记录会丢失，重要配置请提前备份。仍在使用 v0.4.0 的用户请先升级至 v0.4.1，再运行 npm 冷安装实验，旧版的临时目录与跨站下载限制不够严格。

## 什么时候用它？

| 遇到的问题 | 在 FuckTUN 里怎么做 |
| --- | --- |
| GitHub 很慢，但不想让所有 Git 仓库都走代理 | 在「代理规则」按 HTTPS 主机分别设置。只改 `github.com`，其他主机可以继承原配置。SSH 地址不受影响。 |
| npm 已经用 npmmirror，不想为了测试换回官方源 | 配置符合条件时，选择「软件源中心 → npm → 保持当前源测速」。如果决定绕过代理，可单独预览向 `noproxy` 追加镜像域名，保留原有排除项和 `registry`。 |
| 只想让这次命令用代理 | 打开「临时终端」。代理环境变量只传给新 PowerShell 及其子进程，不改变已打开的 IDE。工具需要支持这些变量。 |
| 想把域名规则交给 Clash Verge Rev | 在「Clash 联动」手动预览当前订阅的前置规则。规则会影响其他经过 Clash 的应用，不会自动切换节点。 |

### 网络实验室：固定目标，再比较耗时

以 Claude Code 为例，选择同一个受支持的公共 npm 源，对比直连和本地代理参数下的**隔离冷安装**或**固定版本升级模拟**。不会升级本机 CLI。单轮只供参考，超时或产物不一致时不推荐路线。

npm 实验目前仅支持 Node.js `22.22.3` + npm `10.9.8`。私有、带认证或无法确认的源不能用于当前源测速。实验需手动启动，可能消耗数百 MB 流量。[测速方法](docs/BENCHMARK.md) · [一次超时的实测记录](docs/LAB-V041.md)

<details>
<summary>查看网络实验室实拍：同一个 NumPy 包，两组下载参数</summary>

![网络实验室：pip 只下载 NumPy wheel，不安装到当前环境](docs/images/lab.png)

这是一次单轮样本，不代表其他网络、包或时段的表现。耗时不是 Clash 实际出站的证据。

</details>

## 支持范围

**覆盖 18 种工具，其中 6 种可编辑用户配置，4 种有内置实验。** [查看完整矩阵与逐项限制](docs/USAGE.md) · [界面实拍](docs/images/matrix.png)

| 工具 | 可修改的用户配置 | 内置实验 |
| --- | --- | --- |
| Git | HTTPS 主机代理 | GitHub / GitLab 浅克隆 |
| npm | 代理、排除列表、公共默认源 | Claude Code、Codex、Gemini CLI 冷安装；Claude Code 升级模拟 |
| pip | 代理、单一全局索引 | 下载 NumPy wheel |
| Conda | 代理、单一 `pkgs/main` 渠道 | 下载索引，不做依赖求解 |
| Cargo、Yarn 2+ | 代理 | — |
| pnpm、Bun、uv、PDM、Poetry、Go、Maven、Gradle、NuGet、.NET CLI、Mamba、Micromamba | 只读，识别范围因工具而异 | — |

**配置与流量是两回事。** 项目文件、环境变量和命令行参数都可能覆盖用户配置。即使默认源绕过了代理，包文件、Git 依赖和安装脚本仍可能访问其他地址。[排查 IDE 中的 Git](docs/USAGE.md#git-in-ide) · [路径验证的边界](docs/LAB-PATHS.md)

## 路线图

- **可下载 · [v0.4.1](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1)**：同一 npm 源对照、Claude Code 隔离升级模拟。
- **已合入，未发布 · [v0.4.2 候选](docs/overnight/2026-12-28/MORNING-REPORT.md)**：Git/npm 用户配置离线复核、npm 换源对 pnpm/Bun 的影响提示、uv 单一索引提示、可选本地测速历史。
- **接下来 · [v0.5 → v0.6](docs/ROADMAP.md)**：先解释同一台机器上不同项目的配置差异，再提供手动体检与逐项修复建议。

## 参与开发

欢迎带着具体场景来：[反馈问题](https://github.com/moye12325/FuckTUN/issues/new?template=bug.md)、[讨论工具适配](https://github.com/moye12325/FuckTUN/issues/8)，或阅读[贡献指南](CONTRIBUTING.md)在 Windows 上运行 Tauri 2 / Rust / React / TypeScript 项目。

请用虚构域名和最小示例复现问题，**不要上传完整配置、令牌、订阅链接或内网地址**。

[MIT License](LICENSE) © 2026 moye12325
