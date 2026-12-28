# 验收进度 · 2026-12-28

**09:30 检查点后更新**：[主线 Windows CI](https://github.com/moye12325/FuckTUN/actions/runs/52202375518) 通过；[v0.4.0 Windows 预览版](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.0) 已发布。标签指向 `c08c0de`，ZIP 和校验文件的 GitHub SHA-256 均与本地一致。Rust 离线 69 通过、4 忽略；Node 13、Python 3、Go 6、.NET 9 均通过。期间出现长时间执行间隔，未将其算作连续测试。

> v0.4.0 请暂勿运行 npm 冷安装，尤其当 TEMP 在项目目录下时。已在原发布页补充说明，原附件不变。配置管理不受此问题影响。

## 可直接验收

- 本地 `portable/v0.4.0/FuckTUN.exe`，完整便携 ZIP 及 SHA-256 在其上一级。文件已独立解压、逐个核对、运行桌面回归。远端状态见[断点](PROGRESS.md)。
- 打开「软件源中心 → 工具能力」：18 工具中 6 个可原生编辑、4 个有内置实验；[矩阵实拍](../../images/matrix.png)和[共享配置实拍](../../images/nuget.png)来自隔离用户目录，不是用户的真实配置。
- 试试搜索 `dotnet`，在 .NET 组看两个入口如何共享配置。Mamba 家族会提示独立 / 共享 / 多份来源，不能按单一渠道判断时不显示猜测值。未做完整 CLI 实测的工具仍保留只读。

## 尚不能验收

网络实验室的同源快捷对照与隔离升级还不在 0.4.0 中。回环研究揭示：退出码 0 不代表平台包齐全；复用缓存甚至可能完全不发请求。已有一次真实对照（见下），但无法得出哪条路径更快的结论，不拼接旧冷安装样本。Git/npm 分层验证、pnpm/uv 深度适配、Clash 出站验证与本地历史按[执行清单](PLAN.md)另行交付。

[验证记录](TEST-RESULTS.md) · [未测及阻塞](BLOCKERS.md)

## 检查点后 · 开发版实测（不在 v0.4.0）

[Claude Code 真实窗口](../../images/upgrade.png)：同一 npm 官方源、Windows x64，2.1.357 → 2.1.358。直连参数组单次升级 29.24 秒（另准备 30.47 秒）；本地代理参数组升级超时（120 秒上限）。样本不完整，不排名；不是有无软件实测，也不能证明经过 Clash。保留失败，不补样。

## 最新可验收 · v0.4.1 已发布

`portable/v0.4.1/FuckTUN.exe` 与同级目录外的 `FuckTUN-v0.4.1-windows-x64.zip`，解压复测通过。进入软件源中心 → npm → 保持当前源测速 → 模拟升级。若入口不可用，不要为测试删除自己的配置；可选实验室官方基准。新版限制跨站跳转，修复上级 workspace 影响，npm 实验限 Node 22.22.3 / npm 10.9.8。单轮也可能超过 1 GB，公开样本来自加固前开发版，未重新下载。

[v0.4.1 Windows 预览版](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1) 与[合并后 CI](https://github.com/moye12325/FuckTUN/actions/runs/52234434106) 已核对。优先用此版，不继续用 0.4.0 做 npm 冷安装。配置检查的新工具复核尚在开发，不在此包中。
