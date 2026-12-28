# 参与 FuckTUN

[首页](README.md) · [路线图](docs/ROADMAP.md) · [更新日志](CHANGELOG.md) · [开放任务](https://github.com/moye12325/FuckTUN/issues) · [Windows CI](.github/workflows/windows.yml)

## 选择反馈入口

**疑似信息泄露、未经确认的写入或异常外发，请先看[安全反馈](SECURITY.md)，不要公开详情。** 普通问题请先搜索已有 Issue，找到相同场景可直接补充，避免重复开单。

| 入口 | 请说明 |
| --- | --- |
| [问题反馈](https://github.com/moye12325/FuckTUN/issues/new?template=bug.md) | 应用和工具版本、运行位置、最少复现步骤、预期与实际结果 |
| [功能建议](https://github.com/moye12325/FuckTUN/issues/new?template=feature_request.md) | 想完成的操作、目前的障碍、怎样判断改进有效 |
| [工具适配](https://github.com/moye12325/FuckTUN/issues/new?template=tool_support.md) | 工具版本、配置层级，以及需要识别、编辑还是测速。已有的 pnpm / uv 讨论见 [#8](https://github.com/moye12325/FuckTUN/issues/8) |

Issue、PR 和附件中只用合成示例。不要粘贴真实配置、脚本、原始日志或未脱敏截图。请移除令牌、口令、订阅地址、内部域名、私有包名、用户名和本机路径。

## 首次贡献：选一个小任务

以下是可以独立完成的建议，不要求安装桌面开发环境。开始前先看是否已有相关 PR；计划扩大范围时，先在 Issue 里说明验收场景。

- **[补一段英文排查说明（#23）](https://github.com/moye12325/FuckTUN/issues/23)**：把[在 IDE 中排查 Git](docs/USAGE.md#git-in-ide)整理成英文短条目，供[英文首页](README.en.md)链接。读者应能分清 HTTPS 与 SSH，并知道为何同一项目在终端和 IDE 中可能表现不同。检查中英文链接，不需要实机截图。
- **[补一项离线筛选测试（#22）](https://github.com/moye12325/FuckTUN/issues/22)**：在[工具能力测试](scripts/capabilities.test.mjs)中补齐现有 Micromamba 用例的反向场景。合成数据中只发现 Mamba 时，Python / Conda 分组按已发现工具筛选应只返回 Mamba，不应带出 Micromamba。可用 `node --experimental-strip-types --test scripts/capabilities.test.mjs` 单独验证，无需安装这两种工具。

## 在 Windows 上开发

项目使用 Tauri 2、Rust、React 和 TypeScript。准备 Windows x64、Git for Windows、WebView2 Runtime、Node.js（CI 使用 `22.22.3`）、npm、Rust stable 和 Windows C++ 构建工具。以下命令在仓库根目录的 PowerShell 中执行；首次安装和编译需要下载依赖。

先运行 `npm.cmd ci` 安装依赖，再用 `npm.cmd run tauri dev` 启动开发窗口。

开发窗口也能读到真实用户配置。**不要在开发窗口里用自己的配置或真实订阅做写入实验。** 修改与撤销使用临时目录和合成文件验证。

## 验证改动

先添加能复现问题的失败用例，确认失败原因后再改实现。只补测试时注明覆盖了什么行为；只改文档时记录原问题和检查结果。以下命令不启动公开测速：

| 检查 | 在仓库根目录执行 |
| --- | --- |
| 前端逻辑与回环测试 | `node --experimental-strip-types --test scripts/*.test.mjs` |
| 类型检查与前端构建 | `npm.cmd run build` |
| Rust 格式 | `cargo fmt --manifest-path src-tauri/Cargo.toml --check` |
| Rust 测试 | `cargo test --locked --manifest-path src-tauri/Cargo.toml` |

桌面回归需要交互式 Windows 会话和 PowerShell 7。先构建前端，再运行 `cargo build --locked --release --manifest-path src-tauri/Cargo.toml`。用 `pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic` 在独立进程中验证写入与撤销，不要在当前终端点源执行。

冒烟测试使用临时用户目录。省略 `-SkipPublic` 会访问公开 Git 仓库。不要默认执行 `--ignored` 测试；它们可能联网。更多版本探针和未覆盖范围见[验证记录](docs/VERIFICATION.md)。GNU 构建另需 MinGW-w64；分发时保留生成的 `WebView2Loader.dll`。

## 提交前

1. 从 `main` 新建分支，向 `main` 提交 PR，一次解决一个问题。按 [PR 模板](.github/PULL_REQUEST_TEMPLATE.md)写明原行为、修改后的行为、验证命令、结果及未测项。调整下载或功能说明时，核对[中文首页](README.md)、[英文首页](README.en.md)、[使用手册](docs/USAGE.md)和[路线图](docs/ROADMAP.md)中的版本、链接与截图。候选版不等于已发布版。
2. 若涉及配置，按[设计边界](docs/SOURCE-HUB.md)分别验证换源和代理。覆盖预览后外部修改、冲突拒写、撤销恢复原字节，保留无关配置。不能确定时只读。
3. 不将原始敏感配置带入 IPC、日志、截图或测试数据。不自动修改系统网络，不向未知、认证或私有源发起测速。区分文件内容、工具读取、请求路径和实际出站。

## 贡献者

感谢 [@moye12325](https://github.com/moye12325) 发起项目并实现首版桌面工具。可在 [GitHub 贡献者页](https://github.com/moye12325/FuckTUN/graphs/contributors)查看代码贡献记录。补充复现步骤、翻译、测试和评审也能帮助项目；欢迎在 PR 中链接相关公开讨论，致谢参与者。

[开发接手页](docs/HANDOFF.md) · [最初的桌面实现计划](docs/superpowers/plans/2026-12-26-desktop.md) · [MIT](LICENSE)
