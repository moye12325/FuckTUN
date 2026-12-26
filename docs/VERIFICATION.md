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
