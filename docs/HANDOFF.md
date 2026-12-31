# 接手页 · 本地可离线恢复

2026-12-28 · [夜间执行与断点](overnight/2026-12-28/MISSION.md) · 先读[设计](SOURCE-HUB.md)和[任务](superpowers/plans/2026-12-26-source-hub.md)。

## 当前断点 · 2026-12-31 `feat/terminal-hub` 独立工作树演进

- **[v0.7 S0](superpowers/plans/2026-12-31-simple-recovery.md)** · 2026-12-31：已核验 ac30a14，node --experimental-strip-types --test scripts/*.test.mjs 179/179；npm.cmd run build、cargo fmt --manifest-path src-tauri/Cargo.toml --check、cargo test --locked --offline --manifest-path src-tauri/Cargo.toml（155 通过 9 忽略）。未测公网，下一步移除整窗启动。
- **[v0.7 S1](superpowers/plans/2026-12-31-simple-recovery.md)** · 2026-12-31：先复现 IPC 仍在注册；移除整窗代理与 Cargo/Yarn 误导按钮，保留工具发现、doctor 与旧配置移除，继承模型仅测试编译。node --experimental-strip-types --test scripts/session.test.mjs scripts/i18n.test.mjs scripts/terminalHub.test.mjs 10 通过；npm.cmd run build、cargo fmt、cargo test --locked --offline --manifest-path src-tauri/Cargo.toml session:: 13 通过。桌面留 S7，下一步首页诊断。
- **[v0.7 S2](superpowers/plans/2026-12-31-simple-recovery.md)** · 2026-12-31：端口异常用例先见缺导出红灯。首页基于扫描值区分不同端口、未找到和暂时连不上；复用 npmSummary 判断，忽略仅本页，手填入口传给向导，未确认端口预览警示。node --experimental-strip-types --test scripts/guidance.test.mjs scripts/i18n.test.mjs scripts/npm*.test.mjs 24 通过、npm.cmd run build 通过。未测公网或代理身份，下一步恢复。
- **[v0.7 S3](superpowers/plans/2026-12-31-simple-recovery.md)** · 2026-12-31：先见缺 Point、Action 与 recovery.ts 的红灯。一个手动保存的 Windows 用户保护恢复点：只支持可精确重建的 GitHub/GitLab、npm proxy/https-proxy 行，启动后预览、范围授权和回读；其他改动仍仅限会话。node --experimental-strip-types --test scripts/recovery.test.mjs scripts/i18n.test.mjs 7 通过；npm.cmd run build、cargo fmt、cargo test --locked --offline --manifest-path src-tauri/Cargo.toml recovery:: 4 通过（含两次独立子进程、外改、损坏、创建/还原）。未测真实配置、不同账户；桌面待 S7。下一步简化引导。
- **[v0.7 S4](superpowers/plans/2026-12-31-simple-recovery.md)** · 2026-12-31：预览使用修改前后标签，保留作用域、覆盖提示与逐次授权，折叠 PATH 候选。Git 回执按回读、复核与端口证据提示重试、核对端口或查覆盖，不等同联网成功。node --experimental-strip-types --test scripts/guidance.test.mjs scripts/i18n.test.mjs 13 通过，npm.cmd run build 通过。未跑桌面/公网；下一步 S5。
- **[v0.7 S5](superpowers/plans/2026-12-31-simple-recovery.md)** · 2026-12-31：GitLab 行筛选 gitlab.com；npm 卡片精确聚焦、可清除。首页分开 Agent 手动对照、可选 HEAD 和下载实验入口。六选一公共探测，前后端拒绝批量。node --experimental-strip-types --test scripts/terminalHub.test.mjs scripts/capabilities.test.mjs scripts/i18n.test.mjs 18 通过；cargo test --locked --offline --manifest-path src-tauri/Cargo.toml probe:: 4 通过（含回环），npm.cmd run build 通过。未运行真实 Agent、公网站点和桌面；下一步 S6。
- **[v0.7 S6](superpowers/plans/2026-12-31-simple-recovery.md)** · 2026-12-31：网络实验室重型任务逐批确认；前后端每批最多 12 阶段，模拟升级占两个。原生票据绑定队列、顺序、端口，逐项消费，取消或新批作废。不承诺限速。补原生扩展门槛。node --experimental-strip-types --test scripts/lab*.test.mjs 25 通过；cargo test --locked --offline --manifest-path src-tauri/Cargo.toml bench:: 20 通过 3 忽略；npm.cmd run build 通过。未公网验证；下一步 S7 桌面与独立包。
- **[v0.7 S7](superpowers/plans/2026-12-31-simple-recovery.md)** · 2026-12-31：完成[本地预览验收](PREVIEW-07-ACCEPTANCE.md)与[上手指南](PREVIEW-07.md)。更新旧文案断言、UIA 下拉与重启恢复场景。node --experimental-strip-types --test scripts/*.test.mjs 183/183；npm.cmd run build、cargo fmt --check、cargo test/build（locked offline，build 用 release）通过，常规 160 通过 9 忽略，另跑离线 CLI 复核 5/5、node scripts/doctor-smoke.mjs 通过。独立解压版 scripts/desktop-suite.ps1 -Run -SkipPublic 同轮 9/9，另跑 smoke.ps1 -SkipPublic 的 VerifySession、VerifyRoutes、VerifyUv 均通过。完整命令、哈希、曾失败场景见验收页。未测真实用户配置、真实 Agent、公网、游戏/浏览器/商店；未发布。下一步用户手测，真实联网另行确认。
- **[桌面改版 D0](superpowers/plans/2026-12-31-desktop-ui-refresh.md)** · 2026-12-31：用户已选方案 B。[四张静态稿与评审记录](design/desktop-b/README.md) · [本地同尺寸对照](design/desktop-b/compare.html)。a034dbc 独立包 `scripts/smoke.ps1 -SkipPublic -CaptureDir …` 的 Guided、History 实拍，另用隔离副本补齐日常首页。`node docs/design/desktop-b/render.mjs`、临时 `src-tauri/target/d0/shots.ps1`、`check.ps1`、`python src-tauri/target/d0/verify.py` 核对四对尺寸和 24 组中文静态布局；`node --experimental-strip-types --test scripts/*.test.mjs` 183/183。未改产品，未验证新界面桌面交互、英文、真实多 DPI、真人体验或公网。**等待用户确认视觉方向后再开始 D1**。
- **D0 评审页尺寸修正** · 2026-12-31：原单图会随页面宽度缩放，改为按 1160 × 788 逻辑像素比较新旧稿。临时 `src-tauri/target/d0/viewer-check/run.ps1` 在隔离 Edge 下验证 930、1440、1920 三种宽度 × 四个场景 × 三种模式，先复现 24 项单图尺寸不符，修正后 36/36 通过。只测评审页，未改产品，视觉评审仍待确认。
- **桌面改版 D1** · 2026-12-31：用户已确认 D0 方案 B，开始改应用。统一六份 CSS 的四档字阶、本地字体和基础控件，侧栏不重复端口，保留撤销入口和语言选择，弹窗关联标题并在卸载前原生关闭。`node --experimental-strip-types --test scripts/desktop-ui.test.mjs` 先 2 失败后 2 通过；`node --experimental-strip-types --test scripts/*.test.mjs` 185 通过，`npm.cmd run build` 通过。此阶段未跑 Rust、桌面、键盘回焦、DPI 或联网测试；D2 需看真实桌面再推广。
- **工作树与隔离约束**：本分支位于独立 worktree `C:\Users\Kane\.worktrees\FuckTUN-terminal-hub`（基于 `main` @ `6a1ae4a`），**不合并到主工作区 `main`**。
- **2026-12-31 产品边界优先**：[只管开发工具，其他网络保持原样](TERMINAL-HUB.md) · [阶段计划](superpowers/plans/2026-12-30-terminal-hub-refactor.md)。终端与 Agent 是调用入口，不是整棵进程树的授权。旧版整窗代理、Profile 写入和 Clash 联动记录不是继续扩展的授权。
- **网络实验室 N8 · 2026-12-31**：[离线验收、实际命令、校验值与未测](LAB-ACCEPTANCE.md) · [中英文指南与隔离实拍](LAB-GUIDE.md)。先补桌面契约红灯，复现 20 秒元数据任务同时显示 120 秒，再修正文案；隔离夹具补齐合成桌面目录与选择器等待。`node --experimental-strip-types --test scripts/*.test.mjs` 179/179、`npm.cmd run build`、Rust fmt、locked offline test（155 通过 / 9 忽略）、release 构建通过。两次独立解压 `scripts/desktop-suite.ps1 -Run -SkipPublic` 各 9/9，含基线、三种资源预览、失败不建议、取消/实际导出 SVG 及环境筛选。只交付本地未签名 `src-tauri/target/n8-delivery/FuckTUN-lab-next-windows-x64.zip`，SHA-256 `84a39859bbb2b5f8d83ae938cf38f8cbf7507729c474f2d7c7c3158f888037e4`。未部署、未发布、未改版本。下一步仅由用户决定是否手动实测公网任务和长任务取消；不推断 Agent 或 Clash 出站，三种新工具原生安装继续关闭。
- **网络实验室 N7 · 2026-12-31**：历史新增按未标记/家庭/办公/移动筛选和按记录顺序的小柱图，失败缺口不计零，详情保留最新在前与 UTC 小时。筛选仅影响视图，标签手选，默认关闭，不增加存储字段。先见筛选、英文红灯；node --experimental-strip-types --test scripts/lab-trend.test.mjs scripts/history.test.mjs scripts/lab-resource.test.mjs 31/31（含关闭、清空、过期、上限和不混组），npm.cmd run build 通过。未采集真实历史；下一步 N8 全量回归和独立包。
- **网络实验室 N6 · 2026-12-31**：只读折叠预览限 Git HTTPS 浅克隆、npm 同源复测，三轮完整可比、可重建基线、节省至少 10% 且 100 ms。双源需四组全可比；npm 还要求代理首跳证据并保护已排除路径。可会话锁定；不调用写入接口，不推断 Git 首跳，不根据历史或元数据推荐。先确认缺模块红灯；node --experimental-strip-types --test scripts/lab*.test.mjs scripts/stats.test.mjs 36/36，npm.cmd run build 通过。成功耗时为合成数据，无公网实测；下一步 N7。
- **网络实验室 N5 · 2026-12-31**：手动选择本地目录导出中英文 SVG。仅传固定任务 ID、计数和完整组耗时，Rust 二次校验并用常量标签绘图；固定盘目录逐级固定，临时文件同步后不覆盖落盘，重名递增。红灯确认模块/渲染不存在；node --experimental-strip-types --test scripts/lab-report.test.mjs 2/2，cargo test --locked --offline --manifest-path src-tauri/Cargo.toml report:: 2/2（含隔离重名保护）、cargo check --locked --offline --manifest-path src-tauri/Cargo.toml、cargo fmt、npm.cmd run build 通过。桌面导出入口及原生选择器待 N8；下一步 N6。
- **网络实验室 N4 · 2026-12-31**：pnpm、uv、Cargo 的已知配置读取不能证明原生安装能隔离共享 .npmrc、额外索引、父目录配置和依赖下载，故原生命令保持关闭。新增系统 curl 固定 HTTPS 资源对照（pnpm 包元数据、PyPI idna JSON、serde 稀疏索引），不跟重定向，20 秒，4 MiB 校验，任务前缀隔离，历史追加代码 28–30。先见缺少预设/取消测试和枚举红灯；node --experimental-strip-types --test scripts/lab-resource.test.mjs scripts/history.test.mjs 29/29、cargo test --locked --offline --manifest-path src-tauri/Cargo.toml bench:: 19 通过 3 忽略、cargo fmt、npm.cmd run build 通过。仅合成响应与命令检查，未请求公网，不等于安装速度；下一步 N5。
- **网络实验室 N3 · 2026-12-31**：复用用户文件严格证据，IPC 只新增三项枚举。明确直连或匹配扫描入口的代理才标为基线；冲突、继承、端口/源不符不推断。重新扫描使上次批次失效。先确认缺模块/方法红灯，node --experimental-strip-types --test scripts/lab-baseline.test.mjs 2/2、cargo test --locked --offline --manifest-path src-tauri/Cargo.toml config::evidence 13 通过 5 忽略、cargo fmt、npm.cmd run build 通过。非实际终端路由，未联网，桌面待 N8；下一步 N4。
- **网络实验室 N2 · 2026-12-31**：新增 npm 代理组实际 TCP 对端证据，准备和升级分开核验。初次观察夹具发现 Socket.connect 会重置写方法，调整校验时序后仅转发固定 CONNECT 头。先见两项 Node 和一项 Rust 失败；最终 `node --experimental-strip-types --test scripts/stats.test.mjs scripts/registry-guard.test.mjs` 36/36、第二组 `node --test scripts/registry-guard.test.mjs` 22/22，`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml bench::` 18 通过 / 3 忽略，`npm.cmd run build` 通过。无公网测速；非 npm/curl、直连及 Clash 出站仍未知。下步 N3。
- **网络实验室 N1 · 2026-12-31**：Node 22.22.3 + npm 10.9.8 和 Node 22.23.5 + npm 10.9.9 两组受控组合。版本错配、跨版本比较与历史混写的 4 个 Node 用例、第二组 guard 及两个 Rust 升级用例先失败。修复后 `node --experimental-strip-types --test scripts/*.test.mjs` 166/166、第二组 `node --test scripts/registry-guard.test.mjs` 21/21；两组隔离执行 `node --no-global-search-paths upgrade.cjs`（scripts/upgrade-research）均返回 0。`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml bench::` 17 通过 / 3 忽略、`npm.cmd run build` 通过。只验证回环合成包，不等于真实公网验证。配置回放不扩权。下步 N2。
- **网络实验室 N0 · 2026-12-31**：[后续阶段与验收](superpowers/plans/2026-12-31-lab-next.md)。本地与远端 `feat/terminal-hub` 基线 `e3e772b`，工作树干净。重新执行 `node --experimental-strip-types --test scripts/*.test.mjs` 163/163、`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml` 150 通过 / 9 忽略。发现两组本地 Node/npm，尚未验证第二组。下一步 N1；不跑公网实验。
- **网络实验室 L3 · 2026-12-31**：[使用说明和隔离桌面截图](LAB-GUIDE.md) · [计划](superpowers/plans/2026-12-31-lab.md)。L1 `2c533d5`，L2 `1a19c1d`。`node --experimental-strip-types --test scripts/*.test.mjs` 163/163；`cargo fmt --manifest-path src-tauri/Cargo.toml --check`、`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml` 150 通过 / 9 忽略。临时仓库用隔离配置执行 `git ls-remote --exit-code <本地合成仓库> HEAD` 与 `rev-parse HEAD` 一致（仅验证命令格式，不是公网 IPC）。`pwsh -NoProfile -File scripts/desktop-suite.ps1 -Run -SkipPublic -Executable src-tauri/target/lab-preview/fucktun.exe -OutputDir src-tauri/target/lab-suite` 9/9。未签名本地包 `src-tauri/target/FuckTUN-lab-preview-windows-x64.zip` SHA-256 `d4158f66c7cd32d2f66dd64944f7bbd5f45b42f453f8d15c3ca4ac827a3582be`，独立解压后校验可执行文件一致，并复跑 `scripts/smoke.ps1 -SkipPublic -VerifyHistory -Executable <解压版>` 通过。未改版本号、未部署或发布。下一步：仅用户主动触发时核验公网 Git、npm 等实际请求、长任务取消与结果；本次无真实速度或出站结论。
- **网络实验室 L2 · 2026-12-31**：任务预览与执行共用队列；按轮交替顺序、区分成功与失败，取消不进入历史。Git 连接检查与浅克隆分开；npm 双源预览标明准备次数。先见 `labRun.ts` 缺失、旧桌面缺少新 Git 入口；实现后 `node --experimental-strip-types --test scripts/lab-run.test.mjs scripts/i18n.test.mjs scripts/lab.test.mjs scripts/stats.test.mjs` 32/32，`npm.cmd run build`、`cargo build --locked --offline --release --manifest-path src-tauri/Cargo.toml` 通过。`pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -VerifyHistory -CaptureDir src-tauri/target/lab-shots -Executable src-tauri/target/lab-preview/fucktun.exe` 通过：隔离 PATH 缺 npm，6 次失败有明确提示，无公网请求。下步 L3 全量回归与说明。
- **网络实验室 L1 · 2026-12-31**：[执行清单](superpowers/plans/2026-12-31-lab.md)。在 Git 浅克隆之外增加两个只查远端 HEAD 的固定任务，15 秒上限，沿用隔离和取消。先见两个 Node 用例失败及 Rust 缺解析器；实现后 `node --experimental-strip-types --test scripts/lab.test.mjs scripts/stats.test.mjs` 17/17，`cargo fmt --manifest-path src-tauri/Cargo.toml`、`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml bench::` 17 通过 / 3 忽略。尚未接 UI；无公网测速、未发版。下步 L2。
- **W2b 收尾 · 2026-12-31（北京时间）**：B1–B6、W1、W2、R1 已交付。以下旧断点中的排队、等待授权等状态已解除。`gh run view 52826517568 --json jobs` 确认构建、发布附件门槛、部署均成功；`gh api repos/moye12325/FuckTUN/deployments/8971684902/statuses` 记录 07:01:34 成功，[官网](https://moye12325.github.io/FuckTUN/) 与 [English](https://moye12325.github.io/FuckTUN/en.html) 来自 `feat/terminal-hub` 的 `61eea33`。`ed1f0a1` 只补验收脚本、测试和断点；`git diff --exit-code ac1f69f HEAD -- src-tauri src package.json package-lock.json site .github/workflows/pages.yml docs/images scripts/build-site.mjs` 无差异。`git ls-remote` 确认主分支仍为 `6a1ae4a`、标签 `v0.6.0` 指向 `1770901`、Wiki HEAD 为 `bbcb081`；部署许可保留 `main` 和 `feat/terminal-hub` 两个精确分支。
  - `node --test scripts/verify-pages.test.mjs scripts/manual.test.mjs scripts/site.test.mjs scripts/showcase.test.mjs` 22/22；`node scripts/verify-pages.mjs --live` 生产站点 12/12 匹配。`Invoke-WebRequest` 从双语页面复核 Wiki 与 [正式版](https://github.com/moye12325/FuckTUN/releases/tag/v0.6.0) 链接，Wiki 正文除顶部导航外与双语指南一致。按页面公开地址下载 ZIP 和校验文件至新隔离目录；`Get-FileHash` 与 `gh api repos/moye12325/FuckTUN/releases/latest` 两项摘要、R1a 原件和校验文件相符。Python `zipfile` 比对 5 个文件逐字节相同，EXE、DLL 均为 x64，EXE 摘要匹配 9 组通过的桌面报告。
  - 本步仅验收及记录，不重复打包或发版，未重跑 Rust 与桌面；沿用 R1a 的离线结果及未测边界（未签名，未做跨机、真实账号、真实配置或系统流量验证）。本轮无待办；未来版本更新站点和工作流中的版本门槛后，按发布提交重新核对线上内容。
- **W2b 准入与验收工具 · 2026-12-31**：按用户追加授权，`gh api -X POST repos/moye12325/FuckTUN/environments/github-pages/deployment-branch-policies -f name=feat/terminal-hub -f type=branch` 后回读仅 `main` 与 `feat/terminal-hub`，长期保留精确分支，未改 `main`、未放行通配符。`gh workflow run pages.yml --ref feat/terminal-hub -f release=v0.6.0` 已提交[发布任务 52826517568](https://github.com/moye12325/FuckTUN/actions/runs/52826517568)（`61eea33`）；`gh run cancel 52822937870` 取消已被完整发布流程替代的旧仅构建任务。`gh run view 52826517568` 构建仍等运行器，不重复触发。先 `node --test scripts/verify-pages.test.mjs` 缺实现失败；再 `node --test scripts/verify-pages.test.mjs scripts/manual.test.mjs scripts/site.test.mjs scripts/showcase.test.mjs` 22/22，`node scripts/build-site.mjs` 通过；按 B2 node 全量 152/152、前端构建通过。`node scripts/verify-pages.mjs` 无参数拒绝联网（退出 2）；`node scripts/verify-pages.mjs --live` 对旧版根页面正确报不一致（退出 1）。下步待发布成功再从同站点内容版本显式执行该命令：逐个比对根路径、中文、英文、JS/CSS/SVG（仅规范换行）和六个二进制资源；再核对 Release 下载和生产部署记录。没有修改应用、发布包或工作流，未重跑 Rust、桌面或公网测速。
- **R1b · 2026-12-31**：[v0.6.0 正式版](https://github.com/moye12325/FuckTUN/releases/tag/v0.6.0) 已发布。`git tag -a v0.6.0`、`git push origin refs/tags/v0.6.0:refs/tags/v0.6.0`、`git ls-remote --tags origin 'refs/tags/v0.6.0*'` 确认剥离后指向 `1770901`（相对已验收的 `ac1f69f` 仅文档变化）。`gh release create v0.6.0 … --verify-tag --draft`，核对上传状态、两项摘要和目标提交后 `gh release edit v0.6.0 --draft=false --latest`。`gh api repos/moye12325/FuckTUN/releases/latest` 确认正式且非预发布；`gh release download v0.6.0 --dir <独立新目录>` 回下载 ZIP 与 .sha256，`Get-FileHash` 均与 R1a 原件一致。未签名，验证边界同 R1a。**下步仅 W2b**：`gh run view 52822937870` 仅构建仍排队；`gh api repos/moye12325/FuckTUN/environments/github-pages/deployment-branch-policies` 仅允许 `main`。未改保护规则，未部署，等待授权或管理员放行 `feat/terminal-hub`；放行后从本分支手动带 `release=v0.6.0` 运行 Pages，确认线上中英文页、下载和截图后再勾选。
- **R1a · 2026-12-31**：W2a `ac1f69f` 已推送，`gh workflow run pages.yml --ref feat/terminal-hub` 仅构建 [52822937870](https://github.com/moye12325/FuckTUN/actions/runs/52822937870) 尚排队。`ac1f69f` 干净树按 B2 node/rust 命令全量 147/147、前端构建、fmt/check、Rust 149 过 / 9 忽略。`cargo build --locked --offline --release --manifest-path src-tauri/Cargo.toml` 通过；只归档 EXE、DLL、LICENSE、双语 QUICKSTART，`Get-FileHash` 核对，独立解压。[包摘要和限制](releases/v0.6.0.md)。在 `portable/accept-v060-ac1f69f` 下以解压件副本运行 `node check/scripts/doctor-smoke.mjs`；在仓库根用解压原件运行 `pwsh -NoProfile -File scripts/desktop-suite.ps1 -Executable <exe> -OutputDir <新目录> -Run -SkipPublic`（9/9）与 `pwsh -NoProfile -File scripts/smoke.ps1 -Executable <exe> -SkipPublic` 分别加 `-VerifySession`、`-VerifyUv`、`-VerifyRoutes` 均过。无公网实验、跨机或真实配置测试。下步 R1b：仅文档提交打标签，检查远端同名标签与附件后正式发布，禁止覆盖同名包；W2b 仍受环境限制。
- **W2 构建 · 2026-12-31**：W1 `3f98f8f` 已推送。Windows / Cargo / npm 版本及双语站点、README 对齐 v0.6.0 候选，发布前不切换生产下载。`node --test scripts/manual.test.mjs scripts/site.test.mjs` 首次 6 红，手动部署保护另 1 红。首次实拍发现旧 Profile 提示遮挡工具，`node --experimental-strip-types --test scripts/terminalHub.test.mjs` 先红后 4 过，移到表后。`npm.cmd run build`、`cargo build --locked --offline --release --manifest-path src-tauri/Cargo.toml`、`pwsh -NoProfile -File scripts/smoke.ps1 -Executable src-tauri/target/release/fucktun.exe -SkipPublic -VerifyGuided -CaptureDir portable/m4tmp/w2-new` 已过。检查三张合成窗口图，`node --test scripts/site.test.mjs scripts/showcase.test.mjs scripts/manual.test.mjs` 17 过，`node scripts/build-site.mjs` 完成。未做生产部署或跨屏浏览器检查。`gh api repos/moye12325/FuckTUN/environments/github-pages/deployment-branch-policies` 仅 main；待明确授权，不改策略。手动分支构建不传 release，等 R1 验证附件后再考虑部署。
- **W1 · 2026-12-31**：B6 `eccf413` 已推送。同步[中文指南](TERMINAL-QUICKSTART.md)与[英文指南](TERMINAL-QUICKSTART.en.md)至 GitHub Wiki 双语首页，旧 0.5 手册保留链接并标记版本。`node --test scripts/manual.test.mjs` 2 红转 2 过。工作树忽略目录内的独立 Wiki 仓库检查 21 页本地链接、`git diff --cached --check`，单独推送并 `git ls-remote origin HEAD` 核实 `bbcb081`。未实测浏览器渲染；v0.6.0 包在 R1 发布。下一步 W2。
- **B6 · 2026-12-31**：B5 `b5f4873` 已推送。首页只展示声明，响应检查移至高级工具 → 配置检查，点击后运行；不再用 HEAD 推荐路线。`node --experimental-strip-types --test scripts/terminalHub.test.mjs` 先缺 probeKey，`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml parses_curl_metrics` 先复现 405 当成功，`node --experimental-strip-types --test --test-name-pattern=defaults scripts/desktop-suite.test.mjs` 先复现旧 Shell 标记。按 B2 node/rust 两组全量 Node 143 过、构建、fmt/check、Rust 149 过 / 9 忽略（含仅回环 HEAD 和 302 不跟随）。`cargo build --locked --offline --release --manifest-path src-tauri/Cargo.toml`、`pwsh -NoProfile -File scripts/desktop-suite.ps1 -Executable src-tauri/target/release/fucktun.exe -OutputDir portable/m4tmp/b6-test01 -Run -SkipPublic` 9/9 过，含新首页、预览授权、撤销与旧块移除。端口切换由组件 key 和离线用例覆盖，未发公网请求，未做真实出站或系统进程抓包。下步 W1/W2/R1；Pages 当前只允许 main，不自行改变保护策略。
- **B5 · 2026-12-31**：B4 `b69c85f` 已推送。预览由原生生成影响范围，列出候选读者和相关环境变量名（不是值或生效判定）。每次新预览重新授权；应用复核令牌、范围、文件与变更。阻止多硬链接写入。`node --experimental-strip-types --test scripts/writeScope.test.mjs` 先 2 红，`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml active_env_scan` 先复现未授权可写、再复现硬链接问题。按 B2 node/rust 两组回归 Node 143 过、构建、fmt/check、Rust 148 过 / 9 忽略。隔离配置验证 Git HTTPS 匹配与 SSH/其他主机反例、npm 共享、读者变化、应用撤销、父子环境和非目标文件哨兵；不等同于启动游戏、商店、浏览器或服务抓包。未跑桌面、公网或真实 Agent。下一步 B6。
- **B4 · 2026-12-31**：B3 `8690ebc` 已推送。原生拒绝 Profile 新增/更新与清单追加，保留显式移除旧块及撤销。移除 Agent 启动目标。高级临时 Shell 需整窗授权，覆盖既有环境另确认；用户在此自行运行的所有子进程仍可继承。修正桌面夹具，含 Base 的 Expect 作用域。先跑 `node --experimental-strip-types --test scripts/session.test.mjs scripts/directRoutes.test.mjs scripts/terminalHub.test.mjs` 3 红，`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml -- active_env_scan fixed_targets_only preview_checks_the_scanned` 3 红、`no_window_scope` 1 红。按 B2 node/rust 命令全量 Node 141 过、构建、fmt/check、Rust 146 过 / 9 忽略，含三种合成旧块移除/恢复、外改保护和无冲突未授权拒绝。未跑桌面、真实 Agent 或公网。下一步 B5。
- **B3 · 2026-12-31**：B1 `30775ce`、B2 `b9c3444` 已分别推送。删除 Clash 扩展定位/修改、规则命中 IPC、策略组和所有联动入口，仅保留 mixed-port 与回环监听检查，不清理历史配置。`node --experimental-strip-types --test scripts/terminalHub.test.mjs`、`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml config::tests::active_env_scan` 先复现 #1 被接受。按 [B2 命令](TOOL-SCOPE-REVIEW.md#4-本轮实跑与缺口) 的 node/rust 两组（不含单跑模拟 Agent）回归：更新旧桌面脚本断言后 Node 141/141、构建、fmt/check、Rust 145 过 / 9 忽略（删除旧规则编辑测试）。有效策略、DIRECT 和删除均拒绝，无 pending，合成扩展字节不变。未跑桌面、真实 Clash 或公网；下一步 B4，桌面在新版打包时总验收。
- **B1–B2 · 2026-12-31 当前断点（仅本地文档）**：`30775ce` 固化产品边界；[架构审查、具体命令与未测项](TOOL-SCOPE-REVIEW.md)对应 `188eb99` 的运行代码。基线关键词、审查文件与路线链接先缺失后补齐；`git diff --check` 和本地文档链接检查。离线 Node 141/141、前端构建、Rust fmt/check、150 过 / 9 忽略；单跑模拟 Agent 继承测试 1/1。旧测试通过不等于已实现隔离。未测真实系统服务、微软商店、游戏、真实 Agent、桌面与公网；未改真实配置、运行逻辑或预览包。
  - **B2 时的计划（历史）**：优先 B3，先用有效 Clash 目标证明后端仍接受写请求，再拒绝新写入并清理多处入口。B4 覆盖 `shell`、`routes` 两条 Profile 路径与 Agent 环境继承；B5 工具共享范围及非目标回归；B6 修正探测及首页。不要沿用历史“继续扩展托管”的任务。
- **T17–18 · 2026-12-31 上一版验收**：已允许弹窗。修复包 `bc196be` 只在本地，使用 `portable/FuckTUN-v0.5.0-terminal-hub-bc196be-windows-x64.zip`，不要与旧包混用。[完整命令、SHA-256、六张应用截图与已知限制](TERMINAL-ACCEPTANCE.md) · [试用指南](TERMINAL-QUICKSTART.md) · [执行矩阵](TERMINAL-MATRIX.md)。T01–18 完成不等于正式发行，后续脚本/文档提交不改变应用程序。
  - **回归**：Node 141/141、`npm.cmd run build`、Rust fmt/check/test（150 过、9 忽略）及离线锁定 Release 通过。解压四文件一致、x64、doctor 双目录验证通过。新包按报告运行 `desktop-suite.ps1 -Run -SkipPublic` 9/9；`smoke.ps1 -SkipPublic` 分别用 `-VerifySession`、`-VerifyUv`、`-VerifyRoutes` 补测，三组通过。Routes 模式保护测试先红后绿。原生文件选择器与目录选择器区分控件并检查目标进程；最后单独复跑 Routes、Session、Project 均过。未动真实配置，未启动真实 Agent、未联网测速、未发布。
  - **旧版待测，非当前优先级**：优先验证无重定向控制台下的 doctor 与已托管 Shell 追加直连的桌面流程；pnpm 11/12 仍需本地可信 CLI 证据。T4.1 用户环境只保留模拟、T4.2 pnpm 只读，不因桌面通过放开真实注册表或共享配置写入。以下为历史记录。
- **T17 · 2026-12-31 首轮实机**：用户已允许弹窗。`50af6c1` 包重新解压核对 SHA-256，`pwsh -NoProfile -File scripts/desktop-suite.ps1 -Run -SkipPublic -Executable <解压程序> -OutputDir portable/t17-01` 9/9 成功。`scripts/smoke.ps1 -SkipPublic -Executable <解压程序> -VerifySession` 的 CMD 冲突取消、确认启动、模拟目标选择项目后取消均通过。`-VerifyUv` 发现外改保留了字节但显示泛化错误；`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml config::tests::active_env_scan` 先红，统一原生提示后全量 Rust 150 过、9 忽略，fmt/check 过。两项新模式拒绝缺少 `-SkipPublic` 或混用模式，Node 141/141，前端构建过。下一步用修复包重跑九组、两项新增与截图，不能把旧包结果算作新包验收。未运行真实 Agent、未写真实配置或注册表、未联网测速。
- **T15–16 · 2026-12-31 早期构建**：`2af2f6e` 为临时启动与继承，`50af6c1` 为工具适配和本次构建代码。`node --experimental-strip-types --test --test-concurrency=2 scripts/*.test.mjs` 140/140，`npm.cmd run build`、`cargo fmt` 检查、离线锁定 check/test/build --release 均过，Rust 150 过、9 忽略。`node scripts/doctor-smoke.mjs` 在构建目录及独立解压目录均过。详见[完整命令与哈希](TERMINAL-ACCEPTANCE.md)、[三分钟试用](TERMINAL-QUICKSTART.md)。仅本地预览包，不上传二进制。
  - **T16 时的限制（已解除）**：不运行桌面应用、选择器或截图。下一步仅在授权后对该构建跑 9 组 `-SkipPublic`、补临时启动与 uv 场景，再做合成截图和正式验收记录。真实 Agent、真实配置写入、注册表与公网不在范围。以页首最新验收为准。
- **T10–14 · 2026-12-31**：[uv 证据](UV-EVIDENCE.md) 与 [pnpm 证据](PNPM-EVIDENCE.md) 含精确复测命令。`node scripts/uv-offline.mjs <本地受信任入口>` 4 正例 + 2 反例；`node --no-global-search-paths --no-addons scripts/pnpm-offline.mjs <本地包目录>` 12 组 24 次查询。uv 0.12.8 只验证显式配置；开放仅限已有单一默认索引。pnpm 10.30.3 与 npm 10.9.8 共享用户源影响已证实，继续只读；11/12 未实跑。`node --experimental-strip-types --test scripts/capabilities.test.mjs` 从 2 失败到 7/7，`npm.cmd run build` 与 `scripts/smoke.ps1` Parser 通过；Base 的 XDG 覆盖应保护 uv，不等于已跑 GUI。
  - Rust `cargo test -j1 --locked --offline --manifest-path src-tauri/Cargo.toml` 分别过滤 `sources::python`（本包 codegen-units=64，12 过）、`sources::js`（6 过）、`config::tests::active_env_scan`（新增 uv 红测后通过，隔离读写/外改/撤销）、`session::user_env_model`（7 过）。用户级环境模拟只编入测试，检查类型、缺失、空值、冲突、跨会话预览和 20 次 LIFO；不提供真实注册表开关。下一步 T15–16 离线回归、便携包与非交互解压验证。
- **T02–09 · 2026-12-31**：`git push origin HEAD:refs/heads/feat/terminal-hub` 同步至 `450c494`。首页与临时终端改用固定目标，新窗口继承代理并合并原有例外；原有代理冲突须另行确认。`node --experimental-strip-types --test scripts/session.test.mjs` 从缺文件失败到 2/2，`npm.cmd run build`、`cargo check -j1 --locked --offline --manifest-path src-tauri/Cargo.toml` 通过。`cargo test -j1 --locked --offline --manifest-path src-tauri/Cargo.toml session::tests -- --nocapture` 从红测到 5/5；修复隔离环境 DLL 搜索、PATHEXT 和 CMD 路径分隔符，四种 Shell 全部实际执行隐藏模拟进程链。未启动真实 Agent、可见交互或公网测试。下一步 F：仅证据达标的工具可写。
- **T01 · 2026-12-31**：从 `51ebbcb` 接手，`git status -sb` 干净且领先远端跟踪分支 6 提交，`git diff 9202434..HEAD --check` 通过。[执行矩阵](TERMINAL-MATRIX.md) 为本轮验收标准；下一步建立功能分支恢复点并推进 M4-E。T17–18 可见验收仍暂停，不启动真实 Agent。
- **M4-D · 当前终端离线自检**：`fucktun.exe doctor [--json | --en]` 在 Tauri 初始化前返回，只读取固定名单的当前进程环境变量。显示本地代理端口、`NO_PROXY` 部分公共站点明确条目与 `*`、常用源变量的公共标签或隐藏状态；不读配置文件、不推断真实流量。见 [终端自检说明](TERMINAL-HUB.md)。旧便携包不支持此命令，可能弹出界面。
  - **先红后绿**：`cargo test -j 2 --locked --offline --manifest-path src-tauri/Cargo.toml doctor::tests` 3/3（参数与退出码、代理和源证据、三种输出脱敏）。`cargo fmt --manifest-path src-tauri/Cargo.toml --check`、`cargo check --locked --offline --manifest-path src-tauri/Cargo.toml`、`cargo build --locked --offline --release --manifest-path src-tauri/Cargo.toml` 通过；`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml` 137 通过、9 忽略。`node --check scripts/doctor-smoke.mjs`、`node scripts/doctor-smoke.mjs` 通过；Windows Release 仅执行 doctor 分支，合成环境隐藏管道，JSON / 中文 / 英文各一次含进程启动 310 / 18 / 18 ms，错误参数返回 2。不是性能保证或网络测试。前端沿用 C2 回归结果。
  - **未测与下一步**：未打开桌面窗口、未检验无重定向控制台附着和各交互 Shell、未生成新版独立包。继续 E 子终端/Agent 受控继承；A2 九组与清单桌面交互待明确允许。未改真实配置或注册表，未开启公网实验。下文为历史断点。
- **M4-C2 · 自定义直连清单**：见 [使用说明](TERMINAL-HUB.md)。在「开发工具 → 代理规则」手动导入本地 `.txt`，界面只使用数量和行号。临时导入、明确确认后明文保存/清空、单独向 Git HTTPS 或已托管的三种 Shell 追加例外互相独立。保存不自动应用，清空不移除已应用规则。未增加常驻同步、自由文本输入或任意域名代理改写。
  - **先红后绿**：原生解析、匿名请求、外部变更和撤销；追加覆盖十六进制 IP 拒绝、存储损坏仍可放弃草稿。合成目录验证 Git 解析及同域保护、三种 Profile 保留端口和旧例外、快照失效、回读及撤销字节一致。`node --experimental-strip-types --test --test-concurrency=2 scripts/*.test.mjs` 137/137；`node node_modules/typescript/bin/tsc --noEmit`、`npm.cmd run build`、`cargo fmt --manifest-path src-tauri/Cargo.toml --check`、`cargo check --locked --offline --manifest-path src-tauri/Cargo.toml` 通过；`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml` 134 通过、9 忽略。
  - **未测与下一步**：未打开桌面程序或文件选择框，未写真实用户配置/注册表、未做公网实验或重新打包。A2 九组及新增清单交互待用户明确允许弹窗后再验。继续 D 离线终端自检；下文为此前阶段记录。
- **M4-C1 · 高级规则隐私边界**：前端和 Rust 共用 `src/publicRoutes.json`。Git、Clash 只从公共域名中选择；npm 排除项改为公共勾选，已有私有列表保持只读，镜像例外仍由原生侧保留原值并追加。Clash 组名、私有域名、关键词、原始命中规则与扩展文件名不回传；`#1` 表示运行配置中第一个策略组，不是组名。预览和确认都核对所选位置与扫描时的名称；不确定对应关系请勿写入。只改了联动入口，未启用自动联动。
  - **离线验证**：先复现前端和原生接受非公开输入，再验证拦截。合成的独立目录验证扫描与预览脱敏、组变更拒绝、扩展写入/外改拦截/撤销后逐字节一致。`node --experimental-strip-types --test --test-concurrency=2 scripts/*.test.mjs` 135/135；`npm.cmd run build`、`cargo fmt --manifest-path src-tauri/Cargo.toml --check`、PowerShell Parser 检查 `scripts/smoke.ps1` 通过；`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml` 132 通过、9 忽略。未写真实配置或注册表，未做公网实验。
  - **当前限制与下一步**：不弹窗，不启动应用或任何交互验收。A2 九组桌面实测待用户明确允许；未做 M4 Release 包，旧 M3 便携包不含这些修改。C1 是过渡限制，不是自定义规则功能完成；C2 先做原生私有输入与匿名 ID、可选保存/清空、逐目标预览与撤销，再继续 D–H。下文为此前阶段断点。
- **M4-B · Shell 安全收口**：首页和临时终端均只传端口与显式选择的公共预设 ID；不勾选只保留回环及已有例外。更新托管端口不覆盖私有列表，移除须显式确认。非本工具可原样重建的区块禁改/禁删。扫描与预览统一目录依据，原生侧绑定路径与内容摘要，防止同内容改道；读取、写入及撤销保护父目录，拒绝重解析点。新窗口仍限 PowerShell，未打开任何交互窗口。
  - **先红后绿**：旧实现接受原始域名、改端口丢失名单、覆盖非标准区块、同字节重定向错误回读；已用合成临时 Profile、目录联接、隐藏 `-NoProfile` 子进程覆盖。`node --experimental-strip-types --test --test-concurrency=2 scripts/*.test.mjs` 134/134；`npm.cmd run build`、`cargo fmt --manifest-path src-tauri/Cargo.toml --check` 通过；`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml` 130 通过、9 忽略。临时文件放工作树内，未写真实配置。
  - **范围**：本批仅收紧 Shell 与临时终端。旧高级 Git/Clash 域名与 npm 手填排除项仍需收口，不能称全局 IPC 已完成。自定义规则的原生输入、保存与定向应用留给 C；未构建新 Release、未跑桌面或公网。
- **M4-A1 · 仅后台验证**：用户明确要求不弹窗，不启动应用、桌面套件、选择器或截图，待允许后再做 A2。限制提出前，旧包 `scripts/smoke.ps1 -SkipPublic -VerifyProject` 已重现旧导航按钮找不到。现修复中英文导航，增加 Shell 场景和可访问名称、去掉异常时 UI 内容转储。`node --experimental-strip-types --test scripts/desktop-suite.test.mjs` 先红后绿 4/4，PowerShell Parser 检查 `scripts/*smoke*.ps1`、`npm.cmd run build` 通过。9 组为脚本目录，不是通过数；旧包不含新按钮名称，不能代替新构建。下一步先 B。
- **M4 已获确认**：从 `9202434` 按重构计划 A–H 分批推进。先恢复桌面验收，再收紧 Shell 隐私与旧规则保护。用户级环境变量只允许模拟，真实配置与公网均不参与验收。
- **已完成交付（M1 + M2 + M3 可运行成品已打包）**：
  - **可运行便携成品**：`C:\Users\Kane\.worktrees\FuckTUN-terminal-hub\portable\FuckTUN-terminal-hub-preview\FuckTUN.exe`（EXE SHA-256 `04c691f86c1dfb464e8a04fcca9ee62a67fc2a69c435edc0e5d165b846ea1c82`，同目录含 `WebView2Loader.dll` 与 `LICENSE`）。
  - **M1（Shell 托管与统一 `NO_PROXY`）**：`src-tauri/src/shell.rs` + `config.rs` 完整接入 `pwsh` / `Windows PowerShell` / `Git Bash` / `cmd` 发现、只读脱敏状态、受控 Profile 预览/写入/外部修改保护/20 次 LIFO 撤销。
  - **M2（3 秒轻量连通性探测）**：`src-tauri/src/probe.rs` + `quick_probe` IPC，6 个白名单公共站点并发轻量 HEAD 探测，零包体下载、不锁死 Node/Git 版本。
  - **M3（极简主界面）**：`src/Overview.tsx`、`src/QuickProbe.tsx`、`src/terminalHub.ts`、`src/main.tsx`、`src/i18n.ts`、`src/guide.css` 收拢为 4 分区侧栏（首页 / 开发工具 / 变更记录 / 高级工具），默认将 Clash 联动折叠进高级工具并标明影响浏览器警示。
  - **实际验证命令与结果（均在 `C:\Users\Kane\.worktrees\FuckTUN-terminal-hub` 执行）**：
    - `node --experimental-strip-types --test scripts/*.test.mjs`：**133/133 通过**（含新增 `scripts/terminalHub.test.mjs` 3/3）
    - `npm.cmd run build`（`tsc --noEmit && vite build`）：**通过**
    - `cargo fmt --manifest-path src-tauri/Cargo.toml --check`：**通过**
    - `cargo test --locked --offline --manifest-path src-tauri/Cargo.toml`：**125 通过 / 0 失败 / 9 忽略**（含 `shell::tests::*` 7/7、`probe::tests::*` 3/3 离线回环实测）
    - `cargo build --locked --offline --release --manifest-path src-tauri/Cargo.toml`：**通过**
    - 隔离桌面实机验收（全新临时 HOME/APPDATA/WebView2）：`scripts/smoke.ps1 -SkipPublic -VerifyGuided`（Standard / Cancel / Confirm 3/3 通过）+ 新首页 UI 与 Git Bash `.bashrc` 预览/写入/无损撤销全通过。
  - **未测项**：尚未对真实用户 Profile 执行写入、未执行公网真实 `3 秒测通断` 联网样本、旧版 `scripts/smoke.ps1` 的 `Project` / `History` / `Base` 子场景尚需按精简后的 4 分区侧栏（「高级工具」）同步导航路径；`uv` / `pnpm` 原生写入与用户级环境变量选项留待 M4。
  - **原 M3 待确认项（以下已由 M4 计划取代）**：（用户级环境变量 vs 纯 Shell Profile、`NO_PROXY` 持久化位置、旧版高级页面的去留与 M4 优先级）后继续迭代。

### 主线 `v0.5.0` 归档基线（2026-12-29）

- **主分支整合完成**：已将 `release/042-readiness` → `feat/project-diagnostics` → `feat/ux-guided-git`（PR #26 已合并）全部有效开发代码合入 `main`；移除了已合入 `main` 的 `FuckTUN-core` worktree 及全部已合并旧分支。明确跳过未合入的本地废弃限制性许可草案 `docs/restricted-license-review`（保留 MIT `LICENSE` 与独立 `AUTHOR-STATEMENT.md`）。
- **v0.5.0 正式发布并核验完成**：标签 `v0.5.0` 指向 `08bdad4`，[主线 Windows CI](https://github.com/moye12325/FuckTUN/actions/runs/52485146314) 通过，[GitHub Release v0.5.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.5.0) 已发布为最新正式版，详见 [v0.5.0 发布与验收记录](releases/v0.5.0.md)。Node **130/130**、前端构建、Rust fmt、Rust **115 通过 / 9 忽略**、隔离 CLI 回放 **5/5**、Release 构建通过；`FuckTUN-v0.5.0-windows-x64.zip`（SHA-256 `c505a15fe9020c33dee8a249d95377b3c3e60b3c2ce0378f4b71127804c942ca`）及 `.sha256` 远端附件摘要与本地完全一致；独立解压四文件哈希一致，`scripts/desktop-suite.ps1 -Run -SkipPublic` 八组桌面场景 **8/8 通过**（EXE SHA-256 `25d0c75ea4ff9086da892881548e6b50fc4b9d5fc828c8a92b3c6df32cb0b2f7`，摘要保留本机 `portable/v0.5.0-desktop-suite-a9e4c971/summary.json`）。中英文 README 和 `site/` 已同步指向 `v0.5.0`（保留原 v0.4.1 截图和 v0.3.0 基准记录，不改名冒充新版截图）。
- **后续恢复执行入口（网络恢复或继续开发时直接从 `main` 切分支）**：
  1. **D06–D07（优先）**：复杂 Git 配置只读解释（`includeIf`、URL 重写、remote 专属规则、多工作树、系统层）及跨层优先级/冲突说明；先补互为反例的只读夹具，未知保持未知，不自动写项目。见 [v0.5 清单](superpowers/plans/2026-12-28-v050-project.md) 和 [边界](V05-PROJECT-DIAGNOSTICS.md)。
  2. **D09**：项目诊断到网络实验室受支持公共任务的授权联动（禁止传递路径/原始 URL/私服/认证目标）。
  3. **D10**：授权文件监听与快照失效通知，重选后注销旧监听。
  4. **v0.5.1**：普通终端、IDE、AI 子进程主动脱敏环境快照对比，见 [v0.5.1 计划](superpowers/plans/2026-12-28-v051-environments.md)。
  5. **未测事项仍保留**：真实个人配置写入、公开测速、Clash 实际出站、真实 IDE/AI 子进程、跨机 DPI 缩放、强杀/断电恢复、4 项联网/真实环境 Rust 忽略测试。

### 历史开发断点（已随主线整合归档）

- **dev.2 阶段收尾**：[完成范围、后续拆分和复现](releases/v0.5.0-dev.2-stage-closeout.md)。新增 `scripts/desktop-suite.ps1`，默认只列场景，显式 `-Run -SkipPublic -Executable ... -OutputDir <新目录>` 才执行。

- [dev.2 夜间任务](overnight/2026-12-29/MISSION.md) · [恢复进度](overnight/2026-12-29/PROGRESS.md) · [三分钟指南](releases/v0.5.0-dev.2.md) · [报告](overnight/2026-12-29/REPORT.md)。

- [x] [路线图](ROADMAP.md)已更新。先看 [v0.4.2 发布门槛](superpowers/plans/2026-12-28-v042-release.md)，再看 [v0.5 清单](superpowers/plans/2026-12-28-v050-project.md)、[边界](V05-PROJECT-DIAGNOSTICS.md)和[矩阵](V05-TEST-MATRIX.md)。

- [x] `release/042-readiness`：[候选验证与未测项](releases/v0.4.2.md)（已随 v0.5.0 一并合入 `main`）。

- [x] `feat/project-diagnostics` · 0.5.0-dev.1：D01–04 npm 只读快照和隔离 CLI 对照、D08 双语入口。[验收报告](releases/v0.5.0-dev.1.md)（已随 v0.5.0 一并合入 `main`）。

## 前期断点

先看[验收报告](overnight/2026-12-28/MORNING-REPORT.md)。截至 [#18](https://github.com/moye12325/FuckTUN/pull/18)，`8ec8926` 已包含 0.4.2 本地便携候选的全部代码，GitHub 发布包仍为 v0.4.1。夜间清单已按证据范围核对，**不要为补速度结论重跑下载**。该历史节点的下一步是手选项目只读对照（#6，现已由 dev.1/dev.2 覆盖首批，见当前断点），其次再评估 pnpm / uv 的生产写入门槛；未获得唯一归因前不读取全局 Clash 流量。

## 作者立场与许可 · 2026-12-28

- [x] 作者确认只表达个人反对意见，不限制 MIT 授权。保留原版 [LICENSE](../LICENSE)，不要合并旧限制性草案 `docs/restricted-license-review`。两版 README 和官网页脚分别链接到[双语声明](../AUTHOR-STATEMENT.md)及其[英文段落](../AUTHOR-STATEMENT.md#english)。
- 验证：`node --test scripts/site.test.mjs scripts/showcase.test.mjs`（先确认两个入口测试失败，补齐后 13 项通过），`node --experimental-strip-types --test scripts/*.test.mjs`（114 项通过）。Edge 无头浏览器检查中英页脚在 320、390、768、1440 px 的链接与宽度，`git hash-object LICENSE` 与 `git rev-parse origin/main:LICENSE` 一致。未在本地重跑桌面构建或公开测速。合并后核对 Pages 和 GitHub 声明入口；产品下一步仍为 #6。

## 项目展示与社区入口 · 2026-12-28

- [x] [中英文官网与素材维护](../site/README.md)、两版 README、v0.4.1 隔离实拍 14 秒 GIF、双语冷安装图、分享卡片。两次独立单轮保留 120 秒超时，不排名；未重新发起公开实验或修改系统代理。
- [x] [更新日志](../CHANGELOG.md)、[安全反馈](../SECURITY.md)、[贡献指南](../CONTRIBUTING.md)、Issue / PR 模板。GitHub 私密报告已核对 `enabled: true`；首次贡献任务 [#22](https://github.com/moye12325/FuckTUN/issues/22)、[#23](https://github.com/moye12325/FuckTUN/issues/23)。
- [x] 首批英语界面：简体中文默认，侧栏切换并保存本地偏好。隔离 WebView2 实机键盘切换、Git 差异预览和取消、软件源中心和实验室、重启保持英文均通过；合成 Git/npm 文件哈希未变。部分动态证据、工具能力和测速结果仍为中文。公开 ZIP 仍为 v0.4.1 中文版，早先的 v0.4.2 便携候选不含本次改动。
- 验证：`node --experimental-strip-types --test scripts/*.test.mjs` 112 项通过，`npm.cmd run build`、`cargo test --locked --offline --manifest-path src-tauri/Cargo.toml`（107 通过、9 忽略）、`cargo build --locked --offline --release --manifest-path src-tauri/Cargo.toml`、`pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic` 通过。GNU 构建最初缺少 dlltool，将 MinGW bin 仅加入构建进程 PATH 后通过。站点在 320–1440 px 抽查，已核对中英内容、截图切换、按需加载演示和 Esc 关闭。
- 后续：核对 Pages 实际部署和分享链接，仓库 Social preview 需单独上传；继续补齐本地化，尤其是原生诊断与实验判定。未发布新版、未重测公开下载和实际出站。产品功能下一步仍为 #6。

## 文档维护 · 2026-12-28

- [x] 整理[中文首页](../README.md)、[英文简介](../README.en.md)、[使用与排查](USAGE.md)、[贡献指南](../CONTRIBUTING.md)和[公开路线图](ROADMAP.md)。初版见 [#20](https://github.com/moye12325/FuckTUN/pull/20)。
- 核对 `gh release list --limit 5`、`gh api repos/moye12325/FuckTUN/releases/tags/v0.4.1` 和 `gh issue list --state open`。`ConvertFrom-Markdown` 检查表格与仓库内链接，Pillow 核对截图裁剪，Node 读取 `src/capabilities.ts` 核对 18 / 6 / 4。`node --experimental-strip-types --test scripts/*.test.mjs` 96 项通过，`git diff --cached --check` 通过。未在本地重跑 Rust、桌面、打包或联网测速。未修改产品代码，下一步仍为 #6。

- [x] 统一中英文 README 的安装、快速开始、工具范围与构建说明，换用已校验的 v0.4.1 便携包实拍（`images/*-v0.4.1.png`）。`gh api repos/moye12325/FuckTUN/git/ref/tags/v0.4.1` 核对标签；两版 PowerShell 摘要代码均通过原包和错误样本验证。临时用户目录下用 UI Automation 走到 Git 预览确认页和 npm 保持当前源测速入口，未确认写入或启动测速，两份配置哈希未变。`ConvertFrom-Markdown` + Python 检查两版标题、表格、链接和图片；Node 核对工具名称及 18 / 6 / 4，`node --experimental-strip-types --test scripts/*.test.mjs` 再次通过 96 项。未在本机重编译、打包或验证联网性能。下一次发版同步两版徽章、附件、校验命令和能力范围；产品下一步仍为 #6。

## 历史交付

S1–S7 已接通用户层来源、独立分流与换源、双源实验及保护逻辑。S8 候选包构建、离线回归和解压后桌面冒烟通过，[验证](VERIFICATION.md)和[公开单轮](BENCHMARK.md)记录了 3 个失败样本。`1b3e578` 已发布 [v0.3.0 Windows 预览](https://github.com/moye12325/FuckTUN/releases/tag/v0.3.0)，[CI](https://github.com/moye12325/FuckTUN/actions/runs/52061498541) 通过，GitHub 两份附件 SHA-256 与本地一致，不重复发布。

`feat/v04-js` 包含 [E1](V04-JS.md) 和 [E2](V04-PYTHON.md) 第一段：pnpm/Bun 版本候选、uv/PDM 单一公共索引和 Poetry 发布配置提示。[E3](V04-GO-JVM.md) 增加 Go、Maven、Gradle；[E4a](V04-DOTNET.md) 和 [E4b](V04-MAMBA.md) 增加 NuGet / dotnet、Mamba / Micromamba。E5 补齐 18 工具矩阵和分组筛选，版本字段为 0.4.0。无独立 NuGet、Maven、Gradle、Mamba、Micromamba CLI 实测；新增 12 工具没有原生写入和专属测速。

## 分批进度

[主线 Windows CI](https://github.com/moye12325/FuckTUN/actions/runs/52202375518) 通过；[v0.4.0 Windows 预览版](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.0) 已发布。标签指向 `c08c0de`，ZIP 和校验文件的 GitHub SHA-256 均与本地一致。

实验室：[设计](LAB-V041.md)、[测试明细与流量](overnight/2026-12-28/TEST-RESULTS.md)。**不要重跑公开 npm 下载**。Node 22.22.3 / npm 10.9.8 是目前唯一跑过隔离请求保护的组合，换版本先补回环和拒绝用例。`scripts/smoke.ps1 -SkipPublic` 可离线验收到 Git 取消之前。v0.4.0 发布说明已添加旧冷安装警示，未换包。

[v0.4.1](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1) 随 [#13](https://github.com/moye12325/FuckTUN/pull/13) 合入 `d8947e4` 后已发布；[主线 CI](https://github.com/moye12325/FuckTUN/actions/runs/52234434106)、本地独立解压及两项附件摘要核对通过。见[验收进度](overnight/2026-12-28/MORNING-REPORT.md)。

`feat/evidence` 对应 [#14](https://github.com/moye12325/FuckTUN/issues/14)：Git/npm 用户层声明、写入/撤销字节回读和离线工具子集回放。配置不等于实际首跳或 Clash 出站，保持未知。[#15](https://github.com/moye12325/FuckTUN/pull/15) 首轮独立评审八项修复后复审和离线回归通过，[最新 PR CI](https://github.com/moye12325/FuckTUN/actions/runs/52243369427) 通过后已合入 `6129e53`。[路径证据边界](LAB-PATHS.md)经 [#16](https://github.com/moye12325/FuckTUN/pull/16) 合入 `f5f604d`。

`feat/shared-impact`：[npm 换源影响](V04-JS.md)、[uv 用户文件提示](V04-PYTHON.md)，不开放新写入。专项夹具见 `scripts/{pnpm,uv}-research/README.md`。[#17](https://github.com/moye12325/FuckTUN/pull/17) 已合入 `5c7e33c`，主线 CI 通过。

`feat/bench-history`：0.4.2 候选包含上述三批和[本地测速历史](LAB-HISTORY.md)。默认关闭；用 `-SkipPublic -VerifyHistory` 做无 Node 离线负控。打包与 CI 核对见[进度](overnight/2026-12-28/PROGRESS.md)。

`feat/v041-lab` [#11](https://github.com/moye12325/FuckTUN/issues/11)：当前 npm 源保持不变对照、Claude Code 升级模拟和可比性；不要把隔离升级当本机全局升级。未验证出站保持未知。

## 换窗口或网络中断时

1. 在仓库执行 `git worktree list`、`git status -sb`、`git log -6 --oneline --all`、`git diff --stat`。若主目录只有旧提交，先检查远端主线和开发工作树。保留未提交修改，不自动 reset/clean。核对已勾选任务与真实代码、测试。
2. 在含 node_modules 和 Rust 缓存的工作树执行以下 PowerShell 命令。缺依赖时记录阻塞，联网后再装；不要为了通过检查关闭 TLS。GNU 环境如需要先把本机 MinGW bin 放在进程 PATH 前面。测试版本固定以 lock 文件为准。

```powershell
npm.cmd run build
node --experimental-strip-types --test scripts/*.test.mjs
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo test --offline --locked --manifest-path src-tauri/Cargo.toml
# 版本兼容探针需先按 V04-JS.md / V04-PYTHON.md 准备隔离依赖：
node --test scripts/js-compat.probe.mjs
python scripts/python-compat.probe.py -v
# Go 1.27.5 需自行准备，路径可替换
python scripts/go-compat.probe.py src-tauri/target/e3/go/bin/go.exe
python scripts/dotnet-compat.probe.py
# 桌面离线验收（省略 -SkipPublic 会发起公开 Git 浅克隆）：
cargo build --locked --release --manifest-path src-tauri/Cargo.toml
pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic
pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -VerifyGit
pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -VerifyTools
pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -VerifyHistory
```

3. 一次推进一个可复测断点。`--ignored` 可能联网、下载大量依赖，不能混入离线测试。测试配置使用临时 HOME/AppData，不要在真实订阅写入。提交前检查 diff、脱敏、验证记录和任务状态。网络恢复后先核对远端 HEAD、草稿及附件摘要再重试推送或发布。
4. 接手提示词：**阅读 AGENTS.md 和 docs/HANDOFF.md，检查 Git 与工作树，沿首个未完成任务继续。不要自动改用户网络或换源；将已验证与未验证内容分开记录。**
