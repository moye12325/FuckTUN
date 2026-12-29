## 进度 · 01:05 起

- 基线 038a1f0，方案已获准，先测后改。
- 基线：Node 118/118、前端构建、Rust fmt、Rust 112 通过/9 忽略。两次子代理均被服务拒绝（403），改主会话串行，无独立人工或模型复核。
- A/B：旧 dev.1 实跑缺入口；加入首页、引导、结果页后 Node 123 项通过，补受保护继承反例后 guidance 5/5。首轮 release EXE 的 Guided 和 Base 已过，外部修改先被来源校验拦截，已按实际拒绝阶段修正断言。首轮实机截图暴露通用 section 间距叠加，已收紧。退出提醒为持久文字，非关闭拦截。最终验收另跑。
- `d922ed9` B 最小包已独立解压四项哈希一致，Guided 通过，仅内部断点。C：新增 Git 普通目录只读层，原生先红 2 项，修正后 `cargo test --locked --offline --manifest-path src-tauri/Cargo.toml project::` 8/8。`node --experimental-strip-types --test scripts/project.test.mjs scripts/npmPreview.test.mjs` 先缺导出，补齐后 17/17。前端与 release 构建、`-VerifyProject` 和 Base 桌面已过，包含 Git-only、受保护远程与用户镜像提示。GitHub main 较当前分支无独有提交；未合并。
- B 加固：旧 EXE 接到 WM_CLOSE 后直接退出，现由 Windows 原生提示保护仍有备份的会话，默认否。实测取消关闭、撤销原字节、预览后及撤销前外部编辑拦截、GitLab 继承与两站受保护禁用均通过。受保护夹具会产生两处“需手动核对”，纠正了单处断言。快捷入口曾把手填的 3128 丢成 7897，修正为继承已确认的 GitHub 端口；预览明确项目仍可覆盖。CI 纳入全部 Node 测试。
- D 打包前：Node 127/127、生产前端、fmt、Rust 115/9 忽略、release 通过；另显式跑隔离 CLI 5/5。`node scripts/guide-layout.cjs` 使用本机已有 Playwright 和 Edge，生产构建 + 模拟 IPC，中英各 930×680、744×544（125% 等效逻辑尺寸，不是系统 DPI 实测）均过。桌面交付看后续独立解压门槛。
- D 本机交付：应用提交 `b3d8996`，独立解压的四个文件与 ZIP 流、构建输入三方一致。Guided、Git、Tools、History、Base 各有专属通过标记。Project 初测语言下拉选项缺失，后两次遇到原生目录选择时序异常；新增文件夹输入回读、收窄 UIA 作用域及有限等待后，诊断运行与最终脚本在原解压程序均通过，未重打包或覆盖原失败日志。六张实机原图与带注释总览已核对。详情见[报告](REPORT.md)、[三分钟指南](../../releases/v0.5.0-dev.2.md)。
- 已推独立分支，[Draft PR #26](https://github.com/moye12325/FuckTUN/pull/26) 应用提交的 Windows CI 通过。最后一批仅脚本和文档；最新运行以 PR Checks 为准。未合并、未发布、未改官网。接下来等用户验收，再按 D06–D07 推进；真实联网路径、用户终端与独立评审仍未覆盖。

## 断点恢复 · 2026-12-29 上午

- 从 `23814bd` 干净分支恢复。该提交的 [Windows CI](https://github.com/moye12325/FuckTUN/actions/runs/52422875314) 成功。原 ZIP、构建输入、原解压目录和六组最终日志均在，非应用打包失败。离线图解已生成，补充说明与摘要未收齐，重跑本机收尾脚本后已补齐。独立委派仍报 403，无法据此认定原会话中断原因；本轮由同一会话复核。
- 补验先红：`-VerifyGuided -GuidedCase Cancel` 和 `Confirm` 在旧脚本均退出 0 却只打印默认场景标记；`-VerifyGit -VerifyTools` 也没有在启动前拒绝。改为严格参数绑定、互斥场景及单独的专属断言。六种参数负控均在启动应用前失败；新目录解压后 Cancel、Confirm 和默认 Guided 分别通过。应用仍为 `b3d8996`，不重新打包。
- `f05b3aa` 对相同 ZIP 的全新解压目录串行完成八组桌面验证，均核对进程退出码及专属标记。Node、Rust、隔离 CLI、生产前端、布局、离线图解复验通过，命令及未测项见[报告](REPORT.md)。无需修改或重打应用。仍沿用 Draft PR #26，最新脚本和报告的 CI 以 PR 对应提交为准。
