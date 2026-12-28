# FuckTUN

**Proxy your tools, not your entire machine.**

不用 TUN，也不改 Windows 系统代理。把 GitHub 交给 Clash，让 GitLab 直连；集中查看、预览、修改和撤销 Git、npm、pip、Conda、Cargo、Yarn 的用户代理。网络实验室对比直连和代理；临时终端给其他读取环境变量的开发工具使用。

**[下载 Windows x64 便携预览版 v0.4.1](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1)** · [使用与排查](#使用与排查) · [设计](docs/DESIGN.md) · [测速协议](docs/BENCHMARK.md) · [路线图](docs/ROADMAP.md) · [任务板](https://github.com/moye12325/FuckTUN/issues)

![网络实验室 · pip 对照](docs/images/lab.png)

![pip 用户规则，使用示例配置](docs/images/pip.png)

*界面使用示例配置。GitHub、GitLab、Gitee 是快捷入口，不是出厂写入的规则。*

> **v0.4.0 用户请暂缓运行 npm 冷安装**：旧版对临时目录上级 workspace 和跨站包体跳转的限制不足。配置管理与此无关。

## 0.4.2 源码中的新功能（不在 v0.4.1 附件中）

[验收报告、实拍和未测范围](docs/overnight/2026-12-28/MORNING-REPORT.md)

- [配置检查 → 工具复核](docs/EVIDENCE.md)：离线核对用户层 Git HTTPS 和 npm 白名单子集，区分文件回读与工具读取；[实际请求路径](docs/LAB-PATHS.md)没有证据就显示未知。
- npm 换源预览明确[对 pnpm / Bun 可能的影响](docs/V04-JS.md)；[uv 单一默认索引](docs/V04-PYTHON.md)仅提示声明，不增加写入入口。
- [本地测速历史](docs/LAB-HISTORY.md)：默认关闭，可清除。仅保留三轮汇总，最多 100 条、7 天。按环境与源分别查看，不跨批次推荐。

## v0.4.1 · 保持当前源测速

在软件源中心找到 npm，点击「保持当前源测速」。只有明确读取到受支持的公共默认源且没有覆盖、认证等阻碍时才会出现入口。不改源、不自动下载。Claude Code 可选择隔离冷安装，或每次从 2.1.357 模拟升级到 2.1.358。不更新你安装的 CLI，也不代表项目或全局更新的速度。

npm 实验目前限 Node 22.22.3 / npm 10.9.8；其他版本仍可管理配置。跨站包体、跳转等会中断实验，镜像可能因此失败。首次公开单轮中一组超时，不据此选路线。[窗口实拍](docs/images/upgrade.png) · [条件和未测事项](docs/LAB-V041.md)

## v0.4.0 · 18 种工具的能力与边界

在「软件源中心 → 工具能力」搜索工具，也可按生态、PATH 或需复核筛选。**18 个工具中 6 个支持原生修改和本次运行内撤销，4 个有内置实验。** 新增的 12 个工具只读；PATH 命中不等于验证过版本、代理或实际出站。Git 按主机管理而非包源，源卡片覆盖另外 17 个工具。

| 工具 | 识别与可修改项 | 实验 | 开发验证（不是本机版本） |
|---|---|---|---|
| Git | 改 HTTPS 域名代理 | 浅克隆 | Git for Windows 2.55.0.windows.3，配置与取消 |
| npm | 改代理、排除、公共默认源 | CLI 冷安装 | 10.9.8 回环、隔离安装 |
| pip | 改代理和单一全局索引 | wheel 下载 | 隔离下载，未记录版本 |
| Conda | 改代理和单一 main | curl 下载索引 | 合成配置，不等同于求解或安装 |
| Cargo、Yarn 2+ | 源线索，只改代理 | — | 合成配置 |
| [pnpm、Bun](docs/V04-JS.md) | 分版本源候选 | — | pnpm 10.30.3 / 11.29.1 / 12.31.0、Bun 1.5.0 |
| [uv、PDM、Poetry](docs/V04-PYTHON.md) | 前两项识别单一公共索引，Poetry 仅提示发布配置 | — | 0.12.8 / 2.30.0 / 2.5.3 配置探针 |
| [Go、Maven、Gradle](docs/V04-GO-JVM.md) | 模块回退、镜像、JVM 代理与排除线索 | — | Go 1.27.5；JVM 仅合成配置 |
| [NuGet、.NET CLI](docs/V04-DOTNET.md) | 共享 NuGet.Config，禁用、映射、认证或多层不猜测 | — | SDK 10.0.405 显式配置查询，未测独立 NuGet CLI 或项目还原 |
| [Mamba、Micromamba](docs/V04-MAMBA.md) | 2.x 共享与独立渠道，冲突不推断优先级 | — | 合成配置，均未实测 CLI |

![真实 Windows 窗口 · 能力矩阵（隔离示例）](docs/images/matrix.png)

[.NET 共享文件示例](docs/images/nuget.png) · [Go 与 JVM 示例](docs/images/go-jvm.png)

## v0.3.0 软件源中心

打开「软件源中心」，先看默认源、证据来源及代理线索。**换源和改路径是两个独立操作**，默认不改。识别范围只含用户层与部分环境变量，并不代表项目、IDE 或全局安装的全部请求。即使已排除镜像域名，包文件、Git 依赖或脚本仍可能走其他路径。

- **npm**：在明确的公共配置下，可单独切换官方源与 npmmirror。识别到镜像和本地代理时，可预览追加 `registry.npmmirror.com` 到 `noproxy`，保留既有排除项，不动 registry。作用域、凭证、非标准配置和环境覆盖会关闭快捷写入。
- **网络实验室 → Claude Code / Codex / Gemini CLI → 双源对照**：官方与镜像分别走直连和本地代理。不会升级本地 CLI。三轮需 12 次冷安装，样本缺失或产物不一致不排名。[单轮实测及限制](docs/BENCHMARK.md)
- **pip / Conda**：识别子命令索引和渠道。仅在已有简单 `[global] index-url` 或唯一显式 `pkgs/main` 时提供官方与清华镜像切换。多源、别名、认证、环境覆盖及其他复杂配置只读；不展开 `defaults`。
- **Cargo / Yarn**：提供源线索，遇到自定义映射、作用域或认证等情况保守处理，不写源。Clash 仅提供手动规则入口，不自动切节点。

[接手页](docs/HANDOFF.md) · [设计与边界](docs/SOURCE-HUB.md) · [开发版验证](docs/VERIFICATION.md)

## 使用与排查

1. 安装 **WebView2 Runtime**；Git 功能需在 PATH 中有 Git for Windows。完整解压发布页的 Windows ZIP，保留 `WebView2Loader.dll` 在同一目录，运行 `FuckTUN.exe`。无需管理员权限。预览版未签名；可用 `Get-FileHash .\FuckTUN-v0.4.1-windows-x64.zip` 对照发布页 SHA-256。
2. **配置检查**：启动只读。检查已有代理、引用或重写提示、进程环境变量。左侧展示从 Clash Verge Rev 的运行文件读到的混合端口；“已监听”只代表本地 TCP 可连接。检测不到时可手填本机 HTTP 代理端口，不要填控制器端口。
3. **网络实验室**：选 GitHub / GitLab 浅克隆、npm 三款 AI CLI 隔离冷安装、pip 下载 NumPy 或 Conda 官方索引下载，执行 1 或 3 轮。仅验证预设的访问路径，不验证当前项目实际走向，不更改用户已安装包。可能产生数百 MB 流量，请看[测速协议](docs/BENCHMARK.md)。
4. **代理规则 → Git HTTPS**：`github.com` 选“使用本地代理”；`gitlab.com` 选“直连”（开发版改称“禁用 Git 代理（空值）”）。每项分别预览、确认。“继承”删除域名级设置，可能仍会走默认代理。自建 GitLab 请添加实际域名。`git@github.com:…` 属于 SSH，不受此设置控制。
5. **代理规则 → npm**：按需编辑用户级 `https-proxy`、`proxy`、`noproxy`。前两项影响工具请求，不是单域名白名单；私有源请先检查排除列表。项目 `.npmrc`、环境、启动参数仍可能覆盖用户文件。
6. **代理规则 → pip / Conda / Cargo / Yarn**：只接管下表的用户级代理项。请先确认私有源、环境变量和其他配置。未安装工具时仍可查看或预配置文件。
7. **临时终端**：打开独立的 Windows PowerShell，在新窗口中运行 `uv sync` 等命令。只给这个进程及子进程设置 HTTP_PROXY / HTTPS_PROXY / ALL_PROXY，追加 NO_PROXY。不会改变已经打开的终端、IDE 或其他服务；原生配置可能优先。PATH 识别 ≠ 验证支持，不读这些变量的工具仍需单独配置。
8. **Clash 联动（可选）**：可把常用包源或 Git 域名加入当前订阅的前置规则，或把可识别的精确 `DOMAIN` 转为 Git 建议。需要先在 Clash 绑定独立的规则扩展。建议先完全退出 Clash，再重新扫描、预览、确认写入，最后重启 Clash 核对。不会改下载文件、强制热重载或替你选节点。规则影响其他进入 Clash 的应用；Git 的空值只表达禁用对应 Git 代理的意图，不证明流量是否经过 Clash。
9. **变更记录**：本次运行内最近 20 次写入可按逆序撤销。退出后内存备份消失，原生配置仍然生效。重要配置请事先自行备份。外部修改后点“重新扫描”；不要同时用多个程序编辑同一文件。

### 原生配置支持范围

| 工具 | 文件 | 写入范围 | 注意 |
|---|---|---|---|
| Git | `~/.gitconfig` | HTTPS 精确主机 | 不是 SSH |
| npm | `~/.npmrc` | proxy、https-proxy、noproxy、公共默认 registry | pnpm 可能共用，未承诺所有版本 |
| pip | `%APPDATA%/pip/pip.ini` | `[global]`、`[install]`、`[download]` 的 proxy | 子命令可覆盖 global；仅简单 global 索引可换源，不改证书 |
| Conda | `~/.condarc` | `proxy_servers` 的 https / http | 目标协议分开；只支持简单块映射，单一 main 可换源 |
| Cargo | `~/.cargo/config.toml` 或 CARGO_HOME 下同名文件 | `[http]` 的 proxy | 遇旧版 config 或 include 不写入 |
| Yarn 2+ | `~/.yarnrc.yml` | httpsProxy、httpProxy | 跳过 networkSettings 和自定义路径，不适用 Yarn Classic |

pip / Conda 会额外检查常见系统和活动环境配置，检测到冲突或无法识别时暂停写入；未穷举所有环境、项目、condarc.d 和启动参数。带认证的值不会直接展示或修改。新建配置再撤销时，空的父目录可能保留。工具级代理不是域名白名单；常用源按钮只是可选的 Clash 规则入口，并非扫描出的私有源。

### 如果 AI 工具内的 Git 仍然不走代理

在 **AI 实际使用的终端和工作目录** 确认远程是 HTTPS，并核对是否使用另一个 Git、不同用户、WSL 或容器。检查仓库级设置、`includeIf`、`insteadOf`、环境变量和命令行 `-c`。当前版本只直接管理上表的原生配置及默认 AppData 路径下当前订阅的规则扩展，不宣称已还原每个进程的完整配置。

- 常见 Git 域名别名（大小写、末尾 `/`、`:443`）、重复项、可解析的同域名引用和 XDG 冲突有防护。路径级、跨仓库条件和系统级规则不能完整判断。仅允许写入本机 HTTP 代理，非本机、带认证或非标准的代理值不直接接管。
- Clash 只读展示可识别的前置域名规则，新增限精确 `DOMAIN`。共享扩展、已有前置域名覆盖、部分 YAML 排版会被拒绝。静态匹配不涵盖动态规则集；请在 Clash 的连接面板确认实际出站。
- 无遥测。勿在 Issues 上传令牌、代理口令、订阅链接、完整配置或带有私人信息的截图。

## 开发与验证

Windows x64，Node.js 22.12+、npm、Rust stable、Windows C++ 构建工具、Git for Windows、WebView2。技术栈：Tauri 2 / Rust / React / TypeScript。默认使用 Windows Rust 工具链；GNU 构建需 MinGW-w64，分发时一起带上生成的 `WebView2Loader.dll`。

```powershell
npm ci
npm run build
node --experimental-strip-types --test scripts/stats.test.mjs
cargo test --locked --manifest-path src-tauri/Cargo.toml
cargo build --locked --release --manifest-path src-tauri/Cargo.toml
pwsh -NoProfile -File scripts/smoke.ps1
```

可用 `npm run tauri dev` 启动开发窗口。GitHub Actions 负责前端、离线测试和 Windows 编译。桌面冒烟测试需要有交互桌面的 Windows 会话，在临时用户目录执行配置写入和撤销，并启动后取消一次公开仓库克隆。不要在当前 shell 点源执行此脚本。联网测试默认忽略，见 [验证记录](docs/VERIFICATION.md)。

[实现计划](docs/superpowers/plans/2026-12-26-desktop.md) · [MIT](LICENSE) © 2026 moye12325
