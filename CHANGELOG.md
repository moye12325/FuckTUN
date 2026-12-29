# 更新日志

[下载 Windows x64 预览版](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1) · [使用手册](docs/USAGE.md) · [路线图](docs/ROADMAP.md) · [安全反馈](SECURITY.md)

## 未发布（Unreleased）

### v0.5.0-dev.2 · 开发分支阶段检查点

以下仅在 `feat/ux-guided-git` 开发分支，尚未合并或发布。[阶段收尾与剩余范围](docs/releases/v0.5.0-dev.2-stage-closeout.md) · [三分钟试用](docs/releases/v0.5.0-dev.2.md)

- **易用性**：新增首页、简明导航与 GitHub HTTPS 单站引导；预览只改用户文件的单站规则，保留 GitLab 和 SSH 原况。文件保存、工具隔离复核、项目声明、网络与实际出站分开解释。
- **安全撤销**：复用一次性预览、外部修改保护和本次运行最近 20 次逆序撤销；有备份的会话退出需确认，退出保留设置但丢弃备份。
- **项目诊断**：npm 项目安装与全局安装分别对照默认源及代理声明；普通 Git 工作树只读展示受支持的 origin 类型和用户/项目代理声明。不执行项目命令，不把镜像等同直连。
- **验收维护**：严格拒绝混用 smoke 场景；新增显式离线的八场景执行器、失败即停和 JSON 摘要。无交互桌面的 CI 仅验证执行器契约，不冒充桌面验收。

### v0.4.2 · 主分支候选

**主分支源码版本为 v0.4.2，尚未发布。** 本地便携候选已完成[隔离验收](docs/overnight/2026-12-28/MORNING-REPORT.md)，下列变更不在 v0.4.1 下载包中。

- **配置检查**：写入和撤销后按字节回读文件。新增[工具复核](docs/EVIDENCE.md)，可手动离线检查受支持版本的 Git 和 npm 如何读取部分用户设置。文件一致、工具读到都不能证明[实际请求路径](docs/LAB-PATHS.md)或 Clash 出站。
- **软件源中心**：npm 换源预览会提示[哪些 pnpm 或 Bun 版本可能受影响](docs/V04-JS.md)；[uv](docs/V04-PYTHON.md) 可提示用户文件中的单一默认索引声明。pnpm、Bun 和 uv 仍为只读。
- **网络实验室**：新增可清除的[本地测速历史](docs/LAB-HISTORY.md)，默认关闭。只保存完整三轮的汇总，最多 100 条、保留 7 天。关闭记录不会删除已有历史。
- **界面语言**：侧栏可切换简体中文与英文，记住本地选择。覆盖导航和主要操作，部分工具诊断和实验结果尚未翻译。
- **文档**：补充[英文首页](README.en.md)、使用与排查说明，以及 v0.4.1 实拍和下载校验步骤。

## [v0.4.1](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1) · Windows 预览版

- 保持已识别的受支持 npm 公共源不变，对照直连与本地代理。可在临时目录模拟 Claude Code 固定版本升级，准备与升级分开计时，不更新本机 CLI。样本不完整时不排名。
- 收紧 npm 实验的工作区和请求限制，拒绝跨站下载与跳转。仅支持 Node.js 22.22.3 和 npm 10.9.8。[实验条件与限制](docs/LAB-V041.md)

## [v0.4.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.0) · Windows 预览版

> **请勿在此版本运行 npm 冷安装实验。** 临时工作区和跨站下载限制不足，请先升级到 v0.4.1。

- 新增工具能力矩阵和分组筛选。可检查 18 种工具，其中 6 种支持编辑用户配置，4 种有内置实验。新增的 12 种工具均为只读识别。

## [v0.3.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.3.0) · Windows 预览版

- 新增软件源中心。npm 可分别预览代理排除与默认源变更；pip 和 Conda 支持简单单源切换。
- 新增 npm 官方源与镜像各走直连和本地代理的四组对照。[单轮验收](docs/BENCHMARK.md)有失败样本，不能据此推荐路径。

## [v0.2.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.2.0) · Windows 预览版

- 新增网络实验室和临时终端。临时代理环境只影响新开的终端及其子进程。
- 新增 pip、Conda、Cargo 和 Yarn 2+ 用户级代理编辑。

## [v0.1.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.1.0) · Windows 预览版

- 支持按主机设置 Git HTTPS 代理、编辑 npm 用户级代理、手动联动 Clash 规则，以及预览和撤销变更。
- 可用 Git 浅克隆对照直连与本地代理的耗时。
