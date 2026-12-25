# FuckTUN

**Proxy your tools, not your entire machine.**

Windows 桌面端开发代理管理器。让 GitHub 走 Clash，让 GitLab 直连，不必打开 TUN。读懂已有配置，在同一处预览、写回和撤销；用真实的 Git clone 对比两条路径，而不是靠网页能否打开来猜。

- [设计与同步边界](docs/DESIGN.md) · [测速方法](docs/BENCHMARK.md) · [路线图](docs/ROADMAP.md)
- [实现计划](docs/superpowers/plans/2026-12-26-desktop.md) · [任务板](https://github.com/moye12325/FuckTUN/issues)

## 约定

启动仅扫描，不修改系统代理、不要求管理员、不上传诊断。启用规则之前先看影响范围。不要将带有口令的代理、订阅链接、私有仓库名或完整配置发到 Issues。

目标平台 Windows x64 + WebView2；Tauri 2、Rust、React、TypeScript。以版本说明区分已交付功能与后续计划。

[MIT](LICENSE) © 2026 moye12325
