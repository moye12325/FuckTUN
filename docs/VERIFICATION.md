# v0.3 开发版 · 2026-12-27

- 本机 Windows x64，代码断点 `d50f998`；`cargo fmt --check`、`cargo test --offline --locked`（30 通过，4 个需网络或本机环境的测试默认跳过）、`npm.cmd run build`、`cargo build --offline --locked --release` 均通过。复现命令见[接手页](HANDOFF.md)。没有替换 v0.2.0 已发布文件。
- Node 22.22.3 / npm 10.9.8：统计 3 项及 loopback 1 项通过。两个 HTTP 回环端点分别扮演源与不转发的代理；真实 `npm ping` 在追加排除项前命中代理端，追加后命中源端。此测试不涉及公网、HTTPS、真实域名或 Clash。
- 隔离 WebView2 桌面 `scripts/smoke.ps1` 通过：Git、模拟 Clash 与六工具代理流程；npm 换源预览后外部修改阻断、单独换源、追加镜像排除、按相反顺序恢复；pip 与 Conda 独立换源和撤销；切换双源/官方基准、Git 任务取消。使用临时 HOME 和 AppData，未改真实订阅或用户代理。只测试配置文件语义，不等于验证 pip / Conda / Cargo / Yarn 的真实下载路径。
- [公开 Claude Code 单轮对照](BENCHMARK.md)：3/4 成功，完整联网测试失败（官方源本地代理组超时）。未核实 npm 首跳或 Clash 最终出站，未验证 Codex / Gemini 镜像。下次复测应新开完整批次，不拼接旧数据。未满足正式交付门槛。

# v0.2.0 验证记录 · 2026-12-26

- Windows x64，21 项 Rust 离线测试、2 项统计测试。真实 WebView2 界面在临时用户目录验证 Git、npm、模拟订阅、pip、Conda、Cargo、Yarn 的写入；新增四种工具逐项验证撤销。另测临时 PowerShell 子进程变量及测速取消。未在真实用户文件保存配置，未验证所有工具、运行环境和 Clash 出站。
- 网络实验室手动调用后端，两组分别使用独立目录，每组取一次完整对照（秒）。以下仅说明执行路径可用，并非稳定性能结论。npm / pip 没有独立确认首跳。Claude Code 首次直连达到 120 秒超时，表中列重跑的一对；Gemini 首次两组因可选平台依赖判断错误被排除，修正后复测。另用桌面 UI 运行 pip 对照，README 截图来自该次独立测试。

| 目标 | 直连 | 本地代理 | 对照标识 |
|---|---:|---:|---|
| npm Claude Code 冷安装 | 73.931 | 9.832 | 2.1.358 |
| npm Codex 冷安装 | 40.633 | 10.329 | 0.180.0 |
| npm Gemini CLI 冷安装 | 16.197 | 6.458 | 0.74.1 |
| pip NumPy wheel 下载 | 2.660 | 5.054 | 12,580,189 B |
| Conda 官方 Windows 索引下载 | 3.069 | 2.226 | 2,394,176 B |

开发者可单独设置 `$env:FT_TARGETS='pip,conda'` 后运行 `cargo test --locked --manifest-path src-tauri/Cargo.toml lab_network -- --ignored --nocapture`（开发用例代理端口固定为 7897，可能产生下载流量）。应用内端口不固定。

# v0.1.0 验证记录 · 2026-12-26

## 离线与桌面

- Windows x64 本地构建：`npm run build`（含 `tsc --noEmit`）、`cargo test --locked`（12 通过，3 项需显式启用）、`cargo build --locked --release`。CI 另用 Windows runner，不自动访问测速目标。
- `pwsh -NoProfile -File scripts/smoke.ps1`：隔离 HOME、AppData、XDG 和 WebView2 用户目录，用 UI Automation 操作真实桌面程序。修改已有 Git 代理 → 联动模拟的当前订阅 → 撤销两次并比对 Git 原文件 → 新建 npm 配置 → 开始、停止测速。发布 ZIP 解压到独立目录后通过 `-Executable` 指定解压后的程序复测通过。
- 真实用户配置只做读取；检测到本机的 Git、npm 用户文件状态与 Clash 混合端口、策略组、规则。**没有把测试规则写入真实订阅，没有验证真实客户端重载和最终节点。**

## 联网对照

同一台机器，同一公开仓库同一提交。单位为秒。各轮依次执行 GitHub 直连、经 Clash、GitLab 直连、经 Clash。第一次为初版测速引擎，第二、三次在最终构建，期间未更改测速引擎。失败不按零秒或零速处理。

