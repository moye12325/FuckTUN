# 产品站和展示素材维护

[中文](https://moye12325.github.io/FuckTUN/) · [English](https://moye12325.github.io/FuckTUN/en.html)

在仓库根目录执行，无需安装 npm 依赖或打开桌面版：

```powershell
node scripts/build-site.mjs
node --test scripts/site.test.mjs scripts/showcase.test.mjs
```

打开 `site-dist/index.html` 和 `site-dist/en.html`。检查窄屏、键盘、关闭动图后焦点、三张静态图、语言切换和校验命令。禁用脚本时，演示和截图仍应是普通链接。构建只复制列出的文件到独立目录，不使用桌面应用的 `dist/`。[Pages 工作流](../.github/workflows/pages.yml)从 `main` 的干净检出构建、验证并发布，支持手动重跑。不要把本机输出目录或测试配置提交到仓库。

## v0.6.0 候选站点

`feat/terminal-hub` 只允许手动触发本分支工作流，留空 `release` 仅构建和验证，不发布。下载地址按候选标签固定，未发布前不得切换生产站点。正式发布后验证两个附件、核对环境允许的分支，再由维护者填写 `release=v0.6.0` 触发，部署仍使用受保护的 `github-pages` 环境。若仅允许 `main`，保持现有站点，等待授权；不得为部署合并或重置默认分支。生产验收核对两种语言的标题、版本、Wiki、下载链接及三张图。

首页、授权预览、复核结果取自 `scripts/smoke.ps1 -SkipPublic -VerifyGuided -CaptureDir <空目录>` 对 v0.6.0 便携程序的合成桌面验收。只捕获应用窗口。旧演示和测试数据仍显式标出历史版本。

## 更新时核对

- 发布后再修改两份 README、两种语言的站点、校验示例、截图和测试基线。区分公开版本与开发版。检查压缩包及校验文件实际存在。
- [14 秒演示](../docs/images/demo.gif)取自 v0.4.1 隔离窗口，五个状态各 2.8 秒：Git 按主机配置 → 编辑 GitHub 端口 → 预览差异后取消 → npm 保持当前源测速 → 等待手动开始。不要拍摄个人配置或模拟成功结果。英文界面截图来自未发布的开发构建。
- [测速协议](../docs/BENCHMARK.md)是图表数据源。`node scripts/render-benchmark.mjs` 离线重建两版 SVG。若变更实验批次、平台、版本或超时，需同时校对脚本、测试、正文和站点；不得把旧冷安装改称升级，或只替换失败样本。
- [分享卡片](../docs/images/social-preview.png)为 1280 × 640 PNG。网站使用 Open Graph；仓库分享图需另行在 GitHub 仓库 Settings → General → Social preview 上传同一文件。更换 Pages 域名时同步修改两页的 `og:image` 和 README 入口。
