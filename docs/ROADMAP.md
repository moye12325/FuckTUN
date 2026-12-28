# FuckTUN 路线图

[首页](../README.md) · [使用手册](USAGE.md) · [验收报告](overnight/2026-12-28/MORNING-REPORT.md) · [GitHub Issues](https://github.com/moye12325/FuckTUN/issues)

**目标是回答：在这个项目里执行这条命令，它会读哪份配置、访问哪个源，我该改哪一项？**

换源决定去哪里，代理决定怎么去。识别配置、验证工具读取、测量速度、确认 Clash 实际出站需要各自的证据。缺少证据时显示未知，不替用户改配置。

## 已发布的 Windows 预览版

| 版本 | 解决的问题 | 已交付 |
| --- | --- | --- |
| [v0.1.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.1.0) | 只想让 GitHub 走代理 | Git HTTPS 按主机设置、npm 用户级代理、Clash 手动联动、预览和撤销、浅克隆对照 |
| [v0.2.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.2.0) | 其他开发工具怎么办？ | 网络实验室、临时终端，新增 pip / Conda / Cargo / Yarn 2+ 用户级代理编辑 |
| [v0.3.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.3.0) | 已用镜像，还要不要代理？ | 软件源中心、npm 排除与换源分开预览、双源四组对照，pip / Conda 简单单源切换 |
| [v0.4.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.0) | 每个工具到底支持什么？ | 18 种工具能力矩阵，6 种可修改、4 种有内置实验。新增 12 种为只读识别 |
| [v0.4.1](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1) | 能否不换源就对比一次升级？ | 同一公共 npm 源对比，Claude Code 固定版本隔离升级模拟，准备与升级分开计时，缺样不排名 |

仍在 v0.4.0 的用户请先升级再做 npm 冷安装。参见 [v0.4.1 实验限制](LAB-V041.md)。

## v0.4.2 · 已合入主分支，尚未发布

- [配置检查](EVIDENCE.md)：在已验证的 Git/npm 版本上，按需离线复核部分用户配置。配置写入、工具读到和网络生效分开展示。
- [共享配置](V04-JS.md)：预览 npm 换源时提示可能受影响的 pnpm / Bun；[uv](V04-PYTHON.md) 显示单一用户索引线索。没有开放 pnpm / uv 独立写入。
- [本地测速历史](LAB-HISTORY.md)：默认关闭，用户可清除。保留完整三轮汇总，最多 100 条、7 天；不是跨启动的配置备份。

已完成本地便携候选验收。发布前仍需确认候选范围、目标提交、Windows CI、解压回归与附件校验，不能将本地包当作公开下载。

## 下一步 · 按风险和用户价值排序

### 1. v0.5：先解释项目差异，不写项目文件

[任务 #6](https://github.com/moye12325/FuckTUN/issues/6) · 用户手动选择可信项目，先看 npm 项目 `.npmrc`、环境覆盖，以及 Git remote、`includeIf` 和 URL 重写线索。只读取必要配置，不执行仓库脚本，不自动扫描整块磁盘。

**验收场景**：同一份用户配置，项目 A 使用镜像，项目 B 沿用默认源，再对照一次全局安装。界面要能说明每条结论来自哪一层、哪些仍未检查，以及改用户配置会影响谁。Git 需分清 HTTPS 与 SSH。后续再扩展 Python 环境、锁文件和变更监听；WSL 与容器单独判断。

### 2. 工具深度与实际路径：逐项验证后再开放

- [pnpm → uv · #8](https://github.com/moye12325/FuckTUN/issues/8)：每次选择一个已验证版本和一个公共源场景。先证明 CLI 读到了什么，再做单项预览、修改、冲突保护、撤销和隔离下载。pnpm 不重复接管共享 `.npmrc`，uv 不写 pip 文件。不能复现的能力继续只读。
- [Clash · #7](https://github.com/moye12325/FuckTUN/issues/7)：只考虑用户主动发起的单次公开实验。目前只有[无法唯一归因的反例](LAB-PATHS.md)。若无法把请求唯一对应到出站，继续显示未知；不监控全机连接，不自动选节点。

### 3. v0.6：手动体检，逐项修复

把结果分成**明确冲突、可尝试的性能优化、证据不足**。每项说明影响范围、如何复核和如何撤销。已有规则优先于测速建议，私有或不确定项只解释。不做后台自动换源或跨文件一键写入。

更远的候选包括多订阅策略组映射、SSH 专用配置、Conda 依赖求解、托盘和 CLI，尚未排期。不会引入 TUN、系统代理接管或常驻转发器。

## 规划依据

[软件源设计](SOURCE-HUB.md) · [v0.3 / v0.4 任务清单](superpowers/plans/2026-12-26-source-hub.md) · [后续规划原文](ROADMAP-PROPOSAL-2026-12-28.md) · [开发接手页](HANDOFF.md)
