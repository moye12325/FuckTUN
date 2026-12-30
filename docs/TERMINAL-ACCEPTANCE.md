> **旧版验收归档**：本文的 Agent 启动和 Profile 写入场景不适用于 v0.6.0。见[当前产品边界](TERMINAL-HUB.md)和[当前断点](HANDOFF.md)。

# 终端中心 · Windows x64 离线验收记录（2026-12-31）

`feat/terminal-hub` · 代码 `bc196be` · [验收矩阵](TERMINAL-MATRIX.md) · [三分钟试用](TERMINAL-QUICKSTART.md)

**结论：T01–18 完成。本地解压包通过 9 组离线桌面场景和 3 组补充场景，不是正式发行。** 此记录只覆盖当前 Windows x64 环境，解压检查不等于已在另一台电脑上运行。

## 可复核结果

| 范围 | 结果 | 未覆盖 |
| --- | --- | --- |
| 子终端 | Windows PowerShell、CMD、pwsh、Git Bash 分别在隔离临时目录隐藏执行 → 测试程序模拟 Agent → 孙进程调用 doctor 逻辑。验证 3 个代理端口、例外合并、脱敏、父进程不变 | 真实 Agent、终端交互输入；桌面启动与取消见下文 |
| [uv](UV-EVIDENCE.md) | 显式配置离线 CLI 4 正例 2 反例；受限索引预览、写入、外改、硬链接和撤销检查通过 | 当前项目生效路径、下载 |
| [pnpm](PNPM-EVIDENCE.md) | 12 组合成配置 24 次查询，确认共享影响，保留只读 | 未证明独立写入；本次未实跑 11/12 CLI |
| 用户环境 | 测试专用内存模型 7/7 | 无真实注册表开关或读写实验 |
| 前端 | Node 141 过，0 失败、0 跳过；TypeScript / Vite 构建通过 | 未覆盖不同 DPI 和多显示器 |
| Rust | 格式与 check 通过，150 过，0 失败、9 忽略；Release 编译通过 | 3 项 bench、1 项本机发现与 5 项特定 CLI 回放为显式忽略，未强制执行 |
| doctor 独立程序 | JSON / 中文 / 英文隐藏管道均过，错误参数退出码 2，合成敏感值未输出。构建目录 226 / 7 / 7 ms；独立解压 226 / 7 / 8 ms | 单次启动观测，不是网络测速或性能承诺 |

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

`portable/FuckTUN-v0.5.0-terminal-hub-bc196be-windows-x64.zip`，5,566,140 字节；同名 `.zip.sha256` 保存摘要。使用 `ZipFile.CreateFromDirectory` 压缩完整便携目录，不依赖之前的 M3 包。SHA-256：

| 文件 | 摘要 |
| --- | --- |
| ZIP | `40b5f157336a3d1c497951b2ade84917be5a957cf896bb6f70b1b842314ad1af` |
| FuckTUN.exe | `e8aef593c7939b1c0c8f127370e5aafb901cf73c480d3daacf69b3bf23d9aa72` |
| WebView2Loader.dll | `86545b66cdb0603bc26b626fb9ad610cb6e71f28d468f5ea66df23b03dda96d5` |

两份 PE 的 Machine 值均为 `0x8664`。使用独立临时根下的 `src-tauri/target/release` 解压，逐一核对上述两份文件、`LICENSE`、`QUICKSTART.md` 与源文件的哈希，4/4 一致。只复制 `scripts/doctor-smoke.mjs` 至临时根相同相对位置；仅 doctor 复验时切换到该根，父进程 PATH 仅 System32，用 Node 绝对路径执行脚本，子进程只用合成环境，未从开发目录加载程序。

## T17 · 桌面实测

2026-12-31 获得弹窗许可。首轮 `50af6c1` 九组通过；新增 uv 外改实验发现：文件未被覆盖，但原生错误比前端白名单多一个句号，界面只显示“写入未确认”。先用 `config::tests::active_env_scan` 断言精确提示复现，再复用无句号的固定错误，未放宽异常脱敏。重新编译打包后，以下结果均来自 `bc196be` 独立解压的同一 EXE，不借用首轮结果。