| 公开仓库 | 提交 | pack 字节 | 路径 | 1 | 2 | 3 |
|---|---|---:|---|---:|---:|---:|
| GitHub cli/cli | `0c8853fe` | 16,366,186 | 直连 | 46.037 | 连接失败 | 63.553 |
| GitHub cli/cli | `0c8853fe` | 16,366,186 | 本地代理 | 3.797 | 3.980 | 3.665 |
| GitLab gitlab-org/gitlab-runner | `27dbb258` | 4,556,060 | 直连 | 3.469 | 3.289 | 3.184 |
| GitLab gitlab-org/gitlab-runner | `27dbb258` | 4,556,060 | 本地代理 | 5.652 | 3.435 | 3.110 |

11 个成功样本的 Git 连接日志中首次尝试地址符合预期。GitLab 的中位耗时是直连 3.289 s、经代理 3.435 s，差距很小且有反转。不能从这个结果推断其他网络、节点或仓库的表现。测速不会自动写规则。

### 复现

```powershell
# 在 src-tauri 目录执行。前端需已构建。会发起网络请求。
cargo test --locked -- --ignored --test-threads=1 --nocapture
```

`bench::network` 固定测试端口 7897，按样本输出 `Ok` 或 `Err`；测试进程成功不代表每次网络请求成功。端口不同请在桌面版指定。`bench::timeout` 验证超时退出，`local_scan` 仅做本机只读探测，要求已存在可读的 Clash Verge Rev 运行配置。

## 2026-12-27 · Windows x64 v0.3.0 候选包

