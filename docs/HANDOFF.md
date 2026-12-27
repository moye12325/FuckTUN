# 接手页 · 本地可离线恢复

2026-12-26 · 最新正式交付基线是 v0.2.0 Windows 预览 `3396730`。v0.3/v0.4 为开发计划，不是发布声明。产品已确认方向，不需要从聊天重新推导。先读 [设计](SOURCE-HUB.md) 和 [任务](superpowers/plans/2026-12-26-source-hub.md)。

## 当前断点

2026-12-27 · `feat/source-hub`。S1（`e419f31`）、S2/S3（`fe1adeb`）已接通 npm、pip、Conda 用户层识别。S4 与 S6 共用同一个只允许固定动作的预览入口，因此提前一起实现并分开测试。npm 追加镜像直连不换源，切换默认源不改代理；作用域、非公开地址、复杂配置和环境覆盖禁止快捷操作。Windows 隔离 smoke 已跑通切换、追加和连续两次撤销；Rust 离线 26 通过、4 忽略。未改真实用户配置。

S5 双源对照已接入。前端构建、统计 3 例、bench 模块 5 例、Windows 隔离 smoke 通过。公开 Claude 单轮成功 3/4，官方代理超时，不能排名，见 [实测记录](BENCHMARK.md)。S7 已接入 Cargo 和 Yarn 只读来源、pip 单 global 索引及 Conda 单 main 渠道切换。S8 本地回归见 [验证](VERIFICATION.md)。保留版本号，未发布；v0.4 未开始。

## 下一步：S8 仍待验收

- 代码断点 `60f537e`（独立写入）、`9629763`（矩阵）、`d50f998`（S7 和桌面冲突用例）。已复核前端构建、离线 Rust 30 项、Node 4 项、Windows smoke。验证时保留旧发布版，开发版可从 release 目录复制 `fucktun.exe`、`WebView2Loader.dll` 和仓库 LICENSE 到单独目录使用。界面标注 v0.3 dev；包版本未升级。
- 单独评估公开样本超时和镜像同步差异。若确认可以消耗流量，PowerShell 设置 `$env:FT_TARGETS='claude,claude-mirror'`，从仓库执行 `cargo test --locked --offline --manifest-path src-tauri/Cargo.toml lab_network -- --ignored --nocapture`。这里的 offline **仅限制 Cargo**，npm 仍联网，固定使用端口 7897。每次运行都独立记录全部结果，不要求代理比直连快，不以超时作为自动换源依据。检查 Windows CI，复核其余预设、发布说明及版本后再决定是否打包发布。
- v0.4 从 E1 开始，先核对 pnpm / Bun 的配置共享和版本差异。未做完整项目扫描、持久历史、实际 Clash 出站验证。

## 换窗口或网络中断时

1. 在仓库执行 `git worktree list`、`git status -sb`、`git log -6 --oneline --all`、`git diff --stat`。若主目录只有旧提交，先看 `feat/source-hub` 所在工作树。保留未提交修改，不自动 reset/clean。核对已勾选任务与真实代码、测试。
2. 在含 node_modules 和 Rust 缓存的工作树执行以下 PowerShell 命令。缺依赖时记录阻塞，联网后再装；不要为了通过检查关闭 TLS。GNU 环境如需要先把本机 MinGW bin 放在进程 PATH 前面。测试版本固定以 lock 文件为准。

```powershell
npm.cmd run build
node --experimental-strip-types --test scripts/stats.test.mjs scripts/npm-route.test.mjs
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo test --offline --locked --manifest-path src-tauri/Cargo.toml
# 桌面验收时另执行：
cargo build --locked --release --manifest-path src-tauri/Cargo.toml
pwsh -NoProfile -File scripts/smoke.ps1
```

3. 一次推进一个可复测断点。`--ignored` 可能联网、下载大量依赖，不能混入离线测试。测试配置使用临时 HOME/AppData，不要在真实订阅写入。提交前检查 diff、脱敏、验证记录和任务状态。网络恢复后先核对远端 HEAD、草稿及附件摘要再重试推送或发布。
4. 接手提示词：**阅读 AGENTS.md 和 docs/HANDOFF.md，检查 Git 与工作树，沿首个未完成任务继续。不要自动改用户网络或换源；将已验证与未验证内容分开记录。**
