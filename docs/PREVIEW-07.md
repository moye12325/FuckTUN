# FuckTUN · Windows x64 本地预览 / Local preview

这是 v0.7 方向的开发包，不是正式发布；应用内版本仍为 0.6.0。需要 Windows x64 和 WebView2 Runtime。先完整解压到全新的本地目录，保留同目录 WebView2Loader.dll，再打开 fucktun.exe。不要同时用两个版本编辑同一份设置。

## 第一次用：一次只解决一个问题

1. **GitHub 下载慢**：先打开 Clash，首页核对端口。点「设置 GitHub 代理 → 使用本地代理」，预览修改前后和影响范围。确认端口、域名、范围无误才授权并应用。GitLab 慢则从首页点 GitLab 对应的「查看设置」，单独核对 gitlab.com，别改通用代理。仅针对 Git HTTPS，不覆盖 SSH、gh 或浏览器。
2. **npm 安装慢**：从首页 npm「查看设置」确认默认源、代理和排除项。国内镜像也可能更适合直连，先比较同一个源，不要同时换源和改代理。用户 .npmrc 可能由多个项目和工具共用，修改默认源还可能影响发布。项目配置或环境变量可能覆盖它。
3. **如何知道改对了**：已保存只代表文件检查，不等于已连通。先在原终端重试原命令。「只有 Agent 慢」说明如何在两个 PowerShell 里对比 doctor 输出。只检查继承的变量，不会替你改 Agent 或启动终端。「只查站点响应」需手动选择公开站点并点击检查，两次 HEAD 不代表下载速度。重型下载另看 LAB-GUIDE.md；无带宽限制，游戏中不要跑。
4. **改错怎么办**：「变更记录」可逆序撤销本次最多 20 步。退出后默认无法撤销。若出现「退出后保留恢复点」，可为最近一次简单 GitHub/GitLab 或 npm 本地代理设置手动保存一个由当前 Windows 账户保护的恢复点。重新打开后在「变更记录 → 预览恢复」核对并授权。文件有外部改动会拒绝恢复。它不能替代完整备份；重要配置请事先自行备份。

不改系统代理、Clash 公共规则或整窗环境，不开启 TUN。不代表所有开发工具都能改写，也不保证提速。需要英文可在侧栏切换。

## English

Unreleased v0.7 work; embedded version still 0.6.0. Extract into a fresh local folder and keep WebView2Loader.dll beside the executable. Requires Windows x64 and WebView2 Runtime. Do not edit the same settings from two builds at once.

Start with one tool on Home. Check the port, preview the change and review its scope before granting approval. Git HTTPS rules do not configure SSH or gh. A user .npmrc can affect other projects, tools and publishing. Retry the original command: saving a file or receiving a HEAD response does not demonstrate download speed. Compare inherited environment variables with doctor for agent issues. Downloads share bandwidth; avoid large experiments while gaming.

Undo up to 20 changes in reverse order before exit. For eligible GitHub/GitLab and npm proxy changes only, optionally keep one Windows user-protected recovery point in Change history. Restart, preview and authorize restoration. External changes block restore. Keep separate backups of important files. No system proxy, Clash public rule or whole-terminal changes.
