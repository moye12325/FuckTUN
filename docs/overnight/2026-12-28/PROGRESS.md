# 断点

基线 `feat/v04-js` @ `9010eab`，PR #10，E1–E3 第一阶段已完成。下一批 E4 只读适配与 E5 界面。先核对未提交文件，不自动清理。

E4 双家族只读解析已集成。E5 补充独立评审发现的遗漏，待生成 Windows ZIP、解压复测和 CI；不要用早先开发包代替。后续实验室研究先以隔离合成升级验证计时边界，未计入本版功能。

`eaeb4c8` 接入 E4 和 E5 及保护修复。2026-12-28 08:51（北京）：本地便携 ZIP 已通过桌面验收，[PR #10](https://github.com/moye12325/FuckTUN/pull/10) 等待 Windows CI。主机时钟记录在 01:33 到 08:45 之间出现长间隔，不将其记为持续测试时间。先核对最新 head 和 CI，再合并和预览发布；不以时间作为跳过验证的理由。

09:28：[PR 最终 CI 52198031620](https://github.com/moye12325/FuckTUN/actions/runs/52198031620) 通过，对应 `8566460`；[PR #10](https://github.com/moye12325/FuckTUN/pull/10) 已合入 `c08c0de`，本地主目录和开发树均已快进。等待[主线 Windows CI](https://github.com/moye12325/FuckTUN/actions/runs/52202375518) 后再做预发布，尚未发布 0.4.0。新功能在 `feat/v041-lab`，不进入旧包。

[主线 Windows CI](https://github.com/moye12325/FuckTUN/actions/runs/52202375518) 通过；[v0.4.0 Windows 预览版](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.0) 已发布。标签指向 `c08c0de`，ZIP 和校验文件的 GitHub SHA-256 均与本地一致。 E5 到此结束，不重复发布。下一批：[同源与升级实验 #11](https://github.com/moye12325/FuckTUN/issues/11)。
