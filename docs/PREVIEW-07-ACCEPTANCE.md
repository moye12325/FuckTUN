# v0.7 方向 · Windows x64 本地预览验收

2026-12-31 · `feat/terminal-hub` · [三分钟上手](PREVIEW-07.md) · [分阶段记录](superpowers/plans/2026-12-31-simple-recovery.md)

仅本地开发包，**不是 GitHub Release**。内置版本仍是 0.6.0，不能靠窗口版本区分两个构建。保留原测试目录，在新目录完整解压；不要用两个版本同时编辑同一份配置。

## 识别本次交付

产物目录：`src-tauri/target/v07-delivery/`（不提交二进制）。独立解压后核对 EXE 与 DLL 和 release 目录一致，再以解压版运行桌面测试。包内 `READ-ME.md` 即上手指南；实验室图片仅作历史参考。

| 文件 | SHA-256 |
| --- | --- |
| `FuckTUN-v07-preview-windows-x64.zip` | `d37a9fd36d6f408f2332ad8988adff07a4380d23546fdb717c441241d4384359` |
| `unpacked/fucktun.exe` | `b4467e1901d0a4fafb3fc4264aeda451c3897bef02bad70ff13daa4636f6a88e` |
| `unpacked/WebView2Loader.dll` | `86545b66cdb0603bc26b626fb9ad610cb6e71f28d468f5ea66df23b03dda96d5` |

这些值仅标识本次产物，不是签名，也不要求重新编译后压缩包逐字节相同。

## 离线复核

从仓库根目录运行，需本地工具链、已缓存的依赖及交互式 Windows 桌面。测试时仅当前进程前置 MinGW 的 bin 目录，TEMP/TMP 指向工作树内独立临时目录。下方 `$out` 必须是未使用的目录，保留每次失败的记录。

```powershell
node --experimental-strip-types --test scripts/*.test.mjs
npm.cmd run build
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo test --locked --offline --manifest-path src-tauri/Cargo.toml
cargo test --locked --offline --manifest-path src-tauri/Cargo.toml config::evidence::replay::tests:: -- --ignored --test-threads=1
cargo build --locked --offline --release --manifest-path src-tauri/Cargo.toml
node scripts/doctor-smoke.mjs

# 对已经解压的本地预览包验收，不启动用户的现有副本
$dir = 'src-tauri/target/v07-delivery'
$exe = "$dir/unpacked/fucktun.exe"
$out = "$dir/desktop-$(New-Guid)"
pwsh -NoProfile -File scripts/desktop-suite.ps1 -Run -SkipPublic -Executable $exe -OutputDir $out
pwsh -NoProfile -File scripts/smoke.ps1 -Executable $exe -SkipPublic -VerifySession
```

- 前端与脚本：183 通过、0 跳过；前端构建、Rust fmt、release 构建通过。
- Rust：常规 160 通过、9 忽略。另单独运行其中 5 个 Git/npm CLI 合成配置复核，全部通过。剩余 4 个未执行：两项公网下载、会启动 Git 的超时用例、本机真实扫描。不要无过滤执行所有忽略项。
- `doctor`：合成进程环境下 JSON、中英文、非法参数退出与敏感值脱敏通过。不是对用户 Agent 的实测。
- 额外 `VerifySession`：首页 npm 聚焦与取消筛选、GitLab 单站点、Agent 自检说明、轻量检查入口与整窗代理入口缺席通过。未点击公网检查。

## 桌面验证范围与排查记录

- 各场景新建合成 HOME、AppData 和 WebView2 数据目录，只操作测试进程。`Confirm` 新增主动保留恢复点后退出、重启、未授权时禁用确认、授权恢复、原文件哈希相同及恢复点清除。恢复时外部改动、损坏、不同目录、npm 恢复等另由 Rust 用例覆盖。
- `History` 使用只有 Git、没有 Node 的隔离 PATH，核对超预算按钮不可用、变更参数后旧确认失效、确认前无记录、确认后得到明确的缺工具失败，再查历史筛选、脱敏 SVG 导出与清空。**不是实际下载**，也不能从失败样本给出代理建议。
- 早期整套运行分别在 Git（旧文案断言）、Project（语言菜单）及 History（连续切换环境）停止。更新 Git 文案断言；用合成窗口确认 WebView2 下拉框可能快速收起，改为只在需要时请求该控件焦点，检查弹窗与可见性，及时查找选项并验证选后值。仅允许重试展开，不重试写入或实验，不发送全局按键、不使用剪贴板。此类验收仍需要可交互的 Windows 桌面。

## 最终结果与边界

- 同一次 `desktop6/summary.json`：**9/9 通过**（Guided、Cancel、Confirm、Project、Git、Tools、History、Base、Shell）。每组退出码 0、独立成功标记匹配，摘要中的应用哈希与解压版相同。另核对 `Confirm.log` 的重启恢复标记。ZIP 内 11 个文件逐个与解压目录和构建产物或对应源文档核对一致。
- 同一解压版再串行通过 3 个附加场景，不计入上述 9 组。除前列 `-VerifySession`，还运行了：

```powershell
pwsh -NoProfile -File scripts/smoke.ps1 -Executable $exe -SkipPublic -VerifyRoutes
pwsh -NoProfile -File scripts/smoke.ps1 -Executable $exe -SkipPublic -VerifyUv
```

`VerifyRoutes` 覆盖取消导入、保存清单、指定行写入 Git、清空、三步撤销与脱敏。`VerifyUv` 覆盖预览不写、外改拦截、重扫切换、字节撤销及撤销前外改拦截。

**没有验证**真实用户配置、跨 Windows 账户恢复、真实 Agent、Clash 最终出口或公网下载速度，也未对游戏、浏览器、商店和系统服务进行运行时对照。范围控制不是进程隔离：读同一用户配置的工具仍可能共同受影响；大流量下载仍会争用带宽。实验预算限制的是每批任务阶段数，不限制字节数或网速。既有 Shell 配置不会自动清除。

下一步建议手动核对普通终端和 Agent 的 `doctor` 差异，并用一个问题、一个工具、一个设置来验收。若要实测公网性能，另行确认目标与流量范围。不以本次离线回归作为正式发布或放宽原生适配限制的依据。
