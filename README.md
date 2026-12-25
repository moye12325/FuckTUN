# FuckTUN

**Proxy your tools, not your entire machine.**

不用 TUN，也不改 Windows 系统代理。把 GitHub 交给 Clash，让 GitLab 直连；集中查看、预览、修改和撤销 Git / npm 的原生代理配置。用真实的 `git clone` 判断哪条路更快。

**[下载 Windows x64 便携预览版 v0.1.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.1.0)** · [使用与排查](#使用与排查) · [设计](docs/DESIGN.md) · [测速协议](docs/BENCHMARK.md) · [路线图](docs/ROADMAP.md) · [任务板](https://github.com/moye12325/FuckTUN/issues)

![规则界面，使用示例配置](docs/images/rules.png)

*界面使用示例配置。GitHub、GitLab、Gitee 是快捷入口，不是出厂写入的规则。*

## 使用与排查

1. 安装 **Git for Windows**（在终端执行 `git --version` 可找到）和 **WebView2 Runtime**。完整解压发布页的 Windows ZIP，保留 `WebView2Loader.dll` 在同一目录，运行 `FuckTUN.exe`。无需管理员权限。预览版未签名；可用 `Get-FileHash .\FuckTUN-v0.1.0-windows-x64.zip` 对照发布页 SHA-256。
2. **配置检查**：启动只读。检查已有代理、引用或重写提示、进程环境变量。左侧展示从 Clash Verge Rev 的运行文件读到的混合端口；“已监听”只代表本地 TCP 可连接。检测不到时可手填本机 HTTP 代理端口，不要填控制器端口。
3. **克隆测速**：不需要先改配置。可选 GitHub、GitLab 或全部。串行浅克隆两次，对比强制直连与强制经过本地代理的耗时和有效速率。测速不验证当前项目是否使用了新规则。测试有下载开销，建议多轮看中位数。
4. **代理规则 → Git HTTPS**：`github.com` 选“使用本地代理”；`gitlab.com` 选“直连”。每项分别预览、确认。“继承”删除域名级设置，可能仍会走默认代理。自建 GitLab 请添加实际域名。`git@github.com:…` 属于 SSH，不受此设置控制。
5. **代理规则 → npm**：按需编辑用户级 `https-proxy`、`proxy`、`noproxy`。前两项影响工具请求，不是单域名白名单；私有源请先检查排除列表。项目 `.npmrc`、环境、启动参数仍可能覆盖用户文件。
6. **Clash 联动（可选）**：可把 Git 域名加入当前订阅的前置规则，或把可识别的精确 `DOMAIN` 转为 Git 建议。需要先在 Clash 绑定独立的规则扩展。建议先完全退出 Clash，再重新扫描、预览、确认写入，最后重启 Clash 核对。不会改下载文件、强制热重载或替你选节点。规则影响其他进入 Clash 的应用；Git 直连则根本不进入 Clash。
7. **变更记录**：本次运行内最近 20 次写入可按逆序撤销。退出后内存备份消失，原生配置仍然生效。重要配置请事先自行备份。外部修改后点“重新扫描”；不要同时用多个程序编辑同一文件。

### 如果 AI 工具内的 Git 仍然不走代理

在 **AI 实际使用的终端和工作目录** 确认远程是 HTTPS，并核对是否使用另一个 Git、不同用户、WSL 或容器。检查仓库级设置、`includeIf`、`insteadOf`、环境变量和命令行 `-c`。当前版本只直接管理 Windows 用户目录的 `.gitconfig`、`.npmrc` 及默认 AppData 路径下当前订阅的规则扩展，不宣称已还原每个进程的完整配置。

- 常见 Git 域名别名（大小写、末尾 `/`、`:443`）、重复项、可解析的同域名引用和 XDG 冲突有防护。路径级、跨仓库条件和系统级规则不能完整判断。仅允许写入本机 HTTP 代理，带认证或非标准的代理值不直接接管。
- Clash 只读展示可识别的前置域名规则，新增限精确 `DOMAIN`。共享扩展、已有前置域名覆盖、部分 YAML 排版会被拒绝。静态匹配不涵盖动态规则集；请在 Clash 的连接面板确认实际出站。
- 无遥测。勿在 Issues 上传令牌、代理口令、订阅链接、完整配置或带有私人信息的截图。

## 开发与验证

Windows x64，Node.js 22.12+、npm、Rust stable、Windows C++ 构建工具、Git for Windows、WebView2。技术栈：Tauri 2 / Rust / React / TypeScript。默认使用 Windows Rust 工具链；GNU 构建需 MinGW-w64，分发时一起带上生成的 `WebView2Loader.dll`。

```powershell
npm ci
npm run build
cargo test --locked --manifest-path src-tauri/Cargo.toml
cargo build --locked --release --manifest-path src-tauri/Cargo.toml
pwsh -NoProfile -File scripts/smoke.ps1
```

可用 `npm run tauri dev` 启动开发窗口。GitHub Actions 负责前端、离线测试和 Windows 编译。桌面冒烟测试需要有交互桌面的 Windows 会话，在临时用户目录执行配置写入和撤销，并启动后取消一次公开仓库克隆。不要在当前 shell 点源执行此脚本。联网测试默认忽略，见 [验证记录](docs/VERIFICATION.md)。

[实现计划](docs/superpowers/plans/2026-12-26-desktop.md) · [MIT](LICENSE) © 2026 moye12325
