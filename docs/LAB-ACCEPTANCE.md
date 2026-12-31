# 网络实验室 · Windows x64 开发预览验收 · 2026-12-31

本次验收的对象是 `feat/terminal-hub` 中的 [N0–N8](superpowers/plans/2026-12-31-lab-next.md)，不是发布版。使用入口和截图见[中英文指南](LAB-GUIDE.md)。本次没有测量公网速度。

## 本地交付

`src-tauri/target/n8-delivery/` 为本地生成目录，未纳入版本控制。只取此目录下的 `FuckTUN-lab-next-windows-x64.zip` 及同名 `.zip.sha256`，不要混用前一轮测试包。开发包未签名，完整解压后启动 `fucktun.exe`，保留旁边的 `WebView2Loader.dll`。内含许可证、双语指南、截图和离线文档节选。

| 文件 | SHA-256 |
| --- | --- |
| ZIP | `84a39859bbb2b5f8d83ae938cf38f8cbf7507729c474f2d7c7c3158f888037e4` |
| fucktun.exe | `e007fd09898707b812e4dd41a7a05812e6545a543af23ef1c09f3a846b52c490` |
| WebView2Loader.dll | `86545b66cdb0603bc26b626fb9ad610cb6e71f28d468f5ea66df23b03dda96d5` |

两份二进制的 PE 架构均为 x64。检查了 ZIP 的 CRC、文档相对链接、解压后与构建输出的文件哈希。哈希只用于核对这一次交付，不是签名或未来构建的固定值。

## 离线回归

在专用工作树运行，临时目录指向工作树内的本地目录。若使用 GNU 工具链仅在测试进程内前置其 PATH。桌面输出目录必须不存在；再次执行请指定新的目录。

```powershell
node --experimental-strip-types --test scripts/*.test.mjs
npm.cmd run build
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo test --locked --offline --manifest-path src-tauri/Cargo.toml
cargo build --locked --offline --release --manifest-path src-tauri/Cargo.toml
$dir = 'src-tauri/target/n8-delivery'
Get-FileHash -Algorithm SHA256 -LiteralPath "$dir/FuckTUN-lab-next-windows-x64.zip"
Expand-Archive -LiteralPath "$dir/FuckTUN-lab-next-windows-x64.zip" -DestinationPath "$dir/unpacked"
pwsh -NoProfile -File scripts/desktop-suite.ps1 -Run -SkipPublic -Executable "$dir/unpacked/fucktun.exe" -OutputDir "$dir/desktop"
```

- Node 179 通过、0 失败；前端构建、Rust 格式和优化构建通过。Rust 默认套件 155 通过、0 失败、9 忽略（2 个公网下载、1 个 Git 超时、5 个需指定 CLI 的配置回放、1 个本机扫描）。忽略项不算通过。
- 首次独立解压后 9 组通过。另跑 `pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -VerifyHistory -CaptureDir src-tauri/target/n8-final-shots -Executable src-tauri/target/n8-unpacked/fucktun.exe` 通过；指南的 Git、npm 窗口来自这次合成配置实拍。整理离线文档后再次独立解压，不复用首轮运行目录。
- **最终交付包 9/9 通过**：Guided、Cancel、Confirm、Project、Git、Tools、History、Base、Shell。复核 `desktop/summary.json` 的程序哈希、各组退出码和成功标记。

## 网络实验室场景与限制

- 在临时用户目录写入合成 npm 官方源和回环代理；断言扫描后标注代理基线、直连候选。子进程只给 Git 目录，不提供 Node。六次 npm 尝试全部在请求前失败。验证不推荐、不计时、可区分本批和历史、切换空环境与全部环境、关闭和清空。
- 通过实际原生文件夹选择器取消一次、保存一次，验证 SVG 两组都标为 `0/3`，不包含测试端口、地址、路径、原始错误或脚本。重名与拒绝非法输入另有离线测试。
- pnpm、uv、Cargo 仅打开公共元数据任务预览，未请求站点。先用旧构建复现同时显示 20 秒和 120 秒的矛盾，修复后测试拒绝再出现 120 秒提示。三种原生安装仍未开放。
- 两个 npm 版本的首跳验证使用回环夹具；成功的优化建议和有耗时的趋势使用合成数据。未测试公网下载、真实 Agent 环境、长时间公网任务取消、Clash 最终出口或七天真实留存。Git 连接成功不能代替浅克隆速度，且不可由直连参数推断真实出站。仅由用户按需手动启动公开任务。