- 功能基线 `b9f8947` 的 [Windows CI](https://github.com/moye12325/FuckTUN/actions/runs/52054478144) 通过。更新版本后本地 `npm.cmd run build`、Node 4 项、`cargo fmt --check`、`cargo test --offline --locked`（30 通过，4 忽略）和离线 release 编译通过。
- ZIP 校验后完整解压，`pwsh -NoProfile -File scripts/smoke.ps1 -Executable <解压目录>/FuckTUN.exe` 通过。临时用户目录验证六工具写入、Clash 联动、外部改动阻断、源与路径独立变更、撤销及测速取消。不改本机真实配置。
- 另设 `FT_TARGETS=claude,claude-mirror,codex,codex-mirror,gemini,gemini-mirror` 执行 `cargo test --locked --offline lab_network -- --ignored --nocapture`。**联网断言失败（9/12）**，见[完整结果](BENCHMARK.md)。保留失败，不把联网成功率当成本地软件测试通过率，也不将缺包安装算作有效样本。预览版不保证公共服务可用。

## 2026-12-27 · v0.4 E1 JS 来源候选

- `node --test scripts/js-compat.probe.mjs`：pnpm 10.30.3、11.29.1、12.31.0 和 Bun 1.5.0 共 4 项通过。测试只使用临时 HOME / XDG 目录和回环 HTTP registry，不访问真实软件源，不执行项目脚本。
- `pwsh -NoProfile -File scripts/smoke.ps1`：通过。桌面隔离夹具验证 pnpm 现代 `config.yaml`、Bun `.bunfig.toml` 的只读卡片、私有源降级和没有重复“切换默认源”按钮；并复测 v0.3 的变更冲突、撤销、Clash 联动和测速取消。
- `cargo test --offline --locked`：34 通过、4 忽略；`npm.cmd run build`：通过。
- 尚未做：pnpm / Bun 原生写入、项目级配置、scope 的可编辑映射、Bun 实际安装测速和不同发行版的最终出站验证。

## 2026-12-27 · v0.4 E2 Python 来源候选

- `cargo fmt --check`、`npm.cmd run build`、离线 Rust release 构建通过。Rust 离线测试 37 通过、4 忽略；Node 统计、回环和 JS 版本探针共 8 通过；[Python CLI 配置探针](V04-PYTHON.md) 3 通过。
- `pwsh -NoProfile -File scripts/smoke.ps1 -Executable <开发包内的 FuckTUN.exe>` 通过。独立用户目录验证 uv、PDM 读取各自的候选，Poetry 发布仓库标签不泄露模拟私服；npm、pip、Conda 换源及撤销后对比三个独立文件的哈希，均未变化。未在用户配置上做实验。
- 此为开发检查点，不是 v0.4 发布验收；未验证 uv、PDM、Poetry 的真实下载或项目级优先级。

## 2026-12-27 · v0.4 E3 Go 与 JVM

- `cargo fmt --check`、`npm.cmd run build`、离线 release 构建通过。Rust 离线 44 通过、4 忽略；Node 8 通过，Python 3 通过；[Go 配置探针](V04-GO-JVM.md) 6 项检查通过。没有可用的 Maven、Gradle 命令，未验证真实 JVM 下载。
- `pwsh -NoProfile -File scripts/smoke.ps1 -Executable <开发包内的 FuckTUN.exe>` 通过。初次自动化不支持按下态按钮，按 WebView2 暴露的 Toggle 模式调整后重跑通过。验证 Go / JVM 筛选和恢复全部工具、代理与来源分列、旧功能写入撤销不改 E3 文件、加入私有域及认证后重扫不留旧公共地址，不显示模拟私有标识。截图只捕获使用临时配置的应用窗口。

## 2026-12-28 · v0.4.0 E4 / E5 集成

- Windows x64：`npm.cmd run build`、`cargo fmt --manifest-path src-tauri/Cargo.toml --check`、`cargo test --offline --locked --manifest-path src-tauri/Cargo.toml`（69 通过，4 个网络或环境相关用例仍默认忽略）、离线 release 构建通过。Node 22.22.3 统计/回环/筛选/JS 版本合计 13 通过；Python 系工具 3、Go 6、.NET SDK 10.0.405 显式文件 9 项通过。命令见[接手页](HANDOFF.md)。
- [NuGet / dotnet](V04-DOTNET.md) 与 [Mamba / Micromamba](V04-MAMBA.md) 复用共享声明；无独立 NuGet、Mamba、Micromamba、Maven 或 Gradle CLI 实测。18 工具能力矩阵列出原生编辑 6 种、预设实验 4 种，不将新增 12 款只读适配计作可写。不包含项目分析、自动推荐或出站验证。
- 复核补测合并环境与文件线索、缺少主文件仍有覆盖、受保护代理筛选与完整序列化：合成用户目录的子进程分别使用无活动环境、CONDA_PREFIX、VIRTUAL_ENV；不跟随活动环境目录，非本机代理值不进界面。配置内已有 Git 规则域名、npm 排除列表仍供本人管理，勿分享含私人配置的截图。
- ZIP `797a2992f846b844412b3c3f9fe9c2c212e2c623ef62cfacd3068da0582156ce` 已在独立目录解压并核对四个文件摘要。`scripts/smoke.ps1 -Executable <解压后的程序>` 通过。首次注入 .NET 环境夹具时发现 PowerShell 传空值并未删除环境键，修正测试隔离方式后使用同一 ZIP 重跑通过。覆盖六工具编辑与撤销、模拟订阅恢复、npm 外部冲突、换源与排除拆分、pip/Conda 恢复、独立文件摘要、矩阵筛选、私有内容降级和测速取消。未改真实代理文件或订阅。

- [主线 Windows CI](https://github.com/moye12325/FuckTUN/actions/runs/52202375518) 通过；[v0.4.0 Windows 预览版](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.0) 已发布。标签指向 `c08c0de`，ZIP 和校验文件的 GitHub SHA-256 均与本地一致。

## v0.4.1 · 网络实验室

[隔离协议和边界](LAB-V041.md) · [验证、原始阶段结果与流量预留](overnight/2026-12-28/TEST-RESULTS.md) · [本轮实拍](images/upgrade.png)。与之前的冷安装数据不可混排。回环测试不表明公网可达，公开单轮失败不自动重试。

## Git/npm 配置检查（开发版）

[矩阵及窗口](EVIDENCE.md) · [离线命令与结果](overnight/2026-12-28/TEST-RESULTS.md)。写入/撤销后的字节回读、手动工具子集回放和网络路径证据分层，后两者不能互相替代。

## 实验室路径证据（开发版）

[产品证据上限](LAB-PATHS.md) · [合成反例](../scripts/clash-research/README.md)。仅比较参数组，Git 不再把首次尝试标作首跳；不能把历史记录或时间相似的连接当作出站验证。

### 共享源影响与单一 uv 声明

`node --experimental-strip-types --test scripts/npmPreview.test.mjs` 验证未知层、重复、冲突、代际和分流隔离。`pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic` 使用临时用户目录，核对换源影响和 uv 声明，撤销后检查独立文件。专项夹具及 CLI 边界见 [pnpm](../scripts/pnpm-research/README.md) 和 [uv](../scripts/uv-research/README.md)。

## 0.4.2 本地候选

[历史设计与实拍](LAB-HISTORY.md) · [本批命令与未测项](overnight/2026-12-28/TEST-RESULTS.md)。离线 Rust 107 通过、9 忽略，另单跑 5 个隔离工具复核；Node 96 通过。历史专项必须以 `pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -VerifyHistory` 单独运行，不把离线失败样本当作网络证据。
