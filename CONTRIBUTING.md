# 参与 FuckTUN

[首页](README.md) · [路线图](docs/ROADMAP.md) · [开放任务](https://github.com/moye12325/FuckTUN/issues) · [Windows CI](.github/workflows/windows.yml)

## 从一个可复现的问题开始

- **反馈问题**：使用[问题模板](https://github.com/moye12325/FuckTUN/issues/new?template=bug.md)，注明应用和工具版本、运行位置（终端、IDE、WSL 等）、预期与实际结果。请用虚构的域名和路径，勿粘贴完整配置、内部域名、用户名、订阅链接、令牌或未脱敏截图。
- **补充工具适配**：在 [#8](https://github.com/moye12325/FuckTUN/issues/8) 说明具体命令、工具版本、配置层级，以及希望识别、修改还是测速。能找到可执行文件不等于已支持这三个能力。
- **改进文档**：欢迎提交更清楚的示例或翻译。改动下载版本、功能状态时，请同时检查[中文首页](README.md)、[English](README.en.md)、[使用手册](docs/USAGE.md)和[路线图](docs/ROADMAP.md)。候选版不等于已发布版。

## 在 Windows 上开发

项目使用 Tauri 2、Rust、React 和 TypeScript。准备 Windows x64、Git for Windows、WebView2 Runtime、Node.js（CI 使用 `22.22.3`）、npm、Rust stable 和 Windows C++ 构建工具。以下命令在仓库根目录的 PowerShell 中执行；首次安装和编译需要下载依赖。

```powershell
npm.cmd ci
npm.cmd run tauri dev
```

开发窗口也能读到真实用户配置。**不要在开发窗口里用自己的配置或真实订阅做写入实验。** 修改与撤销使用临时目录和合成文件验证。

## 验证改动

代码变更先添加能重现问题的失败用例，再实现。下列命令不启动公开测速：

```powershell
node --experimental-strip-types --test scripts/*.test.mjs
npm.cmd run build
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo test --locked --manifest-path src-tauri/Cargo.toml
```

桌面回归需要交互式 Windows 会话和 PowerShell 7。先构建前端，再构建桌面程序。单独启动 `pwsh` 以隔离环境变量；不要在当前终端点源执行脚本。

```powershell
npm.cmd run build
cargo build --locked --release --manifest-path src-tauri/Cargo.toml
pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic
```

冒烟脚本在临时用户目录内验证写入与撤销。省略 `-SkipPublic` 会访问公开 Git 仓库。不要默认执行 `--ignored` 测试；它们可能联网。更多版本探针和未覆盖范围见[验证记录](docs/VERIFICATION.md)。GNU 构建另需 MinGW-w64；分发时保留生成的 `WebView2Loader.dll`。

## 提交前

1. 一次 PR 解决一个问题。写明原行为、修改后的行为、验证命令、结果及未测项。文档变更请检查相对链接、截图与版本号。
2. 若涉及配置，按[设计边界](docs/SOURCE-HUB.md)分别验证换源和代理。覆盖预览后外部修改、冲突拒写、撤销恢复原字节，保留无关配置。不能确定时只读。
3. 不将原始敏感配置带入 IPC、日志、截图或测试数据。不自动修改系统网络，不向未知、认证或私有源发起测速。区分文件内容、工具读取、请求路径和实际出站。

[开发接手页](docs/HANDOFF.md) · [最初的桌面实现计划](docs/superpowers/plans/2026-12-26-desktop.md) · [MIT](LICENSE)
