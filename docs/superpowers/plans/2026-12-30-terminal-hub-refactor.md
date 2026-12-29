# Terminal Hub 重构与迭代计划（`feat/terminal-hub`）

> 在独立 worktree（`C:\Users\Kane\.worktrees\FuckTUN-terminal-hub`）中分阶段推进，不合并到主工作区 `main`。每步遵循 `AGENTS.md`：先补失败测试（Red），再做最小实现（Green），隔离目录验证写入/防覆盖/撤销，不触碰真实用户配置或浏览器代理。

基线：`main` @ `6a1ae4a`（`v0.5.0`）。设计依据：[TERMINAL-HUB.md](../../TERMINAL-HUB.md)。

---

## M1 · 终端壳层与统一 `NO_PROXY` 托管核心（后端 + 单测）

目标：补齐 `gh`、`glab`、`curl`、`uv`、`go`、AI CLI 等吃环境变量命令的统一托管底座，覆盖 `pwsh`、`Windows PowerShell`、`Git Bash` 的受控 Profile 区块与 `cmd` 状态发现，同时不干扰浏览器。

- [x] **T1.1 `NO_PROXY` 统一规范化与校验器**（`src-tauri/src/shell.rs`）
  - 合并默认本地回环（`localhost`、`127.0.0.1`、`::1`）、用户自定义直连域名（如 `gitlab.com`、`gitee.com`、内网后缀 `.corp.internal`）与国内镜像域名；去重保序、大小写规范化、拒绝含换行/引号/分号/空白等注入字符。
- [x] **T1.2 受控 Shell Profile 区块无损读写**（`pwsh` / `Windows PowerShell` / `Git Bash`）
  - 使用成对显式标记 `# >>> FuckTUN managed proxy >>>` 与 `# <<< FuckTUN managed proxy <<<`：
    - PowerShell（`pwsh` / `powershell`）：生成 `$env:HTTP_PROXY` / `$env:HTTPS_PROXY` / `$env:ALL_PROXY` / `$env:NO_PROXY`
    - Git Bash（`~/.bashrc`）：生成 `export HTTP_PROXY=...` / `HTTPS_PROXY=...` / `ALL_PROXY=...` / `NO_PROXY=...`
  - 保留用户原有注释、脚本内容、换行符（CRLF/LF）；已有区块幂等替换；停用/移除时完整清除区块且还原用户原内容；检测到单侧残缺标记、重复标记或外部异常内容时拒绝写入。
- [ ] **T1.3 接入 Tauri IPC、`Scan` 状态扫描与 `Manager` 撤销栈**
  - 已复用 `config::Change`（UTF-8/无 BOM/无 NUL/≤ 4 MiB 回读、外部修改拦截、无损撤销）；尚待把各 Shell 可执行文件发现、Profile 托管状态汇总及预览/应用命令接入 `Scan` 与 `main.rs` IPC。
- [x] **T1.4 隔离目录回归验证**
  - `cargo fmt --check` 通过；`cargo test --locked --offline` **121 通过 / 0 失败 / 9 忽略**（含 `shell::tests::*` 6/6，先红后绿）；`node --experimental-strip-types --test scripts/*.test.mjs` **130/130 通过**。未在真实用户 Profile 写入，未做桌面 UI 冒烟。

## M2 · 3 秒轻量连通性探测（后端 + 离线回环单测）

目标：提供不锁死本机 Node / Git 版本、不下载数百 MB 的轻量直连 vs 代理对比探测。

- [ ] **T2.1 预设公共开发目标轻量探测**（`src-tauri/src/probe.rs`）
  - 仅允许白名单公共开发端点（如 `github.com`、`gitlab.com`、`registry.npmjs.org`、`registry.npmmirror.com`、`pypi.org`、`pypi.tuna.tsinghua.edu.cn`），对比直连 vs 本地代理端口（`127.0.0.1:<port>`）的连通性与毫秒耗时，单次超时 6 秒，可取消。
- [ ] **T2.2 纯离线本地回环服务器单测**
  - 用本机临时回环 listener 验证超时、代理连通、直连对比、取消与非白名单拒绝（单元测试绝不发公网请求）。

## M3 · 极简主界面重构（前端 + 双语 + 测试）

目标：将 10 个页面收拢为 3 个直观核心页面 +「高级工具」折叠区，默认不暴露修改 Clash 规则的入口，防止误伤浏览器。

- [ ] **T3.1 新首页：开发终端状态总览**
  - 本地代理入口（自动只读发现 Clash 端口）+ 场景卡片（GitHub、GitLab/内网、Node、Python、终端 Shell 托管）+ 3 秒轻量测通断入口；默认优先展示本机实际用到的工具。
- [ ] **T3.2 统一「分流与源规则」页**
  - 一张直连/代理域名表 + 包管理器「官方源+代理 / 国内镜像+直连」配对切换 + 托管文件总览（一键预览差异、应用、撤销）。
- [ ] **T3.3 高级工具与撤销页**
  - 将项目诊断、配置检查、重度实验室、18 工具详情收纳进高级区；保持现有前端与双语单测全绿。

## M4 · 深化高频工具与终端自检

- [ ] **T4.1 `uv` / `pnpm` 原生可写适配**（逐项先红后绿，守住共享 `.npmrc` 与 `pip.ini` 边界）。
- [ ] **T4.2 可选终端自检模式（`fucktun doctor`）与全量桌面隔离验收**。