| 入口 | 实际检查 |
| --- | --- |
| `desktop-suite.ps1` | Guided、Cancel、Confirm、Project、Git、Tools、History、Base、Shell 各自退出 0、独立成功标记匹配，9/9。History 使用缺少 Node 的隔离 PATH，在网络请求前失败；不是联网对照。 |
| `-VerifySession` | 首页代理冲突取消未生成 CMD；再次明确替换后仅出现一个由测试应用派生的 `cmd.exe /d`，结束时核对 PID、路径和创建时间后清理。高级工具选择模拟 Gemini CLI，取消所属项目对话框，无成功或失败提示。不是运行真实 Agent。 |
| `-VerifyUv` | 预览无写入，外改后阻止覆盖并明确显示“来源已变化，请重新扫描”。重扫后只替换索引 URL，保留注释、CRLF 与末尾无换行，撤销恢复外改后的完整字节。再次切换后，撤销前外改被保留。未创建 `.npmrc`、`pip.ini`。 |
| `-VerifyRoutes` | 取消原生文件选择、导入两行、确认本地保存不改 Git；按第 2 行预览并应用 Git HTTPS 空代理。清空清单不删除 Git 规则；三次 LIFO 撤销逐项恢复。界面检查无合成私有值或临时目录。清单追加到已托管 Shell 仍是原生测试，不计入桌面场景。 |

调试时出现过 WebView2 就绪超时、选择控件不可用、原生文件框与目录框输入控件不同及确认按钮与标题同名。验收定位到当前进程的对话框、按钮与可选项，不重放写入。共用选择器改动后，单独重跑 Session、Project、Routes 均通过。未对持续启动稳定性作统计结论。

**复跑**：在可交互的 Windows 会话、项目根目录执行。需 PowerShell 7、WebView2、标准安装的 Git 与 Node，避免其他窗口抢焦点。仅用独立解压的当前版本；先核对上表摘要。输出目录应使用新名称，截图目录须预建。本次使用 `portable/accept-bc196be`，九组摘要在 `suite-01/summary.json`；日志与解压目录不入库。以下每个 worker 独立启动，无需手动选择目录，不要并行操作桌面。

```powershell
$env:TEMP = $env:TMP = (Resolve-Path portable/m4tmp).Path
$root = 'portable/accept-bc196be'
$exe = "$root/src-tauri/target/release/FuckTUN.exe"
if ((Get-FileHash -LiteralPath $exe).Hash -ne 'e8aef593c7939b1c0c8f127370e5aafb901cf73c480d3daacf69b3bf23d9aa72') { throw 'Unexpected build' }
$run = Join-Path $root ([guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path "$run/images" | Out-Null
pwsh -NoLogo -NoProfile -File scripts/desktop-suite.ps1 -Run -SkipPublic -Executable $exe -OutputDir "$run/suite"
if ($LASTEXITCODE) { throw 'Suite failed' }
foreach ($mode in 'Session','Uv','Routes','Project') {
  $result = pwsh -NoLogo -NoProfile -File scripts/smoke.ps1 -SkipPublic -Executable $exe "-Verify$mode" -CaptureDir "$run/images"
  if ($LASTEXITCODE -or !($result -match "^Offline $mode .*passed")) { throw "Failed: $mode" }
}
```

## T18 · 合成场景实机截图

均为当前构建的应用窗口（1468 × 1032），只截取测试窗口，未截取选择器、终端或系统桌面。示例端口和源不是对实际流量的判定。点击查看原图。

| 首页：先开一次性终端 | 有代理冲突：可取消或仅本次替换 |
| --- | --- |
| ![首页](screenshots/terminal-hub/01-terminal.png) | ![冲突确认](screenshots/terminal-hub/02-conflict.png) |
| **uv：只切换默认索引** | **直连清单：指定行号应用 Git 规则** |
| ![uv 预览](screenshots/terminal-hub/03-uv-preview.png) | ![直连预览](screenshots/terminal-hub/04-direct.png) |
| **npm：项目镜像仍继承代理** | **Git：项目显式清空用户代理** |
| ![npm 来源](screenshots/terminal-hub/05-npm.png) | ![Git 来源](screenshots/terminal-hub/06-project.png) |

**边界**：不开 TUN，不更改系统代理、实际用户配置、真实 Clash 规则或注册表，不读取剪贴板，未进行公网测速。真实 Agent 启动、`doctor` 无重定向交互、真实流量路径和跨机器兼容性仍未验证；不能据此承诺加速。pnpm 继续只读，用户环境变量只做模拟验证。
