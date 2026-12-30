# Terminal Hub 重构与迭代计划（`feat/terminal-hub`）

> 在独立 worktree（`C:\Users\Kane\.worktrees\FuckTUN-terminal-hub`）中分阶段推进，不合并到主工作区 `main`。每步遵循 `AGENTS.md`：先补失败测试（Red），再做最小实现（Green），隔离目录验证写入/防覆盖/撤销，不触碰真实用户配置或浏览器代理。

基线：`main` @ `6a1ae4a`（`v0.5.0`）。设计依据：[TERMINAL-HUB.md](../../TERMINAL-HUB.md)。

---

## 2026-12-31 · 收窄为开发工具授权（优先于下方 M1–M4 历史计划）

- [x] B1 固化[产品定位、系统与应用边界、非目标回归门槛](../../TERMINAL-HUB.md)。取消用户级代理变量、Clash 公共规则写入及默认整终端托管方向；不自动清理历史配置。
- [x] B2 从前端入口、IPC 到实际写入、进程与联网点审查当前版本，区分已证实行为和未验证影响。见[审查记录与实跑命令](../../TOOL-SCOPE-REVIEW.md)，未改运行逻辑。

以下按确认顺序整改，以复选框为准；每项先补失败反例，再最小改动、隔离验收。

- [x] B3 关闭新 Clash 写入：先原生拒绝并验证文件未变，再移除所有联动入口；保留回环端口发现。
- [x] B4 收窄 Profile（含自定义清单）与 Agent 注入，保留旧块显式安全移除；临时整窗只作为独立、明确授权的高级操作。
- [x] B5 Git HTTPS 与 npm 先行：预览和确认绑定真实作用范围、共享读者和覆盖条件；补系统、普通应用与项目运行时的非目标测试。
- [x] B6 收回单次 HEAD 速度建议和静态生效断言，验证端口切换、状态码和无后台公网访问；同步中英文与桌面验收。

用户追加交付（保持独立分支，不合并 main）：

