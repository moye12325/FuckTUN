# FuckTUN v0.5.0-dev.2 · 2026-12-29 验收报告

**结论：Windows x64 本地开发包可以试用。** 不是正式版，也没有更改公开下载。最值得先试的是「首页 → 设置 GitHub 代理 → 预览修改 → 返回调整」：不写入也能看清即将修改的对象。请对照[三分钟指南](../../releases/v0.5.0-dev.2.md)反馈是否能分清保存、复核和实际出站。

## 找到产物

以下均相对仓库根目录，仅保留在本机，未上传 ZIP 或截图到仓库。

| 产物 | 位置 |
| --- | --- |
| 未签名便携包 | `portable/FuckTUN-v0.5.0-dev.2-b3d8996-windows-x64.zip`（5,450,775 字节） |
| 摘要文件 | 同名 ZIP 旁的 `.zip.sha256` |
| 通过验收的程序 | `portable/FuckTUN-v0.5.0-dev.2-b3d8996-windows-x64/FuckTUN.exe` |
| 离线图解 | `portable/ux-dev2-b3d8996/guide.html`，可单独打开，不启动应用；不在便携包内 |
| 合成示例图 | `portable/ux-dev2-b3d8996/overview.png`（带说明拼图），同目录 `SHA256SUMS.txt` 和六张实机原图 |

```text
ZIP SHA-256  c158a423363f544011a0047f6a57e7da1aa57fb11bf32d36fd6d3ab96eebc9d4
EXE SHA-256  f969956beb93284a7380ecc290f1f720089f012ef6d9ba1226945026533d82c2
```

**来源**：解压后的 EXE 在独立 HOME、AppData、WebView2 配置和合成项目中运行，只用 PrintWindow 捕获测试窗口，未截整屏。六张 1468 × 1032 原图均已查阅缩略总览；它们不是原型、用户配置或实测网速。示例中的本机端口不能替代你自己的端口。

1. `01-home.png` 用户层 GitHub 与 GitLab 设置不同。
2. `02-guide.png` GitHub 选择本机 HTTP 代理，GitLab 保持不变。
3. `03-preview.png` 用户级 .gitconfig，单站旧值与新值。
4. `04-result.png` 写入与隔离复核一致，真实路径仍未确认，可撤销。
5. `05-npm.png` 同一个项目，本地安装选项目镜像，全局安装仍用用户官方源。用户 https-proxy 声明仍在。
6. `06-project.png` 无 package.json 的普通 Git 工作树，用户层有本机代理而项目层显式清空。

## 做了什么，证据到哪一层

- 首页展示真实扫描快照，六个主入口保留高级能力。GitHub 引导只写用户级 HTTPS 单站规则，不改 GitLab、SSH、项目文件和系统代理。只选「禁用此站代理」会写空值，不等于删除或证明直连。
- 预览复用原生一次性令牌。配置变化会阻止覆盖，应用后重新扫描。工具复核必须手动触发，仅在隔离环境读回受支持的 Git/npm 子集。验证受阻时不把它显示成成功。切换到项目诊断后需要用户主动选择目录。跳到测速页不自动发出测速请求。
- 内存备份按逆序保留最近 20 次。关闭有备份的会话时出现原生确认，默认不退出。退出后备份丢失，先前保存的设置仍在。强制结束进程和断电不在保护范围。
- 只读项目报告仅表示所选目录在扫描时的声明。普通工作树只解析有限的 origin 和代理语法，不执行项目命令，不跟随 include。SSH 不套用 HTTPS。npm 安装场景按项对照，不凭镜像域名改代理，不把项目源传给用户层写入或测速。复杂或受保护的输入降级，不展示原始远程或令牌。

## 复现与门槛

应用提交 `b3d8996`，Windows 本地 GNU 构建，Rust 1.99.1、Node 22.22.3、npm 10.9.8、Git 2.55.0.windows.3。测试脚本的后续调整不改变上述程序。以已安装依赖的仓库根为当前目录，MinGW 仅加入构建进程 PATH。以下分开运行，前序失败即停止。桌面验收在可用的 Windows 交互会话中串行运行，每组使用新的 pwsh 和临时目录。

```powershell
node --experimental-strip-types --test scripts/*.test.mjs
npm.cmd run build
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo test --locked --offline --manifest-path src-tauri/Cargo.toml
cargo test --locked --offline --manifest-path src-tauri/Cargo.toml config::evidence::replay::tests:: -- --ignored --test-threads=1
cargo build --locked --offline --release --manifest-path src-tauri/Cargo.toml
# 可选补测：仅在已有 Playwright 可由 Node 解析且 Edge 已就绪时运行
node scripts/guide-layout.cjs

$base='portable/FuckTUN-v0.5.0-dev.2-b3d8996-windows-x64'
$expected='c158a423363f544011a0047f6a57e7da1aa57fb11bf32d36fd6d3ab96eebc9d4'
if ((Get-FileHash -LiteralPath "$base.zip").Hash -ne $expected) { throw 'ZIP mismatch' }
$dest="portable/recheck-$([guid]::NewGuid())"
Expand-Archive -LiteralPath "$base.zip" -DestinationPath $dest -ErrorAction Stop
$exe="$dest/FuckTUN.exe"
pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -Executable $exe -VerifyGuided
pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -Executable $exe -VerifyGuided -GuidedCase Cancel
pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -Executable $exe -VerifyGuided -GuidedCase Confirm
pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -Executable $exe -VerifyProject
pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -Executable $exe -VerifyGit
pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -Executable $exe -VerifyTools
pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -Executable $exe -VerifyHistory
pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic -Executable $exe
```

