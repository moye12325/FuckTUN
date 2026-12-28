# 断点

基线 `feat/v04-js` @ `9010eab`，PR #10，E1–E3 第一阶段已完成。下一批 E4 只读适配与 E5 界面。先核对未提交文件，不自动清理。

E4 双家族只读解析已集成。E5 补充独立评审发现的遗漏，待生成 Windows ZIP、解压复测和 CI；不要用早先开发包代替。后续实验室研究先以隔离合成升级验证计时边界，未计入本版功能。

`eaeb4c8` 接入 E4 和 E5 及保护修复。2026-12-28 08:51（北京）：本地便携 ZIP 已通过桌面验收，[PR #10](https://github.com/moye12325/FuckTUN/pull/10) 等待 Windows CI。主机时钟记录在 01:33 到 08:45 之间出现长间隔，不将其记为持续测试时间。先核对最新 head 和 CI，再合并和预览发布；不以时间作为跳过验证的理由。

09:28：[PR 最终 CI 52198031620](https://github.com/moye12325/FuckTUN/actions/runs/52198031620) 通过，对应 `8566460`；[PR #10](https://github.com/moye12325/FuckTUN/pull/10) 已合入 `c08c0de`，本地主目录和开发树均已快进。等待[主线 Windows CI](https://github.com/moye12325/FuckTUN/actions/runs/52202375518) 后再做预发布，尚未发布 0.4.0。新功能在 `feat/v041-lab`，不进入旧包。

[主线 Windows CI](https://github.com/moye12325/FuckTUN/actions/runs/52202375518) 通过；[v0.4.0 Windows 预览版](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.0) 已发布。标签指向 `c08c0de`，ZIP 和校验文件的 GitHub SHA-256 均与本地一致。 E5 到此结束，不重复发布。下一批：[同源与升级实验 #11](https://github.com/moye12325/FuckTUN/issues/11)。

10:02：下载指引 PR #12 已合入 `6771fef`。`feat/v041-lab` 首次集成，见 [#11](https://github.com/moye12325/FuckTUN/issues/11)、[设计](../../LAB-V041.md)、[测试](TEST-RESULTS.md)。真实官方升级对照一成一超时，停止公开下载。下一步复核改进：统一冷安装隔离、阻止跨主机包体与重定向、裸 CR、队列取消和共享端口。不要将未通过复核的开发版当作预览发布。工具层回放仅有合成研究，尚未接入。

10:24：旧版已补发布说明，未换附件。v0.4.1 处理复核意见，Node 39 项通过、Rust 80 项通过（4 忽略）。以最终代码重新构建再独立验收。并行 pnpm/uv、Clash 和历史仅为忽略目录的离线研究，不算交付。

13:37：服务中断后以文件和进程复核，未把间隔算作测试。第二轮评审所提的扫描、撤销与测速互斥、平台完整性、能力描述和中位数均已修复并由独立评审放行。v0.4.1 本地 ZIP 在解压目录复测通过。先查 PR 和 CI，再决定合并。随后接入 Git/npm 证据层；pnpm/uv 研究未验完。

14:13：[#13](https://github.com/moye12325/FuckTUN/pull/13) 与[主线 CI](https://github.com/moye12325/FuckTUN/actions/runs/52234434106) 通过，`d8947e4` 已发布为 [v0.4.1](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1)，远端 ZIP 与校验文件摘要均匹配本地。不再重发或重复公开下载。Git/npm 证据层在 `feat/evidence` 开发，完整离线旧版流程冒烟通过，新页面专项尚待独立验收。

14:36：`feat/evidence` Git/npm 检查通过本地离线回归、两个专项 UIA 和 5 项固定 CLI 夹具，[截图](../../EVIDENCE.md)已核对。首轮独立评审遇服务限流，重新分配；仍须复核与 CI。后续优先修正 Git trace 尝试≠首跳，再接 pnpm 共享影响、uv 与本地历史，禁止按时间窗口关联无关连接。

14:55：GitHub 已恢复。[#15](https://github.com/moye12325/FuckTUN/pull/15) 首轮独立评审的八项问题均已修复，静态复审及 3 组离线桌面通过；等待最新提交 CI。下一批路径证据收紧与合成实验在 `feat/lab-paths`，尚未发布。

15:02：[#15 PR CI](https://github.com/moye12325/FuckTUN/actions/runs/52243369427) 核对 `f935ea7` 后合入主线 `6129e53`。路径证据批次已通过本地回归、合成反例和独立复核，另按建议校验端口和标识；#7 仅部分推进，实测出站仍未知。其后接 pnpm、uv 与历史，不修改已发布附件。

15:14：[#16 PR CI](https://github.com/moye12325/FuckTUN/actions/runs/52244500102) 通过后按原 SHA 合入 `f5f604d`。共享源批次的本机回归和实拍已完成，等待交叉复核。

15:50：[共享影响 PR CI](https://github.com/moye12325/FuckTUN/actions/runs/52248525749) 通过后合入 `5c7e33c`，[主线 CI](https://github.com/moye12325/FuckTUN/actions/runs/52249598443) 通过。0.4.2 历史批次离线回归和独立复审通过，ZIP 四文件独立解压摘要核对、常规桌面和三项专项再验通过。下一步核对 PR 和 CI，不覆盖已有发布。

16:07：网络间歇中断后，先查远端避免重复提交。[历史 PR CI](https://github.com/moye12325/FuckTUN/actions/runs/52252077652) 对应 `8f6c4ce`，通过且基线未变才合入 [#18](https://github.com/moye12325/FuckTUN/pull/18)。`8ec8926` 与候选的 Git tree 相同，主工作树已快进。[主线 CI 状态](https://github.com/moye12325/FuckTUN/actions/runs/52253553508)。独立只读核对候选、ZIP、校验文件和图册一致，图册改为内嵌后再次逐图核对，并用隔离 Edge 渲染检查。0.4.2 保留本地候选，未发布标签或重新做公网实验。交付入口和限制见[验收报告](MORNING-REPORT.md)。
