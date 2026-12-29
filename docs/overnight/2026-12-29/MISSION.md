# 12 月 29 日 · dev.2 可用性任务

[批准方案](../../superpowers/plans/2026-12-29-ux-night.md) · [进度](PROGRESS.md) · [验收](TEST-MATRIX.md) · [决策](DECISIONS.md) · [验收报告](REPORT.md)

从 `038a1f0` 基线分支到 `feat/ux-guided-git`。09:30 北京时间是进度检查点，不赶发布。已授权并行、独立分支和 Draft PR、查询 CI；不合并、不改下载、不发布。安全边界见方案。产物保留在 portable/。恢复先看进度和 git status，不用旧包代替新包。

设计依据：本地 `portable/ux-flow-a1/` 的 home、git、preview、result、fixed 五张 1240 图；从用户意图出发，一次只处理 GitHub HTTPS，展示 GitLab 原况、配置影响和可验证范围。只取视觉布局，不移植模拟数据。首页、开发工具、网络诊断、网络测速、历史和设置为主入口。