| 检查 | 实际结果 |
| --- | --- |
| 基线 → 当前 | Node 118 → 127 通过，0 跳过；Rust 112 → 115 通过，9 默认忽略。另单跑 5 项隔离 CLI 全过。剩下 4 项未跑：两个公开下载、Git 超时和本地真实扫描。TS/Vite、fmt、release 通过。 |
| 前端补测 | Edge 无头 + 生产构建 + 合成 IPC，中文/英文各 930×680 和 744×544。Tab、Enter、Space、Escape、端口校验、预览取消、受阻解释、撤销、清除项目报告、手填端口带入测速页通过。检查了主要容器横向边界、存储键和请求白名单。非原生 DPI 测试。 |
| 打包 | ZIP 重新解压，EXE、WebView2Loader.dll、LICENSE、使用说明.txt 四项分别比对压缩流、构建输入和解压文件 SHA-256 一致。 |
| Guided | 预览取消哈希不变，提交、GitLab 保留、手动复核、关闭选否、撤销恢复原字节；预览后及撤销前外部修改均拒绝覆盖。非标准代理隐藏且编辑禁用。 |
| Guided · Cancel | 禁用此站代理 → 预览 → 返回调整 → 取消；直接退出无备份提示，原文件 SHA-256 不变。 |
| Guided · Confirm | 核对仅 GitHub 代理值清空；重选相同值不可重复提交，重扫仍为两站禁用。关闭选是后正常退出，文件与保存后哈希一致。 |
| Project | 原生选目录 A/B、Git-only、认证地址保护、取消、清除、无效目录、英文、换页、合成敏感标记负控、文件哈希与缺失文件未创建均通过。 |
| Git / Tools | GitLab 未设显示继承；Git 与 npm 修改前、修改后和撤销后复核，环境覆盖阻止 Git 重放，外部变化使结果作废。 |
| History | 使用不含 Node 的测试 PATH，使 npm 请求在启动前失败，验证本地历史启停、清空和失败分组；不代表成功测速。 |
| Base | 合成配置写入/撤销、Clash 扩展夹具、软件源中心、工具能力及实验室入口通过，跳过公开取消步骤。 |

首次六组日志在本机 `portable/b3d8996-*.log`，Project 以 `b3d8996-Project-final.log` 为准，原失败日志保留。每个场景独立检查退出码和专属成功标记。

## 断点复验 · 2026-12-29

- 原交付对应的 [23814bd Windows CI](https://github.com/moye12325/FuckTUN/actions/runs/52422875314) 已通过。测试脚本 `f05b3aa` 加入 Cancel / Confirm；请勿用旧脚本，它可能忽略参数、运行默认场景并返回成功。两组必须分别看到 `Offline guided cancel passed` 和 `Offline guided confirm passed`。混用模式、拼错参数等六项负控在启动前均被拒绝。
- 复核 ZIP 摘要和四项内容，再解压到新目录。上表八组桌面测试全部退出 0，专属标记逐项匹配；本机日志 `portable/recheck-2872d6f1-final-*.log`。重跑 Node 127/127、前端构建、fmt、Rust 115 通过 / 9 忽略、隔离 CLI 5/5 和四种前端布局均通过。未重建 release，不以 CI 构建物代替实测包。
- 离线图解在 Edge 离线环境下验证宽 1440、930、390 像素，六个导航锚点均可用，图片与六张原图逐字节一致，无额外请求。桌面仍限单机；未获得独立评审。

## 异常和下一步

- 首轮应用无关闭拦截；键盘回归发现手填 3128 被重置为 7897；预览对项目覆盖描述过强。均已修复并复测。受保护夹具中两个站点均需核对，测试由错误期待一处改为两处。
- 解压 Project 首轮未取得英文下拉项；后续出现文件夹未确认、未得到预期 A 结果。未能证明每次失败的底层原因。收紧为检查所选进程的文件夹输入回读、按名称定位语言控件、菜单关闭时有限重开；没有跳过英文或放宽项目断言。诊断运行和最终脚本在同一解压版均通过，桌面时序仍需在不同机器复核。
- 两次子代理请求受服务限制，改由主会话分批开发、复查和自动化验证，无独立人或模型评审。[Draft PR #26](https://github.com/moye12325/FuckTUN/pull/26) 包含尚未合入 main 的 dev.1 基础；[应用提交的 Windows CI](https://github.com/moye12325/FuckTUN/actions/runs/52350810634) 通过。CI 构建物不是上述本机 ZIP。未合并、未发布、未改官网。
- 未操作真实用户配置、剪贴板、系统网络或 TUN；没有自动公开测速。未验证真实 IDE/AI 子进程、Clash 最终出口、完整隐私审计、系统缩放切换、联网下载及其他工具版本。不要从截图推断提速。
- 下一步先收集首次试用反馈，再推进 [D06–D07](../../superpowers/plans/2026-12-28-v050-project.md) 的复杂来源解释。系统/XDG、includeIf、URL 重写、多工作树、npm 工作区、scope、锁文件及优先级求值不在本次承诺范围。不要在验收前扩大自动写入。
