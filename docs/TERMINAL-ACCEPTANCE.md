# 终端中心 · Windows x64 离线验收记录（2026-12-31）

`feat/terminal-hub` · 代码 `50af6c1` · [验收矩阵](TERMINAL-MATRIX.md) · [三分钟试用](TERMINAL-QUICKSTART.md)

**结论：T01–16 通过，具备本地试用包；未完成桌面验收，不是正式发行。** 此记录只覆盖当前 Windows x64 环境，解压检查不等于已在另一台电脑上运行。

## 可复核结果

| 范围 | 结果 | 未覆盖 |
| --- | --- | --- |
| 子终端 | Windows PowerShell、CMD、pwsh、Git Bash 分别在隔离临时目录隐藏执行 → 测试程序模拟 Agent → 孙进程调用 doctor 逻辑。验证 3 个代理端口、例外合并、脱敏、父进程不变 | 桌面按钮、项目选取、真实 Agent、终端交互输入 |
| [uv](UV-EVIDENCE.md) | 显式配置离线 CLI 4 正例 2 反例；受限索引预览、写入、外改、硬链接和撤销检查通过 | 当前项目生效路径、下载 |
| [pnpm](PNPM-EVIDENCE.md) | 12 组合成配置 24 次查询，确认共享影响，保留只读 | 未证明独立写入；本次未实跑 11/12 CLI |
| 用户环境 | 测试专用内存模型 7/7 | 无真实注册表开关或读写实验 |
| 前端 | Node 140 过，0 失败、0 跳过；TypeScript / Vite 构建通过 | 未做实机视觉验收 |
| Rust | 格式与 check 通过，150 过，0 失败、9 忽略；Release 编译通过 | 3 项 bench、1 项本机发现与 5 项特定 CLI 回放为显式忽略，未强制执行 |
| doctor 独立程序 | JSON / 中文 / 英文隐藏管道均过，错误参数退出码 2，合成敏感值未输出。构建目录 258 / 8 / 8 ms；独立解压 236 / 8 / 8 ms | 单次启动观测，不是网络测速或性能承诺 |

## 命令

仅在本功能工作树。临时目录预先建在忽略目录 `portable/m4tmp` 内。Node 与 Rust 在各自隐藏的 PowerShell 子进程运行，低优先级。所有命令均检查退出码。CLI 实验的额外前提及版本见上表链接。

```powershell
$env:TEMP = $env:TMP = (Resolve-Path portable/m4tmp).Path
$env:npm_config_cache = Join-Path $env:TEMP 'npm-cache'
$env:npm_config_offline = 'true'
$env:npm_config_update_notifier = 'false'
node --experimental-strip-types --test --test-concurrency=2 scripts/*.test.mjs
npm.cmd run build
```

```powershell
$env:TEMP = $env:TMP = (Resolve-Path portable/m4tmp).Path
$env:Path = 'C:\msys64\mingw64\bin;' + $env:Path
$env:CARGO_BUILD_JOBS = '1'
$env:RUST_TEST_THREADS = '2'
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo check --locked --offline --manifest-path src-tauri/Cargo.toml
cargo test --locked --offline --manifest-path src-tauri/Cargo.toml
cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml
node scripts/doctor-smoke.mjs
```

## 本地产物（不进 Git）

`portable/FuckTUN-v0.5.0-terminal-hub-50af6c1-windows-x64.zip`，5,566,101 字节；同名 `.zip.sha256` 保存摘要。使用 `ZipFile.CreateFromDirectory` 压缩完整便携目录，不依赖之前的 M3 包。SHA-256：

| 文件 | 摘要 |
| --- | --- |
| ZIP | `e3985676a24a715cf765550546ce8ca3993fc1336fa0d5036c7b93109c287f2a` |
| FuckTUN.exe | `3565fe3bbf07ca8254d2ffd44e867c93e1707411147c34f389e517d9950e27e5` |
| WebView2Loader.dll | `86545b66cdb0603bc26b626fb9ad610cb6e71f28d468f5ea66df23b03dda96d5` |

两份 PE 的 Machine 值均为 `0x8664`。使用独立临时根下的 `src-tauri/target/release` 解压，逐一核对上述两份文件、`LICENSE`、`QUICKSTART.md` 与源文件的哈希，4/4 一致。只复制 `scripts/doctor-smoke.mjs` 至临时根相同相对位置；切换到该根，父进程 PATH 仅 System32，用 Node 绝对路径执行脚本，子进程只用合成环境，未从开发目录加载程序。

## 继续条件

明确允许弹窗前停止在 T16。不自动运行 `scripts/desktop-suite.ps1 -Run -SkipPublic`。后续验收要核对目标程序摘要，检查九组各自的成功标记，另验临时启动、冲突取消、项目选择取消、uv 受限预览及撤销，使用隔离夹具，不启动真实 Agent。只对合成数据截图。不得将旧包截图、管道测试或脚本语法检查当作新桌面通过。
