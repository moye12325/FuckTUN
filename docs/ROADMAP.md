# FuckTUN 路线图

[首页](../README.md) · [使用手册](USAGE.md) · [开发终端新定位](TERMINAL-HUB.md) · [GitHub Issues](https://github.com/moye12325/FuckTUN/issues)

**新方向（`feat/terminal-hub` 独立工作树演进中）：浏览器归 Clash，开发终端归 FuckTUN。**

不开 TUN、不改系统代理、不干扰浏览器，统一管理 Windows 开发终端（`cmd`、`PowerShell`、`pwsh`、`Git Bash`、AI Agent 子终端及其中运行的各类开发命令）的代理分流、镜像源与配置文件。详见 [产品定位基线](TERMINAL-HUB.md) 与 [重构计划](superpowers/plans/2026-12-30-terminal-hub-refactor.md)。

| 阶段 | 目标 | 核心内容 |
| --- | --- | --- |
| **M1（当前）** | 终端壳层与 `NO_PROXY` 统一托管 | 无损管理 `pwsh` / `Windows PowerShell` / `Git Bash` 受控 Profile 区块与统一 `NO_PROXY` 直连名单，覆盖 `gh`、`glab`、`curl`、`uv`、`go` 等吃环境变量命令 |
| **M2** | 3 秒轻量连通性探测 | 不锁死 Node/Git 版本、不下载大包，快速对比直连 vs 本地代理耗时 |
| **M3** | 主界面大瘦身 | 收拢为「开发终端总览」「分流与源规则」「变更与高级工具」，默认隐藏修改 Clash 规则以免影响浏览器 |
| **M4** | 工具深化与终端自检 | 补齐 `uv` / `pnpm` 等高频工具原生写入，增加终端内自检能力 |

---

## 已发布的 Windows 版本（`main` 基线）

| 版本 | 解决的问题 | 已交付 |
| --- | --- | --- |
| [v0.1.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.1.0) | 只想让 GitHub 走代理 | Git HTTPS 按主机设置、npm 用户级代理、Clash 手动联动、预览和撤销、浅克隆对照 |
| [v0.2.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.2.0) | 其他开发工具怎么办？ | 网络实验室、临时终端，新增 pip / Conda / Cargo / Yarn 2+ 用户级代理编辑 |
| [v0.3.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.3.0) | 已用镜像，还要不要代理？ | 软件源中心、npm 排除与换源分开预览、双源四组对照，pip / Conda 简单单源切换 |
| [v0.4.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.0) | 每个工具到底支持什么？ | 18 种工具能力矩阵，6 种可修改、4 种有内置实验。新增 12 种为只读识别 |
| [v0.4.1](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1) | 能否不换源就对比一次升级？ | 同一公共 npm 源对比，Claude Code 固定版本隔离升级模拟，准备与升级分开计时，缺样不排名 |
| [v0.5.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.5.0) | 如何安全改 GitHub 并看懂项目差异？ | 整合原 v0.4.2 候选（字节回读、Git/npm 隔离复核、pnpm/Bun/uv 提示、本地测速历史、首批双语）与首页引导式 GitHub HTTPS 设置、会话撤销关闭保护、npm 项目/全局对照与普通 Git 工作树只读诊断 |

仍在 v0.4.0 的用户请先升级再做 npm 冷安装。参见 [v0.4.1 实验限制](LAB-V041.md)。

## v0.5.0 已交付范围与剩余项

已合入主分支并随 [v0.5.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.5.0) 发布：

- [配置检查与工具复核](EVIDENCE.md)：字节回读 + 受支持 Git/npm 版本的按需离线复核；配置写入、工具读到和实际出站分开展示。
- [共享配置提示](V04-JS.md)与[本地测速历史](LAB-HISTORY.md)：npm 换源提示 pnpm / Bun 影响、uv 单一用户索引提示、默认关闭的三轮汇总历史、侧栏中英文切换。
- [首页引导与项目只读诊断（D01–D05 / D08 子集）](releases/v0.5.0-dev.2-stage-closeout.md)：GitHub HTTPS 单站向导与关闭撤销保护；手动选择可信目录对照 npm 本地/全局安装与普通 Git 工作树声明。

v0.5 剩余项（留在主分支继续分批推进）：D06–D07（复杂 Git `includeIf`、URL 重写、多工作树及优先级解释）、D09（项目诊断到实验室公共任务的授权联动）、D10（授权文件监听与失效通知）。

## 2026-12-28 · 已确认的版本顺序（持续更新）

| 优先级 | 目标版本 | 交付及门槛 |
| --- | --- | --- |
| 已发布 | [v0.5.0](releases/v0.5.0.md) | 合并 v0.4.2 候选 + GitHub 引导 + npm/普通 Git 首批只读项目诊断（D01–D05 / D08） |
| P0 | [v0.5.x 后续](superpowers/plans/2026-12-28-v050-project.md) | 补齐 D06–D07 复杂 Git 规则与优先级解释、D09 公共任务联动、D10 文件监听 |
| P0 | [v0.5.1](superpowers/plans/2026-12-28-v051-environments.md) | 普通终端、IDE、AI 的主动脱敏快照对比 |
| P1 | v0.5.2 | pnpm、uv 逐版本加深适配；复核、撤销、共享配置保护先于写入 |
| P1 | v0.5.3 | 实验室 2.0：同任务、同版本、同缓存、完整性和失败率；可测才拆阶段 |
| P1 | v0.5.4 | Clash 只读路径：仅单次明确授权的实验，可唯一归因才显示出口 |
| P2 | v0.6 → v0.7 | 手动网络体检 → 场景方案；先看差异、逐项授权、验证和撤销 |
| 后续 | v1.0 | 稳定版；跨平台、容器、WSL 与托盘另评估 |

每个工具独立标注发现、读取、诊断、编辑、工具复核、网络实验、路径验证能力；不能拿识别数量代替深度。持续补齐本地化。优先诊断，不扩充工具数量指标。

## 下一步 · 按风险和用户价值排序

### 1. v0.5：先解释项目差异，不写项目文件

[任务 #6](https://github.com/moye12325/FuckTUN/issues/6) · 用户手动选择可信项目，先看 npm 项目 `.npmrc`、环境覆盖，以及 Git remote、`includeIf` 和 URL 重写线索。只读取必要配置，不执行仓库脚本，不自动扫描整块磁盘。

**2026-12-29 进度**：[v0.5.0](releases/v0.5.0.md) 已合并主分支并发布，涵盖首页、GitHub HTTPS 单站引导、npm 独立项目/全局安装对照、普通 Git 工作树只读声明及双语入口（D01–D05 / D08 子集）。复杂 Git 来源与优先级（D06–D07）、项目到实验室的授权联动（D09）、文件监听（D10）和完整发布矩阵保留在主分支继续分批推进。

**验收场景**：同一份用户配置，项目 A 使用镜像，项目 B 沿用默认源，再对照一次全局安装。界面要能说明每条结论来自哪一层、哪些仍未检查，以及改用户配置会影响谁。Git 需分清 HTTPS 与 SSH。后续再扩展 Python 环境、锁文件和变更监听；WSL 与容器单独判断。

### 2. 工具深度与实际路径：逐项验证后再开放

- [pnpm → uv · #8](https://github.com/moye12325/FuckTUN/issues/8)：每次选择一个已验证版本和一个公共源场景。先证明 CLI 读到了什么，再做单项预览、修改、冲突保护、撤销和隔离下载。pnpm 不重复接管共享 `.npmrc`，uv 不写 pip 文件。不能复现的能力继续只读。
- [Clash · #7](https://github.com/moye12325/FuckTUN/issues/7)：只考虑用户主动发起的单次公开实验。目前只有[无法唯一归因的反例](LAB-PATHS.md)。若无法把请求唯一对应到出站，继续显示未知；不监控全机连接，不自动选节点。

### 3. v0.6：手动体检，逐项修复

把结果分成**明确冲突、可尝试的性能优化、证据不足**。每项说明影响范围、如何复核和如何撤销。已有规则优先于测速建议，私有或不确定项只解释。不做后台自动换源或跨文件一键写入。

更远的候选包括多订阅策略组映射、SSH 专用配置、Conda 依赖求解、托盘和 CLI，尚未排期。不会引入 TUN、系统代理接管或常驻转发器。

## 规划依据

[软件源设计](SOURCE-HUB.md) · [v0.3 / v0.4 任务清单](superpowers/plans/2026-12-26-source-hub.md) · [后续规划原文](ROADMAP-PROPOSAL-2026-12-28.md) · [开发接手页](HANDOFF.md)
