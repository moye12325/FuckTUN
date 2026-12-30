# 更新日志

[下载 Windows x64 便携版](https://github.com/moye12325/FuckTUN/releases/tag/v0.6.0) · [使用手册](docs/TERMINAL-QUICKSTART.md) · [路线图](docs/ROADMAP.md) · [安全反馈](SECURITY.md)

## 未发布（Unreleased）

- 后续待推进：复杂 Git 来源与优先级解释（`includeIf`、URL 重写、remote 专属规则、多工作树，D06–D07）、项目诊断到实验室公共任务的授权联动（D09）、授权文件监听（D10），以及跨终端与 IDE 的主动脱敏对比。

## [v0.6.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.6.0) · 按开发工具授权

- **首页和预览**：先看 GitHub、GitLab、npm 等用户声明，再按工具选择。一次预览授权一次；显示潜在共享读者和环境覆盖线索，应用前重新核对。共享文件不承诺只改当前项目。
- **收窄影响范围**：关闭 Clash 规则写入、新建或更新 Profile、直接启动 Agent。旧版 Profile 只可显式预览移除。高级临时终端须另行同意整窗及子进程范围。升级不会清除旧设置。
- **诊断**：`doctor --json` 离线报告当前进程脱敏环境；自选公共站点响应检查只展示单次 HEAD 结果，不给克隆、安装或选路建议。网络实验室仍需主动启动。
- **工具适配**：新增 Git HTTPS 自定义直连清单和受限 uv 默认公共索引切换。pnpm 独立写入未开放；用户 `.npmrc` 的影响不局限于 npm。
- [三分钟上手](docs/TERMINAL-QUICKSTART.md) · [English](docs/TERMINAL-QUICKSTART.en.md) · [发布验收](docs/releases/v0.6.0.md)。

## [v0.5.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.5.0) · Windows 便携版

整合原未单独发布的 v0.4.2 候选能力与 v0.5 首批项目诊断和引导式 GitHub 设置。[阶段收尾与剩余范围](docs/releases/v0.5.0-dev.2-stage-closeout.md) · [三分钟上手](docs/releases/v0.5.0-dev.2.md)

- **首页与 GitHub 引导**：新增首页、简明导航与 GitHub HTTPS 单站引导；预览只改用户文件的单站规则，保留 GitLab 和 SSH 原况。文件保存、工具隔离复核、项目声明、网络与实际出站分开解释。
- **安全撤销与关闭保护**：复用一次性预览、外部修改保护和本次运行最近 20 次逆序撤销；有未撤销备份的会话关闭窗口时弹窗确认，退出保留已写入设置但丢弃内存备份。
- **项目只读诊断（首批）**：手动选择可信项目目录，npm 项目安装与全局安装分别对照默认源及代理声明；普通 Git 工作树只读展示受支持的 origin 类型和用户/项目代理声明。不执行项目命令，不把镜像等同直连。复杂 Git 规则（`includeIf`、URL 重写、多工作树）与 npm workspace / scope / 锁文件留待后续版本。
- **配置检查与工具复核**：写入和撤销后按字节回读文件。新增[工具复核](docs/EVIDENCE.md)，可手动离线检查受支持版本的 Git 和 npm 如何读取部分用户设置。文件一致、工具读到都不能证明[实际请求路径](docs/LAB-PATHS.md)或 Clash 出站。
- **软件源中心**：npm 换源预览会提示[哪些 pnpm 或 Bun 版本可能受影响](docs/V04-JS.md)；[uv](docs/V04-PYTHON.md) 可提示用户文件中的单一默认索引声明。pnpm、Bun 和 uv 仍为只读。
- **网络实验室**：新增可清除的[本地测速历史](docs/LAB-HISTORY.md)，默认关闭。只保存完整三轮的汇总，最多 100 条、保留 7 天。关闭记录不会删除已有历史。
- **界面语言与验收维护**：侧栏可切换简体中文与英文并记住本地选择（覆盖导航与主要流程，部分工具诊断和实验结果仍为中文）；新增离线八场景桌面验收执行器与契约测试。
- **文档与站点**：补充[英文首页](README.en.md)、双语项目站点、使用与排查说明以及独立的[作者立场声明](AUTHOR-STATEMENT.md)（MIT 许可证保持不变）。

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
