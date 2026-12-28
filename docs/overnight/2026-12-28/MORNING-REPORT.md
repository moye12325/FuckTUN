# FuckTUN 验收报告 · 2026-12-28（北京时间）

**本机请打开 `portable/v0.4.2/FuckTUN.exe`，不要点 `portable` 根目录里的旧程序。** 这是 Windows x64 未签名便携候选，不是 GitHub 已发布附件。本地另附单文件离线图册 `portable/验收图册-2026-12-28.html`，内嵌七张各阶段实拍，不在 ZIP 中。公开下载选 [v0.4.1 预览版](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1)，不含候选版的新功能。

## 先看这四处，不需要改配置或启动下载

1. **软件源中心 → 工具能力**：18 种工具，6 种可原生编辑和本次运行内撤销，4 种有专属实验。搜索 `dotnet` 看与 NuGet 的共享关系；Mamba 家族多份来源不猜优先级。[矩阵](../../images/matrix.png) · [共享配置](../../images/nuget.png)
2. **配置检查 → 工具复核**：只在点击后使用受支持的 Git 2.55.0.windows.3、Node 22.22.3 / npm 10.9.8 做离线子集复核，需要可信安装及可写的 C 盘解压目录。文件已写、工具读回、实际请求和 Clash 出站是四件事。遇到阻止先读原因，不要为通过检查删除原配置。[一致](../../images/evidence-git.png) · [阻止](../../images/evidence.png)
3. **npm 换源预览**：代理、源、排除列表分开处理。使用 npmmirror 不代表一定应直连；已有代理不被自动覆盖。上次扫描的共享线索提示哪些 pnpm / Bun 版本可能受影响。预览后取消即可。[影响提示](../../images/impact.png)
4. **网络实验室 → 本地测速历史**：默认关闭，手动开启后每组只留完整三轮汇总。最多 100 条，按小时保留 7 天，关闭不删除旧记录，清空会重置环境标签。截图为无 Node 的离线负控，0/3 不是公网成绩。不必为验收历史专门消耗流量。[实拍](../../images/history.png) · [历史规则](../../LAB-HISTORY.md)

## Claude Code：有一组超时，不能判断谁更快

[真实窗口](../../images/upgrade.png) · 09:58:45 从 Windows 开发版开始。npm 官方源，2.1.357 → 2.1.358，同一起点、空升级缓存，隔离目录模拟，未升级本机 CLI。

| 显式参数 | 准备阶段 | 单次升级阶段 | 可用于排名？ |
| --- | --- | --- | --- |
| 直连 | 30.47 秒 | 29.24 秒完成 | 否，缺少有效对照和重复样本 |
| 本地代理 | 已进入升级，未单列准备时间 | 超时，时限 120 秒 | 否，120 秒不是完成耗时 |

两组都由实验室发起。**不是开启与关闭软件的对比，也不是实际出口证明。** 不把上限当成绩，不给倍数或路线建议。样本来自加强 npm 跨站、workspace 限制前的开发版，未在新包重新下载。5 GB 公开实验预算按预留记账，余 3055.8 MB，不是对网卡实际流量的测量。

## 交付与验证

- [v0.4.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.0) 完成 E4/E5 和工具矩阵；**不要用这个旧版做 npm 冷安装**。后续 [v0.4.1](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1) 增加同源对照与隔离升级，收紧 npm 限制。两版均已核对发布附件摘要。09:30 为检查点；中间曾有执行间隔，不计作持续测试。
- 0.4.2 本地 ZIP `FuckTUN-v0.4.2-windows-x64.zip`（旁有 `.sha256`），SHA-256 `4f9bcebb02b1f9d2f5c24863208df29d76142522e99f973a0617cdccd4672df1`。请完整解压保留 `WebView2Loader.dll`。需 WebView2 Runtime 和 Git for Windows。
- Node 96 通过；Rust 107 通过、9 默认忽略，其中 5 个离线工具复核另跑通过。构建版和独立解压版均通过 4 组 Windows 桌面测试：常规编辑与撤销、Git 复核、npm 复核、历史负控。仅使用临时配置，未修改真实用户设置、TUN 或系统网络。
- [#15 Git/npm](https://github.com/moye12325/FuckTUN/pull/15) · [#16 路径证据](https://github.com/moye12325/FuckTUN/pull/16) · [#17 pnpm/uv](https://github.com/moye12325/FuckTUN/pull/17) · [#18 本地历史](https://github.com/moye12325/FuckTUN/pull/18)。候选代码已合入 [`8ec8926`](https://github.com/moye12325/FuckTUN/commit/8ec8926e34e9aa58d49d9d7194461263f15854eb)，[主线构建](https://github.com/moye12325/FuckTUN/actions/runs/52253553508)。各批验证、CI 和未测项见[测试明细](TEST-RESULTS.md)和[执行记录](PROGRESS.md)。

## 保留的边界与下一步

- Git/npm 复核不覆盖项目、系统、SSH、全部运行时覆盖项或其他平台；下步优先手动选择项目后的只读对照。配置写入与外部程序同时替换文件仍有竞态，不要并发编辑。
- pnpm 10.30.3 / npm 10.9.8 做过 36 次隔离源读取，uv 0.12.8 的换源和撤销只在研究夹具验证。产品**不开放 pnpm/uv 独立写入或下载对照**。没有独立实测 NuGet、Mamba、Micromamba、Maven、Gradle CLI。
- Clash 归因仅完成合成反例，不采集全局连接或控制器凭证，真实出站保持未知。历史并发与过期用合成测试，未做真实多进程争用或七天实等。0.4.2 未重新运行公网取消、完整下载或三轮公网比速，不把本地候选当作已发布预览版。