- [x] W1 按实测能力更新双语使用手册和 Wiki。
- [x] W2a 更新双语 Pages、合成场景截图、校验示例与站点离线构建。
- [x] W2b 准备：按追加授权长期放行 `feat/terminal-hub` 部署，保留 `main`；增加手动 `node scripts/verify-pages.mjs --live` 验收，离线覆盖 HTTP 200 但内容仍旧的反例。
- [x] W2b 在部署环境放行且下载附件可用后[发布](https://github.com/moye12325/FuckTUN/actions/runs/52826517568)并核对线上双语页面：12 个地址、两份下载摘要及包内 5 个文件均匹配，见[接手页](../../HANDOFF.md)。
- [x] R1a 版本对齐，Windows x64 离线构建、独立解压验收与校验值。
- [x] R1b GitHub Release 发布与远端版本、标签和附件验证。

## M1 · 终端壳层与统一 `NO_PROXY` 托管核心（后端 + 单测）

目标：补齐 `gh`、`glab`、`curl`、`uv`、`go`、AI CLI 等吃环境变量命令的统一托管底座，覆盖 `pwsh`、`Windows PowerShell`、`Git Bash` 的受控 Profile 区块与 `cmd` 状态发现，同时不干扰浏览器。

- [x] **T1.1 `NO_PROXY` 统一规范化与校验器**（`src-tauri/src/shell.rs`）
  - 合并默认本地回环（`localhost`、`127.0.0.1`、`::1`）、用户自定义直连域名（如 `gitlab.com`、`gitee.com`、内网后缀 `.corp.internal`）与国内镜像域名；去重保序、大小写规范化、拒绝含换行/引号/分号/空白等注入字符。
- [x] **T1.2 受控 Shell Profile 区块无损读写**（`pwsh` / `Windows PowerShell` / `Git Bash`）
  - 使用成对显式标记 `# >>> FuckTUN managed proxy >>>` 与 `# <<< FuckTUN managed proxy <<<`：
    - PowerShell（`pwsh` / `powershell`）：生成 `$env:HTTP_PROXY` / `$env:HTTPS_PROXY` / `$env:ALL_PROXY` / `$env:NO_PROXY`
    - Git Bash（`~/.bashrc`）：生成 `export HTTP_PROXY=...` / `HTTPS_PROXY=...` / `ALL_PROXY=...` / `NO_PROXY=...`
  - 保留用户原有注释、脚本内容、换行符（CRLF/LF）；已有区块幂等替换；停用/移除时完整清除区块且还原用户原内容；检测到单侧残缺标记、重复标记或外部异常内容时拒绝写入。
- [x] **T1.3 接入 Tauri IPC、`Scan` 状态扫描与 `Manager` 撤销栈**
  - 已在 `shell.rs` 与 `config.rs` 接入 `pwsh` / `Windows PowerShell` / `Git Bash` / `cmd` 发现、只读脱敏托管状态扫描、`preview_shell` 预览与 20 次 LIFO 撤销栈（复核 `Documents` 目录安全检查）。
- [x] **T1.4 隔离目录回归验证**
  - `cargo fmt --check` 通过；`cargo test --locked --offline` **125 通过 / 0 失败 / 9 忽略**（含 `shell::tests::*` 7/7、`probe::tests::*` 3/3）；`node --experimental-strip-types --test scripts/*.test.mjs` **133/133 通过**。

## M2 · 3 秒轻量连通性探测（后端 + 离线回环单测）

目标：提供不锁死本机 Node / Git 版本、不下载数百 MB 的轻量直连 vs 代理对比探测。

- [x] **T2.1 预设公共开发目标轻量探测**（`src-tauri/src/probe.rs` + `quick_probe` IPC）
  - 仅允许 6 个白名单公共开发端点（`github`、`gitlab`、`npmjs`、`npmmirror`、`pypi`、`tuna`），并发执行隔离环境的 `curl.exe -I` HEAD 探测（6 秒超时，零包体下载），对比直连与本地代理耗时。
- [x] **T2.2 纯离线本地回环服务器单测**
  - 验证非白名单/重复/空列表/0 端口拒绝、curl 指标与超时映射，以及真实本地回环 `TcpListener` 的离线端到端 HEAD 探测（3/3 通过）。

## M3 · 极简主界面重构（前端 + 双语 + 桌面验收）

目标：将 10 个页面收拢为 4 个直观侧栏分区并将高阶旧能力折叠，默认不暴露修改 Clash 规则的入口，防止误伤浏览器。

- [x] **T3.1 新首页：开发终端状态总览**（`Overview.tsx`、`QuickProbe.tsx`、`terminalHub.ts`）
  - 顶部明确「浏览器归 Clash，开发终端归 FuckTUN」与可编辑本地代理端口；内置「3 秒测通断」面板、统一 `NO_PROXY` 直连名单与 `pwsh`/`Windows PowerShell`/`Git Bash`/`cmd` 托管卡片，以及核心工具状态（含 npm 官方源无代理 / 镜像绕代理错配提示）。
- [x] **T3.2 极简导航与高级区折叠**（`main.tsx`、`i18n.ts`、`guide.css`）
  - 侧栏从 6 分区精简为 4 分区（首页 / 开发工具 / 变更记录 / 高级工具）；项目诊断、配置检查、重度实验室、临时终端与 Clash 联动（加注影响浏览器警示）全部收拢进「高级工具」。
- [x] **T3.3 前端测试、Release 构建与隔离桌面实机验收**
  - 新增 `scripts/terminalHub.test.mjs`（3/3 通过），全量 Node **133/133**、生产前端构建、Release 构建通过；对独立打包的 `portable/FuckTUN-terminal-hub-preview/FuckTUN.exe`（SHA-256 `04c691f86c1dfb464e8a04fcca9ee62a67fc2a69c435edc0e5d165b846ea1c82`）执行隔离桌面实机验收：Guided / Cancel / Confirm 3 组及新首页 UI + Git Bash `.bashrc` 预览/写入/无损撤销均通过。

## M4 · 深化高频工具、用户级环境选项与终端自检（已确认，分批验收）

- [ ] **T4.1 可选用户级环境变量（保障 `-NoProfile` Agent 子进程生效）与统一域名分流编辑表**。
- [ ] **T4.2 `uv` / `pnpm` 原生可写适配**（逐项先红后绿，守住共享 `.npmrc` 与 `pip.ini` 边界）。
- [x] **T4.3 终端自检模式（`fucktun doctor`）与更新旧版 `scripts/smoke.ps1` 导航路径以覆盖 8 组全套桌面回归**。

### M4 执行顺序 · 2026-12-30

从 `9202434` 继续，以下拆分优先于大项；大项全部满足才勾选。逐批先红后绿，隔离目录验证，记录真实结果。不开公网探测，不操作真实配置或注册表。

- [x] A1 · 四分区导航脚本与离线契约：修复原 8 组离线桌面路径，加入 Shell 的预览、写入、外改保护与字节撤销，第 9 组也须单独成功标记。
- [x] A2 · 2026-12-31 获准弹窗后，`50af6c1` 独立解压实跑 9 组全部通过。
- [x] A3 · 修复 uv 外改提示后，`bc196be` 解压复验九组 + 临时会话、uv、自定义直连清单，附[六张实机图与限制](../../TERMINAL-ACCEPTANCE.md)。
- [x] B · 收紧 Shell：IPC 不传自定义域名；更新端口保留既有例外；非标准托管区块拒写。先封住风险，不用明文输入框过渡。
- [x] C1 · 前后端共享公共路由清单；高级 Git、Clash 和 npm 排除列表不再直接录入私有域名。Clash 组以序号显示，预览与确认核对原生映射。隔离验证脱敏、变更拦截和字节撤销。
- [x] C2 · 统一规则（原生 .txt 导入，按行号逐目标追加直连例外，不批量覆盖）：私有输入留在原生侧，界面仅使用公共预设、匿名 ID/数量。明确确认才本地持久化，支持清空。保存不等于应用；Git HTTPS 与各 Shell 分别预览、确认、回读和撤销，不承诺各工具 NO_PROXY 语义相同。
- [x] D · `fucktun doctor [--json | --en]`：只诊断当前进程环境、脱敏、离线；进入 Tauri 前返回。Release 隐藏管道实测三种输出均低于 1 秒，交互控制台另验。
- [x] E · 仅启动子终端及 Agent 继承受控环境，覆盖 `-NoProfile`，不改父进程或系统。四终端隐藏进程链通过，Agent 仅模拟，不代表已在真实 Agent 验收。
- [x] F · 先 uv 再 pnpm：各自隔离 CLI 证据、冲突和回退用例齐全才开放原生写入；不借用 pip.ini 或共享 .npmrc。本轮 uv 仅单一公共索引，pnpm 共享影响已证实，保留只读（T4.2 大项未完成）。
- [x] G · HKCU\Environment 默认关闭，本轮只做模拟存储和冲突/撤销设计，不触碰真实注册表。真实启用另设门槛。
- [x] H · 全量离线回归、Windows x64 独立打包与解压复验，更新交接、限制与下一步。只在功能分支提交，不合并不发布。
