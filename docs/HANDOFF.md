# 接手页 · 本地可离线恢复

2026-12-28 · [夜间执行与断点](overnight/2026-12-28/MISSION.md) · 先读[设计](SOURCE-HUB.md)和[任务](superpowers/plans/2026-12-26-source-hub.md)。

## 当前断点

S1–S7 已接通用户层来源、独立分流与换源、双源实验及保护逻辑。S8 候选包构建、离线回归和解压后桌面冒烟通过，[验证](VERIFICATION.md)和[公开单轮](BENCHMARK.md)记录了 3 个失败样本。`1b3e578` 已发布 [v0.3.0 Windows 预览](https://github.com/moye12325/FuckTUN/releases/tag/v0.3.0)，[CI](https://github.com/moye12325/FuckTUN/actions/runs/52061498541) 通过，GitHub 两份附件 SHA-256 与本地一致，不重复发布。

`feat/v04-js` 包含 [E1](V04-JS.md) 和 [E2](V04-PYTHON.md) 第一段：pnpm/Bun 版本候选、uv/PDM 单一公共索引和 Poetry 发布配置提示。Windows 本地开发包 `portable/v0.4-dev/` 与 v0.3.0 分开放置，开发版还未发布，版本字段留到 E5 更新。

## 下一步

[E3 第一段](V04-GO-JVM.md) 已接入 Go、Maven、Gradle 只读卡片及工具生态筛选。Go 配置探针与桌面验收通过。缺可用 Maven/Gradle CLI，仅做文件合成测试。代码与文档在 [PR #10](https://github.com/moye12325/FuckTUN/pull/10)，以最新提交的 CI 为准。

下一批 E4：先梳理 NuGet 和 dotnet 的共享用户文件、包源映射与认证保护，再做 Mamba/Micromamba 与 Conda 的共享和活动环境。仍按文档→隔离探针→反例→只读接入→桌面验收推进。E1–E3 未做原生写入、完整项目扫描、专属测速；持久历史和 Clash 实际出站也未验证。

## 换窗口或网络中断时

1. 在仓库执行 `git worktree list`、`git status -sb`、`git log -6 --oneline --all`、`git diff --stat`。若主目录只有旧提交，先看 `feat/v04-js` 所在工作树。保留未提交修改，不自动 reset/clean。核对已勾选任务与真实代码、测试。
2. 在含 node_modules 和 Rust 缓存的工作树执行以下 PowerShell 命令。缺依赖时记录阻塞，联网后再装；不要为了通过检查关闭 TLS。GNU 环境如需要先把本机 MinGW bin 放在进程 PATH 前面。测试版本固定以 lock 文件为准。

```powershell
npm.cmd run build
node --experimental-strip-types --test scripts/stats.test.mjs scripts/npm-route.test.mjs
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo test --offline --locked --manifest-path src-tauri/Cargo.toml
# 版本兼容探针需先按 V04-JS.md / V04-PYTHON.md 准备隔离依赖：
node --test scripts/js-compat.probe.mjs
python scripts/python-compat.probe.py -v
# Go 1.27.5 需自行准备，路径可替换
python scripts/go-compat.probe.py src-tauri/target/e3/go/bin/go.exe
# 桌面验收时另执行：
cargo build --locked --release --manifest-path src-tauri/Cargo.toml
pwsh -NoProfile -File scripts/smoke.ps1
```

3. 一次推进一个可复测断点。`--ignored` 可能联网、下载大量依赖，不能混入离线测试。测试配置使用临时 HOME/AppData，不要在真实订阅写入。提交前检查 diff、脱敏、验证记录和任务状态。网络恢复后先核对远端 HEAD、草稿及附件摘要再重试推送或发布。
4. 接手提示词：**阅读 AGENTS.md 和 docs/HANDOFF.md，检查 Git 与工作树，沿首个未完成任务继续。不要自动改用户网络或换源；将已验证与未验证内容分开记录。**
