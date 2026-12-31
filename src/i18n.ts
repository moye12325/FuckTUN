export const english = {
  "确认本次下载": "Confirm this download",
  "每批最多 12 个阶段，模拟升级包含准备和升级。请选择 1 轮或单个源。": "Up to 12 stages per batch, including upgrade setup. Choose one round or one registry.",
  "共 {count} 个下载阶段，可能占满共享带宽。不限制流量或网速，游戏中建议稍后再测。": "{count} download stages. No byte or speed cap. Shared bandwidth may saturate; avoid testing while gaming.",
  "还是很慢？": "Still slow?",
  "只有 Agent 慢": "Only my agent is slow",
  "只查站点响应": "Check site response only",
  "对比下载实验": "Compare downloads",
  "显示所有工具": "Show all tools",
  "终端正常，只有 Agent 慢？": "Terminal fine, agent slow?",
  "在普通 PowerShell 和 Agent 的 PowerShell 子终端，分别从解压目录运行：": "In both a regular PowerShell and the agent's PowerShell child, run this from the extracted directory:",
  "比较两边的代理端口、排除项和源变量。不同就先检查 Agent 的启动方式；相同再检查项目覆盖。": "Compare proxy ports, exclusions and source variables. If different, check how the agent starts. Otherwise check project overrides.",
  "只读本次继承的变量，不读配置文件，不联网。": "Inherited variables only. No config file reads or network requests.",
  "修改前：": "Before: ",
  "修改后：": "After: ",
  "回到原来的终端或 Agent，重试刚才的 Git 命令。": "Retry the Git command in the original terminal or agent.",
  "先核对 Clash 的端口，并确认代理已启动。": "Check the Clash port and make sure the proxy is running first.",
  "先检查设置是否被覆盖，不要重复写入。": "Check for overrides first. Do not write again.",
  "这里只检查设置，未测试连接或下载速度。": "Settings only. Connectivity and download speed have not been tested.",
  "项目设置可能不同。要确认是否使用代理，请查看 Clash 连接记录。": "Projects may override these settings. Check Clash connections to verify proxy use.",
  "查看可能读取设置的工具": "Show tools that may read these settings",
  "查看撤销与恢复": "Undo and recovery",
  "退出前可撤销。可在「变更记录」查看恢复选项。": "Undo before exit. See Change history for recovery options.",
  "将修改原文件。退出前可撤销，不自动保存恢复点。": "This changes the file. Undo before exit. No automatic recovery points.",
  "恢复点已保存": "Recovery point saved",
  "已恢复原设置，文件回读一致。": "Settings restored and file verified.",
  "恢复点已删除，工具设置未改变。": "Recovery point removed. Tool settings unchanged.",
  "退出后保留恢复点": "Keep a recovery point after exit",
  "预览恢复": "Preview restore",
  "删除恢复点": "Remove recovery point",
  "确认保留": "Confirm save",
  "确认恢复": "Confirm restore",
  "确认删除恢复点": "Confirm removal",
  "可为这一次修改单独保留恢复点，默认不保存。": "You can keep a recovery point for this change. Off by default.",
  "恢复点已保留。本次运行请按顺序撤销。": "Point saved. Undo in reverse order during this session.",
  "可恢复上次保留的设置。文件若被改过，将拒绝恢复。": "You can restore this change if the file is unmodified.",
  "文件已变化，无法使用这个恢复点。删除恢复点不会改变工具设置。": "The file changed. Restore is blocked. Removing the point does not change settings.",
  "无法安全读取恢复点，未改动文件。": "Cannot safely read the recovery point. No files changed.",
  "跨会话恢复": "Recovery after restart",
  "只删除本机恢复点，不会撤销工具设置。": "Only the recovery point will be removed. No tool settings will change.",
  "只保留这一项的还原数据和校验信息，由 Windows 用户加密保护。下次打开后到「变更记录」恢复或删除。": "Save only the reversal and verification data for this change under Windows user encryption. Restore or delete it in Change history after restart.",
  "恢复将替换这项用户配置，成功后清除恢复点。": "Restores this user setting and removes the point on success.",
  "恢复点操作未确认，请检查文件并重新扫描。": "Recovery action not confirmed. Check the file and rescan.",
  "下载慢？先看看工具怎么连接": "Slow downloads? Check how your tools connect",
  "只检查本机设置，尚未联网测速。修改前会让你确认。": "Local settings only. No speed test yet. Review before saving.",
  "有 {count} 处值得核对": "Things to review: {count}",
  "GitHub 用的是 {port}，Clash 设置的是 {entry}。": "GitHub uses port {port}; Clash lists {entry}.",
  "如果你用了另一个代理，可以保持不变。": "Keep this if you use a different proxy.",
  "GitHub 使用的 {port} 端口暂时连不上。": "GitHub’s configured port {port} was unreachable.",
  "先打开代理软件，再点「重新扫描」。": "Start your proxy app and rescan.",
  "GitHub 使用 {port}，未找到 Clash 端口。": "GitHub uses port {port}. No Clash port was found.",
  "核对 GitHub 设置": "Review GitHub settings",
  "npm 镜像和代理同时开启": "npm mirror and proxy configured together",
  "下载可能绕路。先比较同一个源，不急着换源。": "Downloads may take a detour. Compare the same registry before switching.",
  "检查 npm": "Review npm",
  "本次忽略": "Dismiss for now",
  "不使用代理": "No proxy",
  "未单独设置": "No separate setting",
  "设置了代理": "Proxy configured",
  "未设置代理": "No proxy configured",
  "请核对这个端口。上次扫描没有确认它能连接，保存后下载可能失败。": "Check this port. The last scan did not confirm a listener. Downloads may fail after saving.",
  "用户级 .npmrc 跨项目共享。npm、pnpm、Bun、Yarn 等可能读取；安装脚本也可能看到配置。": "User .npmrc is shared across projects. npm, pnpm, Bun, Yarn and others may read it; install scripts may also see settings.",
  "Git HTTPS 主机规则跨项目生效，包括 IDE 和 Agent 调用的 Git。不配置 SSH 或 gh。": "Git HTTPS host rule across projects, including Git invoked by IDEs and agents. Does not configure SSH or gh.",
  "用户级 pip.ini 跨项目生效，包括 IDE 和脚本调用的 pip。": "User pip.ini affects pip across projects, including IDEs and scripts.",
  "用户级 .condarc 可能由 Conda、Mamba 和 Micromamba 跨环境共享。": "Conda, Mamba and Micromamba may share user .condarc across environments.",
  "用户级 uv 默认索引跨项目生效，不改 pip.ini。": "User uv default index across projects; does not change pip.ini.",
  "用户级 Cargo 代理影响使用此配置的所有项目。": "User Cargo proxy affects all projects using this file.",
  "用户级 Yarn 代理影响使用此配置的所有项目。": "User Yarn proxy affects all projects using this file.",
  "移除会改变后续加载此文件的所有终端及子进程。撤销会恢复整窗设置。": "Removal affects all future shells loading this file and their descendants. Undo restores window-wide settings.",
  "仅修改本机清单，不修改开发工具。": "Only update the local list. No tool changes.",
  "代理不是单个源专用，其他下载和发布也可能受影响。": "This proxy is not registry-specific. Other downloads and publishing may be affected.",
  "改变默认源，不改代理设置。": "Changes the default registry, not proxy settings.",
  "排除域名可能覆盖子域，不限于这个源。": "Bypass can include subdomains, not just this registry.",
  "项目、环境或命令参数可能覆盖用户配置。": "Projects, environment variables or command options may override user configuration.",
  "PATH 中的候选读者：": "Possible readers on PATH: ",
  "发现环境声明：": "Environment declarations: ",
  "授权以上范围": "Allow this scope",
  "已授权此范围": "Scope allowed",
  "影响范围已变化或未授权，请重新预览。": "Scope changed or not approved. Preview again.",
  "切换 uv 默认索引": "Switch uv default index",
  "用户级 uv.toml · 项目配置与命令参数可能优先": "User uv.toml · Project configuration or arguments can override it",
  "只替换已有单一默认索引的 URL，不改 pip.ini 或代理。": "Only replace the URL of the existing single default index. Leave pip.ini and proxies untouched.",
  "启动开发环境": "Start a development session",
  "启动目标": "Launch target",
  "选择可用终端": "Select an available terminal",
  "选择项目并启动": "Choose project and launch",
  "仅本次窗口和子进程生效，不写配置。": "Only this window and its children. No configuration changes.",
  "已有代理或全局直连例外": "Existing proxy or wildcard bypass",
  "仅替换新窗口的代理变量。原有 NO_PROXY 会保留，若含 *，部分工具仍可能全部直连。": "Replace proxy variables in the new window only. Existing NO_PROXY entries are kept, including * which can bypass all proxies.",
  "仅本次替换": "Replace for this session",
  "已发出启动请求。可用 fucktun.exe doctor 核对环境。": "Launch requested. Use fucktun.exe doctor to check the environment.",
  "无法启动，请检查端口或刷新工具列表。": "Could not launch. Check the port or refresh the tool list.",
  "自定义直连清单": "Custom direct hosts",
  "保存直连清单": "Save direct hosts",
  "清空本地清单": "Clear saved list",
  "放弃导入": "Discard import",
  "导入 .txt": "Import .txt",
  "清单已更新并回读确认，工具配置未变。": "List updated and verified. Tool settings are unchanged.",
  "临时导入 {count} 项": "{count} temporary entries",
  "本机保存 {count} 项": "{count} saved locally",
  "本地清单不可安全读取，请核对用户目录中的 .fucktun-direct-v1。": "Cannot safely read the list. Check .fucktun-direct-v1 in your user directory.",
  "导入本地 UTF-8 文本，每行一个自定义域名，最多 64 行。仅显示行号；导入不会保存或修改工具。": "Import a local UTF-8 text file with one custom hostname per line (up to 64). Only line numbers appear. Importing does not save the list or change tools.",
  "对照清单原始行号选择域名。仅添加 Git HTTPS 直连规则。": "Choose a host by its original line number. Git HTTPS bypass only.",
  "旧版终端配置": "Legacy shell settings",
  "旧区块可能影响所有子进程。仅支持预览移除，不自动清理。": "Legacy blocks can affect all child processes. Review before removal; nothing is removed automatically.",
  "授权整个临时窗口": "Authorize the entire temporary window",
  "所有子进程都可能继承代理，包括浏览器、项目脚本和 Agent 的模型请求。仅在此窗口运行目标命令。": "All child processes may inherit the proxy, including browsers, project scripts and agent model calls. Run only your intended commands here.",
  "同意整窗范围并继续": "Allow window-wide scope and continue",
  "清单行号": "Line number",
  "选择写入目标": "Choose target",
  "预览直连规则": "Preview direct rule",
  "在用户目录明文保存域名，并替换原清单。不会修改 Git 或终端。": "Replace the saved list with plain-text hosts in your user directory. Git and shells will not change.",
  "清空本机保存的域名，不移除已写入的规则。本次运行内可以撤销。": "Clear saved hosts without removing applied rules. You can undo this during this session.",
  "仅添加第 {line} 行的 Git HTTPS 空代理项。已有同域规则不会被覆盖。": "Add an empty Git HTTPS proxy for line {line}. Existing rules for this host are protected.",
  "仅向此终端追加第 {line} 行，保留端口及已有例外。部分工具也会绕过子域名。": "Append line {line} to this shell, keeping its port and exceptions. Some tools may also bypass subdomains.",
  "清单：{from} → {to} 项": "List: {from} → {to} entries",
  "未能读取清单，请检查本地 .txt 文件及域名格式。": "Cannot read the list. Check the local .txt file and hostname format.",
  "按开发工具配置代理和软件源": "Configure proxies and sources by tool",
  "为 GitHub 设置代理，让 GitLab 直连，或检查 npm 的源和代理。每次修改先预览。": "Proxy GitHub, keep GitLab direct or check npm settings. Preview each change first.",
  "这里显示用户配置，不代表实际出站路径。项目和环境变量可能覆盖设置。": "User settings, not observed traffic. Projects and environment variables may override them.",
  "公共站点响应检查": "Public site responses",
  "点击后按两种方式分别向所选站点发一次 HEAD，单次最多 6 秒，不跟随重定向。不能据此判断克隆、安装速度或最终出口。": "Click to send one HEAD per path to the selected site (6 s each, no redirects). This cannot show clone or install speed or final egress.",
  "检查所选站点": "Check selected site",
  "不指定代理": "No explicit proxy",
  "本地端口 :{port}": "Local port :{port}",
  "请先在首页填写有效端口。": "Enter a valid port on Home first.",
  超时: "Timed out",
  不可用: "Unavailable",
  连接失败: "Connection failed",
  "PyPI 官方源": "Official PyPI",
  "清华 PyPI 镜像": "Tsinghua PyPI mirror",
  "检测中…": "Checking\u2026",
  目标站点: "Target",
  直连: "Direct",
  本地代理: "Local proxy",
  "本地代理（未填端口）": "Local proxy (no port)",
  "终端环境托管（gh / glab / curl / uv 等）":
    "Managed shell environments (gh / glab / curl / uv, etc.)",
  追加直连例外: "Add NO_PROXY exceptions",
  "保留本机回环和已有例外。不勾选不会删除旧项。":
    "Loopback and existing entries are kept. Unchecked items are not removed.",
  "移除整个托管区块，包括其中的直连例外。":
    "Remove the managed block, including all its NO_PROXY entries.",
  已检测到: "Detected",
  "未在 PATH 检测到": "Not in PATH",
  配置受保护或不可用: "Protected or unavailable",
  "已托管 · :{port} · 直连 {count} 项":
    "Managed · :{port} · {count} direct entries",
  未托管: "Unmanaged",
  启动代理窗口: "Open proxy shell",
  更新托管: "Update",
  托管代理: "Manage proxy",
  移除托管: "Remove",
  常用工具配置: "Core tool configs",
  高级工具: "Advanced",
  "终端环境 Profile · 仅修改受控标记区块，不影响浏览器与 Windows 系统代理":
    "Shell profile · Edits only the FuckTUN managed block. Browsers and Windows system proxy are untouched",
  "连通性检测失败，请稍后重试。": "Connectivity check failed. Please retry.",
  "复核未通过，请重新扫描并在配置检查中核对工具版本与覆盖项。":
    "Check incomplete. Rescan, then review tool versions and overrides in Config checks.",
  复核条件与限制: "Check requirements and limits",
  "已撤销 GitHub 修改，文件回读一致。":
    "GitHub change undone. File readback matched.",

  "信息不足，请核对源、代理和环境变量。":
    "Not enough evidence. Check the registry, proxy and environment.",
  "有排除声明，请核对是否覆盖实际下载域名。":
    "Exclusions declared. Check whether they cover the actual download host.",
  "未见代理声明，不等于网络直连。":
    "No proxy declared. A direct connection is not guaranteed.",
  "有代理声明，实际路径未确认。":
    "Proxy declared. The actual route is unconfirmed.",
  "镜像与代理并存，可能绕行。先比较同一源，再考虑排除。":
    "A proxy could slow this mirror down. Compare routes to the same registry before adding exclusions.",
  显式清空代理: "Explicitly empty",
  本地代理声明: "Local proxy declared",
  "origin 声明为 SSH，不套用 HTTPS 规则。":
    "Origin declares SSH. HTTPS rules do not apply to SSH.",
  "远程地址或配置无法安全判定。请在本机核对引用、改写及认证。":
    "Remote or configuration unclear. Check includes, rewrites and authentication locally.",
  "检测到环境覆盖线索，无法判断最终设置。":
    "Environment overrides are possible. Effective settings are unknown.",
  "这两层未声明代理，不代表直连。":
    "Neither layer declares a proxy. Direct access is not guaranteed.",
  "项目层未声明该目标或通用代理。请核对其他配置层。":
    "No site or general proxy declaration in the project. Check other layers.",
  "项目单独声明了代理规则，其他仓库可能不同。":
    "Only the project declares proxy rules. Other repositories may differ.",
  "通用和站点规则范围不同，不能只按文件顺序判断。":
    "General and site rules differ in scope. File order alone cannot resolve them.",
  "两层同范围声明不同，请核对项目是否有意覆盖用户设置。":
    "Declarations differ for the same scope. Check whether the project override is intentional.",
  "两层都有同类声明，具体地址和实际路径未比对。":
    "Both layers have similar declarations. Addresses and actual routes were not compared.",
  "只看现有仓库的 fetch 声明，不代表新 clone。未读系统、XDG 或命令行设置。":
    "Fetch declarations for this checkout only, not a new clone. System, XDG and CLI settings are not read.",
  "未识别普通 Git 工作树或独立 npm 项目。请检查目录、权限和 64 KiB 限制。":
    "No supported Git checkout or standalone npm project found. Check the directory, permissions and 64 KiB limit.",
  "项目会覆盖用户设置吗？": "Does the project override your settings?",
  "选择普通 Git 工作树或独立 npm 项目根目录。只读，不运行项目命令。":
    "Select a regular Git checkout or standalone npm project root. Read-only; no project commands run.",
  "未识别可读取的普通 Git 工作树，不能排除 Git 覆盖。":
    "No readable standard Git checkout found. Overrides remain possible.",
  "未读取 npm 层：缺少支持的独立 package.json 或项目属于工作区。":
    "npm skipped: missing or unsupported standalone package.json, or a workspace.",

  "Git 网络设置": "Git network settings",
  "GitLab 保持不变。项目配置仍可覆盖这条用户规则。":
    "GitLab stays unchanged. Project settings can override this user rule.",
  退出后不能撤销: "Undo expires on exit",
  返回调整: "Back to settings",
  显式禁用代理: "Proxy explicitly disabled",
  继承通用规则: "Inherits global rule",
  需手动核对: "Review manually",
  默认源待核对: "Check registry",
  有代理声明: "Proxy declared",
  未见代理声明: "No proxy declared",
  "只让 GitHub 走代理？": "Proxy just GitHub?",
  "单独设置 Git HTTPS，不改 GitLab，也不用开启 TUN。":
    "Configure Git HTTPS without changing GitLab or enabling TUN.",
  常用工具: "Common tools",
  访问目标: "Target",
  用户配置: "User settings",
  连接测试: "Connectivity",
  未在此页测试: "Not tested here",
  查看设置: "View settings",
  "仅展示扫描结果，不代表实际网络路径。":
    "Scanned settings only, not the actual route.",
  检查项目覆盖: "Check project overrides",
  "用户配置：代理 · 候选：直连": "User file: proxy · Alternative: direct",
  "用户配置：直连 · 候选：代理": "User file: direct · Alternative: proxy",
  "无法匹配用户配置，仅对照参数。": "No matching user configuration. Comparing parameters only.",
  " 依据上次扫描，不含项目或命令行覆盖。": " Last scan only; excludes project and CLI overrides.",
  "仅用 Windows curl 读取固定公共元数据，单次最多 20 秒。不运行包管理器，不代表安装速度。": "Windows curl fetches fixed public metadata only (20 s timeout). No package manager runs; not an install benchmark.",
  "导出脱敏图表": "Export sanitized chart",
  "已导出 {name}": "Saved {name}",
  "选择本地文件夹保存 SVG，仅含任务、参数组、成功次数与完整组耗时。": "Choose a local folder for the SVG. Only tasks, parameters, counts and complete timings are included.",
  "导出失败，请选择可写的本地文件夹。": "Export failed. Choose a writable local folder.",
  "本次会话锁定路径，不提示优化建议": "Lock routes for this session and hide suggestions",
  "预览优化建议 · 本次中位耗时少 {delta}%": "Preview a change · {delta}% lower median this run",
  "上次扫描对应组：{from} {before} → 建议复测：{to} {after}": "Last scan: {from} {before} → Retry: {to} {after}",
  "保持软件源不变，仅复测这个源的直连参数。不要关闭全局代理或删除已有排除项。": "Keep the registry and retry its direct parameters only. Preserve global settings and existing exclusions.",
  "仅复测该站点的 HTTPS 浅克隆参数。未核实 Git 首跳，不推断其他仓库或 SSH。": "Retry this host’s HTTPS shallow clone only. Git first hop unknown; no inference about other repositories or SSH.",
  "三轮同产物，至少少用 10% 且节省 100 毫秒。只读预览，不会改配置。": "Three matching rounds, at least 10% and 100 ms saved. Read-only preview; no configuration changes.",
  隔离复核一致: "Isolated check matched",
  等待手动复核: "Awaiting manual check",
  复核受阻: "Check blocked",
  复核不一致: "Check did not match",
  无法确认: "Not confirmed",
  结果已过期: "Result expired",
  设置已保存: "Settings saved",
  保存结果待核对: "Save not confirmed",
  用户文件: "User file",
  写入与重新扫描一致: "Write matched the rescan",
  "请检查外部修改，勿重复写入。":
    "Check for outside edits before writing again.",
  "正在复核…": "Checking\u2026",
  "在隔离副本中复核 Git 和 npm 支持项，不访问远程。":
    "Checks supported Git and npm settings in isolation, without remote access.",
  "复核 Git 设置": "Check Git settings",
  项目覆盖: "Project overrides",
  "未选择项目，无法判断": "Unknown until a project is selected",
  "此处未联网，需手动测速": "No requests made here. Run a manual test.",
  "前往 GitHub 测速": "Go to GitHub test",
  实际路径: "Actual route",
  实际路径未确认: "Actual route unconfirmed",
  "测速成功也不能证明出站路径。请核对 Clash 连接记录。":
    "Even a successful test cannot prove egress. Check connections in Clash.",
  "仅本次运行可撤销，退出后备份丢失。":
    "Undo is session-only. Backups expire on exit.",
  返回首页: "Back home",
  "如何连接 GitHub？": "How should Git connect to GitHub?",
  "只调整用户级 .gitconfig。项目、环境变量和命令行仍可能覆盖它。":
    "Only your .gitconfig changes. Projects, environment variables and CLI options can override it.",
  当前设置: "Current setting",
  禁用此站代理: "Disable proxy for this site",
  "端口可连接，尚未测试 GitHub": "Port reachable; GitHub not tested",
  "端口可用性未确认，请核对代理设置。":
    "Port not verified. Check your proxy settings.",
  "配置受保护或可能被覆盖，请先查看配置检查。":
    "Protected or possibly overridden. Review configuration checks first.",
  "与当前规则相同，无需写入。": "The rule already matches. No write needed.",
  "写入空值，不删除规则，也不保证网络直连。":
    "Writes an empty value instead of removing the rule. Direct access is not guaranteed.",
  "只影响 Git 通过 HTTPS 访问 github.com，不修改 SSH、浏览器或系统代理。":
    "Only Git HTTPS for github.com changes. SSH, browsers and system proxies are untouched.",
  保持不变: "Unchanged",
  高级设置与配置来源: "Advanced settings and sources",
  "确认应用之前不会写入。": "Nothing is written until you confirm.",

  网络概览: "Network overview",
  首页: "Home",
  设置: "Settings",
  网络诊断: "Diagnostics",
  网络测速: "Speed tests",
  "设置 GitHub 代理": "Set up GitHub proxy",
  预览修改: "Preview changes",
  应用并检查: "Apply and check",
  撤销本次修改: "Undo this change",

  项目诊断: "Project diagnostics",
  选择项目: "Choose project",
  重新选择并扫描: "Choose and rescan",
  清除结果: "Clear report",
  "npm 安装时会用哪个源？": "Which registry would npm use?",
  "选择含 package.json 的独立项目根目录。只读本地配置，不运行安装脚本。":
    "Choose a standalone project root with package.json. Reads local settings only; no install scripts run.",
  项目安装: "Local install",
  全局安装: "Global install",
  "项目设置优先，缺少的键再看用户配置。":
    "Project settings take priority; missing keys fall back to user settings.",
  "跳过项目 .npmrc，仍读取用户配置。":
    "Skips the project .npmrc but still reads user settings.",
  待读取: "Awaiting selection",
  用户层: "User",
  项目层: "Project",
  未声明: "Not declared",
  已声明: "Declared",
  "npmmirror 镜像源": "npmmirror registry",
  受保护或格式不支持: "Protected or unsupported syntax",
  文件不可安全读取: "Cannot safely read file",
  "用户配置已重定向，未读取。":
    "User configuration is redirected and was not read.",
  "检测到 npm_config_*，文件优先级无法确认。":
    "Found npm_config_* variables. File precedence is uncertain.",
  "本进程存在代理或排除变量，无法确认代理路径。":
    "This process has proxy or bypass variables. Routing is uncertain.",
  "项目换了源，但仍继承用户层的代理设置。镜像不等于直连。":
    "The project changes the registry but inherits a user proxy setting. A mirror does not imply a direct connection.",
  "项目覆盖了用户源。两种命令使用不同的配置层，这本身不是冲突。":
    "The project overrides the user registry. Different configuration layers are not a conflict by themselves.",
  "npm 10 · 手动快照": "npm 10 · Manual snapshot",
  "仅比较默认源与代理声明。未读 global 文件，不判断实际出站。本进程不代表其他终端。":
    "Default registry and proxy declarations only. No global file or actual route checked. Other terminals may differ.",
  "不支持工作区、作用域包或锁文件地址。配置变动后请重新选择。":
    "Workspaces, scoped packages and lockfile URLs are out of scope. Reselect after changes.",
  "请选择本机固定磁盘上的独立目录，避免链接和用户主目录。":
    "Choose a standalone directory on a local fixed drive, not a link or your home directory.",
  "无法读取有效的 package.json。请检查目录、权限及 64 KiB 大小限制。":
    "No readable, valid package.json. Check the folder, permissions and 64 KiB size limit.",
  "暂不支持工作区，请选择独立项目。":
    "Workspaces are not supported. Choose a standalone project.",
  "无法打开目录选择器，请在 Windows 桌面应用中重试。":
    "Cannot open the folder picker. Retry in the Windows desktop app.",
  "用户级 .gitconfig · 仅修改 HTTPS 精确域名，不影响 SSH":
    "User .gitconfig · Exact HTTPS hosts only. SSH is unaffected",
  "用户级 .npmrc · 也可能影响 pnpm，项目配置可能覆盖这里的设置":
    "User .npmrc · May also affect pnpm. Project settings can override this file",
  "%APPDATA%\\pip\\pip.ini · install / download 专项优先于 global，虚拟环境可能覆盖用户设置":
    "%APPDATA%\\pip\\pip.ini · install and download take precedence over global. Virtual environments may override user settings",
  "~/.condarc · proxy_servers 按目标协议分开设置。Mamba 和 Micromamba 也可能读取此文件，活动环境可能覆盖":
    "~/.condarc · proxy_servers is set per destination protocol. Mamba and Micromamba may also read this file. Active environments can override it",
  "用户级 .yarnrc.yml · 仅适用于 Yarn 2+，项目配置和环境变量可能优先":
    "User .yarnrc.yml · Yarn 2+ only. Project settings and environment variables may take precedence",
  "Cargo 用户 config.toml · http.proxy 影响所有源。项目配置或环境变量可能优先":
    "User Cargo config.toml · http.proxy affects all sources. Project settings or environment variables may take precedence",
  "当前订阅前置规则 · 仅新增精确域名，不修改订阅下载文件":
    "Active profile · Adds exact domains to prepended rules without changing the downloaded profile",
  代理规则: "Proxy rules",
  软件源中心: "Source hub",
  网络实验室: "Network lab",
  工具清单: "Tool inventory",
  "只检查是否能找到命令，不启动程序，也不改变终端的代理。": "Checks for commands without running them or changing terminal proxies.",
  配置检查: "Config checks",
  变更记录: "Change history",
  "未设置 · 继承": "Not set · Inherit",
  "禁用 Git 代理（空值）": "Disable Git proxy (empty value)",
  空值: "Empty value",
  关闭: "Close",
  "已执行写入，但文件回读未确认。请检查外部修改后再操作。":
    "Write performed, but file contents could not be verified. Check for external changes before continuing.",
  "已写入，文件回读一致。请在对应工具中核对生效范围。":
    "Written and verified on disk. Check the effective scope in the tool.",
  "端口必须在 1 到 65535 之间": "Enter a port from 1 to 65535",
  确认写入: "Confirm write",
  "只改用户 pip.ini 的 global.index-url，可能影响 install、download 等命令。不会更改证书或代理。":
    "Only global.index-url in your pip.ini changes. This may affect install, download and other commands. Certificates and proxies stay unchanged.",
  "只替换 .condarc 中唯一的 main 地址，不展开 defaults，不改代理或排序。请确认镜像可信度和同步状态。":
    "Only the single main URL in .condarc changes. This does not expand defaults or change proxies or order. Check mirror trust and freshness.",
  "只改用户 .npmrc 默认 registry。此变更影响安装、更新及可能的发布目标。不会同步代理或凭证，请先核对镜像可信度、同步情况与团队发布流程。":
    "Only the default registry in your .npmrc changes. This affects installs, updates and potentially publishing. Proxies and credentials are not synced. Check mirror trust, freshness and your team's publishing process first.",
  "只追加 noproxy，镜像域名及其子域可绕过本地代理，不改变 registry。":
    "Only appends to noproxy. The mirror domain and its subdomains may bypass the local proxy. The registry stays unchanged.",
  "本次会修改原配置文件。可在本次运行期间撤销，关闭软件后不保留备份。":
    "This changes the original configuration file. Undo is available only in this session. Backups are discarded on exit.",
  精确域名: "Exact domain",
  配置项: "Setting",
  "在 PyPI 与清华镜像之间切换。请先确认团队允许使用该索引。":
    "Switch between PyPI and the Tsinghua mirror. Check that your team permits this index first.",
  "在官方 main 与清华镜像之间切换。仅修改用户文件。":
    "Switch between the official main channel and the Tsinghua mirror. Only the user file changes.",
  "在 npm 官方源与 npmmirror 之间切换。预览会显示具体地址。":
    "Switch between the official npm registry and npmmirror. Preview shows the exact URL.",
  "保留既有排除项，追加 registry.npmmirror.com。":
    "Keep existing exclusions and append registry.npmmirror.com.",
  出站策略: "Outbound policy",
  选择公共域名: "Choose a public host",
  "其他规则（已隐藏）": "Other rule (hidden)",
  已隐藏: "Hidden",
  "自定义域名（已隐藏）": "Custom hosts (hidden)",
  "{count} 项 · 请在原文件中核对": "{count} entries · Check the original file",
  选择当前订阅中的策略组: "Choose a group from the active profile",
  "快选：": "Quick picks: ",
  "运行配置中首条相关域名规则：":
    "First related domain rule in the running config: ",
  未找到: "Not found",
  "。不包含规则集、进程、IP 等动态匹配。":
    ". Excludes dynamic matches such as rule sets, processes and IP addresses.",
  应用策略: "Policy",
  排除列表: "Exclusion list",
  使用本地代理: "Use local proxy",
  "继承 · 移除此项": "Inherit · Remove this setting",
  "域名或地址，用逗号隔开": "Domains or addresses, comma-separated",
  "HTTP 代理端口 · 127.0.0.1": "HTTP proxy port · 127.0.0.1",
  "含条件引用时不写入。仓库、环境变量和 URL 重写仍可能影响结果；空值不证明实际直连。":
    "Writes are blocked for conditional includes. Repository settings, environment variables and URL rewrites may still affect the result. An empty value does not prove a direct connection.",
  "这是工具级配置，不仅限于官方源。请先核对私有源和环境变量。":
    "This setting applies to the entire tool, not just official sources. Check private sources and environment variables first.",
  "检测到：": "Detected: ",
  返回编辑: "Back to edit",
  取消: "Cancel",
  预览变更: "Preview changes",
  "正在重新读取配置，请稍后编辑。":
    "Reading configuration. Please wait before editing.",
  "测速期间暂不能编辑配置，请先停止测速。":
    "Stop the benchmark before editing configuration.",
  "操作进行中，请稍后编辑。":
    "An operation is in progress. Please wait before editing.",
  "已撤销，文件回读一致。":
    "Undo verified on disk.",
  "已执行撤销，但文件回读未确认。请检查外部修改。":
    "Undo performed, but file contents could not be verified. Check for external changes.",
  未检测到端口: "No port detected",
  重新扫描: "Rescan",
  添加规则: "Add rule",
  "读取本机配置中…": "Reading local configuration…",
  "请点击右上角的“重新扫描”后再操作。":
    "Click Rescan at the top right to continue.",
  "当前订阅 · 前置规则": "Active profile · Prepended rules",
  本地代理入口: "Local proxy",
  未知: "Unknown",
  "用于新规则和测速，不修改 Windows 系统代理。":
    "Used for new rules and benchmarks. Does not change the Windows system proxy.",
  本地代理端口: "Local proxy port",
  端口: "Port",
  已监听: "Listening",
  未验证: "Unverified",
  "前置规则 ·": "Prepended rules ·",
  搜索域名或配置项: "Find domain or setting",
  目标域名: "Target domain",
  当前配置: "Current setting",
  来源: "Source",
  操作: "Actions",
  默认代理: "Default proxy",
  "关键词 · ": "Keyword · ",
  继承默认: "Inherit default",
  "禁用 Git 代理": "Git proxy disabled",
  未设置: "Not set",
  当前订阅: "Active profile",
  编辑: "Edit",
  "转 Git": "To Git",
  只读: "Read-only",
  联动: "Link",
  没有匹配的规则: "No matching rules",
  "未设置的常用域名只作快捷入口。继承不保证直连。":
    "Unset domains are shortcuts only. Inheritance does not guarantee a direct connection.",
  "保存后需在客户端重载核对，不代表已命中。":
    "Reload and verify in the client after saving. Saving does not prove a match.",
  "已配置 pip 子命令代理。修改 global.proxy 不会替换 install 或 download 的专项设置。":
    "pip has command-specific proxies. Changing global.proxy will not replace install or download settings.",
  "直连和代理，哪条更快？": "Which is faster: direct or proxy?",
  "GitHub / GitLab 浅克隆对照": "Compare shallow clones from GitHub and GitLab",
  "隔离安装 Claude Code、Codex 或 Gemini CLI":
    "Install Claude Code, Codex or Gemini CLI in isolation",
  "对比 NumPy wheel 下载耗时": "Compare NumPy wheel download times",
  "对比官方 win-64 索引下载耗时":
    "Compare official win-64 index download times",
  配置来源: "Configuration sources",
  "只读检查当前进程与用户级文件。未扫描项目、系统级 Git、命令行参数或 SSH。":
    "Read-only check of this process and user files. Projects, system Git settings, command-line arguments and SSH are not scanned.",
  "未找到 Git": "Git not found",
  当前进程代理变量: "Proxy variables in this process",
  未检测到常用代理变量: "No common proxy variables detected",
  "同一项可能被多处配置覆盖。重复键、含账号或不支持的值将拒绝写入。外部编辑后请重新扫描。":
    "Settings may be overridden elsewhere. Writes are blocked for duplicate keys, credentials and unsupported values. Rescan after external edits.",
  本次运行: "This session",
  "按时间倒序保存最近 20 次写入，只能依次撤销。退出软件后内存备份清空，原生配置继续生效。":
    "The last 20 writes are listed newest first and can only be undone in order. Closing the app clears in-memory backups, not the native configuration changes.",
  撤销: "Undo",
  还没有写入记录: "No writes yet",
  "撤销最近一次写入？": "Undo the latest write?",
  "恢复用户默认源也可能影响共用 .npmrc 的 pnpm、Bun。":
    "Restoring the default registry may also affect pnpm and Bun if they share .npmrc.",
  "· 若文件已被外部修改，将拒绝覆盖。":
    "· Files changed externally will not be overwritten.",
  确认撤销: "Confirm undo",
  工具能力矩阵: "Tool capabilities",
  开发工具: "Developer tools",
  读取范围: "Read scope",
  可修改并撤销: "Edit and undo",
  专属测速: "Benchmark",
  开发验证: "Development checks",
  已发现: "Found",
  未发现: "Not found",
  全部工具: "All tools",
  软件源与网络路径: "Sources and network paths",
  "列出本版支持上限，并非当前配置都可写。开发验证不代表本机版本或实际出站。":
    "Maximum supported scope, not a guarantee of write access. Development checks do not verify your version or actual outbound route.",
  "只读识别用户文件与本进程环境。项目、全局配置、其他终端和命令参数可能改变结果。":
    "Read-only scan of user files and this process. Projects, global settings, other terminals and command arguments may change the result.",
  返回软件源: "Back to sources",
  工具能力: "Capabilities",
  按工具生态筛选: "Filter by ecosystem",
  搜索工具: "Search tools",
  按识别结果筛选: "Filter by detection status",
  不限状态: "All statuses",
  "PATH 已发现": "Found in PATH",
  需复核: "Needs review",
  "筛选受保护、覆盖待核对或有镜像绕行提示的工具，保留相关配置供对照。未列出不代表已生效。":
    "Shows protected settings, possible overrides and mirror detours alongside related configuration. Omission does not confirm a setting took effect.",
  没有匹配的工具: "No matching tools",
  清除筛选: "Clear filters",
  未扫描项目仓库: "Project repositories not scanned",
  未确认单一公共地址: "No single public URL confirmed",
  "与 npm 默认源不同。": "Differs from the npm default registry. ",
  "只读 ·": "Read-only ·",
  "PATH 中已发现": "Found in PATH",
  "PATH 中未发现": "Not in PATH",
  "· 未核实本机版本和实际路径": "· Local version and actual route unverified",
  "用户代理相关项：": "User proxy settings: ",
  "· 未核实实际路径": "· Actual route unverified",
  保持当前源测速: "Test current registry",
  双源实验: "Compare registries",
  官方基准: "Official baseline",
  追加镜像直连: "Add mirror bypass",
  切换全局索引: "Switch global index",
  "切换 main 渠道": "Switch main channel",
  切换默认源: "Switch default registry",
  "“—”表示无专属测速；仅本次运行可撤销。合成配置仅验证样例文件，PATH 中未发现不代表未安装。":
    "“—” means no dedicated benchmark. Undo is session-only. Synthetic checks cover fixtures only. Absence from PATH does not rule out installation.",
  "源地址不等于全部下载域名。内置实验只使用公开预设，不复现项目访问，也不验证 Clash 最终出站。":
    "Source URLs do not cover all download hosts. Tests use public presets only. They do not reproduce project traffic or verify the final Clash outbound route.",
  编译与依赖: "Build tools",
  "命令行与 AI": "CLI and AI",
  "独立 PowerShell": "Isolated PowerShell",
  "只影响新窗口及其子进程，不写 Windows 环境变量。":
    "Only the new window and its children are affected. Windows environment settings are not changed.",
  临时代理端口: "Temporary proxy port",
  本次会话: "This session",
  "设置 HTTP_PROXY、HTTPS_PROXY、ALL_PROXY。所选例外仅追加到新窗口的 NO_PROXY。":
    "Sets HTTP_PROXY, HTTPS_PROXY and ALL_PROXY. Selected exceptions are appended to NO_PROXY in the new window only.",
  "已请求打开 PowerShell。请在新窗口中运行开发命令。":
    "PowerShell launch requested. Run your commands in the new window.",
  打开代理终端: "Open proxy terminal",
  "例如 uv sync、go mod download。原生配置可能优先；已运行的 IDE、容器、后台服务不受影响。关闭窗口前请结束子进程。":
    "Try uv sync or go mod download. Native settings may take precedence. Running IDEs, containers and services are unaffected. Stop child processes before closing the window.",
  "亮色仅表示找到了命令，不代表工具支持代理变量或已通过测速。其他读取环境变量的命令也可以在新窗口中使用。":
    "Highlighting means the command was found, not that it supports proxy variables or passed a benchmark. Other commands that read environment variables can also run here.",
  "在 PATH 中": "In PATH",
  "未在 PATH 中找到": "Not found in PATH",
  "Git HTTPS 浅克隆 · 深度 1，不检出文件。速率按 pack 大小估算。":
    "Git HTTPS shallow clone · Depth 1, no checkout. Speed is estimated from pack size.",
  "npm 隔离冷安装 · 按 npm 默认策略选择版本，禁用脚本。不更新已安装的 CLI。每轮会下载两份依赖，可能超过数百 MB。":
    "Isolated npm cold install · Default npm version selection, scripts disabled. Installed CLIs are not updated. Each round downloads dependencies twice and may exceed several hundred MB.",
  "python -m pip download · 只下载 NumPy wheel，不装依赖，不影响当前环境。":
    "python -m pip download · Downloads only the NumPy wheel. No dependencies are installed. Your environment is unchanged.",
  "Windows curl 下载 Anaconda 官方压缩索引 · 不含 conda install 的求解和安装。":
    "Windows curl downloads the official compressed Anaconda index. Excludes dependency solving and installation by conda install.",
  已取消: "Canceled",
  测速服务不可用: "Benchmark service unavailable",
  "Git 对照": "Compare Git",
  软件源: "Source",
  当前源对照: "Current registry",
  双源对照: "Both registries",
  实验任务: "Test scenario",
  模拟升级: "Simulate upgrade",
  隔离冷安装: "Isolated cold install",
  轮数: "Rounds",
  "快速 · 1 轮": "Quick · 1 round",
  "中位数 · 3 轮": "Median · 3 rounds",
  测速代理端口: "Benchmark proxy port",
  停止测速: "Stop test",
  开始对照测速: "Start comparison",
  "当前源不可用：需在用户 .npmrc 明确指定受支持的公共源，且无作用域、覆盖或受保护项。":
    "Current registry unavailable. Set a supported public registry explicitly in the user .npmrc with no scopes, overrides or protected entries.",
  " · 限 Node 22.22.3 / npm 10.9.8，跨站下载会被阻止。按参数分组，不复现项目配置，不证明首跳或 Clash 出站。":
    " · Node 22.22.3 / npm 10.9.8 only. Cross-site downloads are blocked. Groups reflect parameters, not project settings or proof of the first hop or Clash outbound route.",
  " 请重新扫描或手动选择基准。": " Rescan or choose a baseline manually.",
  "正在对照…": "Comparing…",
  "单轮仅供参考，3 轮均成功且产物一致才排名。":
    "One round is indicative only. Ranking requires three successful rounds with matching artifacts.",
  "npmmirror 镜像": "npmmirror",
  "npm 官方源": "Official npm registry",
  " · 与用户默认源一致": " · Matches user default",
  测试中: "Testing",
  代理参数: "Proxy settings",
  直连参数: "Direct settings",
  等待测试: "Awaiting test",
  " · 中位数": " · Median",
  升级耗时: "Upgrade time",
  总耗时: "Total time",
  "轮 ·": "round(s) ·",
  "代理组对端与指定端口一致，直连组首跳未知":
    "Proxy peer matches the specified port. Direct first hop unknown",
  "按参数分组，首跳未知": "Grouped by parameters. First hop unknown",
  " · Clash 出站未知": " · Clash outbound route unknown",
  查看代理规则: "View proxy rules",
  每轮详情: "Round details",
  "条形越短越快。每轮交替顺序，每阶段上限 120 秒。仅按参数分组，Clash 出站未知。单轮仅供参考；三轮成功、起点与产物一致才比较。":
    "Shorter bars are faster. Order alternates by round, with a 120-second limit per stage. Groups reflect parameters only. Clash outbound route unknown. One round is indicative only. Comparison requires three successful rounds with matching starting points and artifacts.",
  清空本次记录: "Clear session results",
  "正在读取本地历史…": "Reading local history…",
  "无法安全读写本地历史。请检查存储权限和多窗口锁支持，操作可能未保存。":
    "Cannot safely access local history. Check storage permissions and support for cross-window locks. Changes may not have been saved.",
  "历史格式异常，已暂停读写。清空后将恢复为关闭状态。":
    "Invalid history format. Reads and writes paused. Clearing resets history to off.",
  "关闭未保存，本窗口已暂停新增。请重试关闭。":
    "Could not save the off setting. New entries paused in this window. Try disabling again.",
  "系统时间早于上次记录，已暂停新增。请校准时间。":
    "System clock predates the last record. New entries paused. Check your clock.",
  "历史状态已变化，请核对后重试。": "History changed. Review and retry.",
  已开启: "On",
  已关闭: "Off",
  本地测速历史: "Local benchmark history",
  "默认关闭。开启后在本机保存环境标签、任务与源、参数组和三轮汇总，最多 100 条，按小时保留 7 天。 不保存地址、端口、配置或错误。关闭停止新增，清空删除所有环境的历史并重置标签。":
    "Off by default. Stores environment labels, tasks, sources, parameter groups and three-round summaries locally. Up to 100 entries for 7 days at hourly precision. No addresses, ports, configurations or errors are saved. Turning it off stops new entries. Clearing removes all environments’ history and resets the label.",
  保存本地历史: "Save local history",
  新记录环境: "Environment for new entries",
  重新读取: "Reload",
  清空全部历史: "Clear all history",
  "暂无记录。请完成三轮测速；单轮、取消或产物证据不一致的批次不保存。":
    "No entries. Run three rounds. Single rounds, cancellations and inconsistent artifact evidence are not saved.",
  "最新在前，时间按 UTC 小时显示。三轮全成功才显示中位耗时，向上取整到秒。条形仅在组内按比例绘制，不跨组排名。同组不同批次的产物、版本或大小也可能不同，耗时差异不代表网络变化。路径仅指测速参数，不证明实际首跳或 Clash 出站。":
    "Newest first, by UTC hour. Median times appear only for three successes and are rounded up to seconds. Bars compare within groups only. Artifacts, versions or sizes may differ even in one group. Time differences do not establish network changes. Parameters do not prove the actual first hop or Clash outbound route.",
  条: "entries",
  未复核: "Not checked",
  "复核中…": "Checking…",
  读回一致: "Readback matches",
  读回不一致: "Readback mismatch",
  结果未知: "Unknown result",
  已阻止: "Blocked",
  "实际请求首跳：未知": "Actual first hop: unknown",
  "Clash 出站：未知": "Clash outbound route: unknown",
  工具复核: "Check with tools",
  "手动复核时使用 Git 2.55.0.windows.3 / Node 22.22.3 / npm 10.9.8 在离线隔离环境中重建白名单子集。":
    "A manual check rebuilds an allowlisted subset offline in isolation with Git 2.55.0.windows.3 / Node 22.22.3 / npm 10.9.8.",
  "精确读回固定配置不代表完整真实配置已生效。复核会在 EXE 同目录创建临时文件，仅限可信安装和 C 盘可写目录。":
    "Matching readback of fixed settings does not prove that the full configuration took effect. Verification creates temporary files beside the EXE. Use only a trusted installation in a writable directory on C:.",
  文件声明: "File declaration",
  工具子集回放: "Tool subset replay",
  冲突提示: "Conflicts",
  下一步: "Next step",
  "来源已变化，请重新扫描": "Source changed. Rescan.",
  "配置已在外部变更，已阻止覆盖。请重新扫描。":
    "External changes detected. Overwrite blocked. Rescan.",
  "规则已一致，无需写入": "The rule already matches. No write needed.",
  目标须为小写精确域名或有效配置项:
    "Enter an exact lowercase domain or a valid setting.",
  域名格式无效: "Invalid domain format.",
  请先选择有效的策略组: "Choose a valid policy group first.",
  原配置受保护或规则重叠:
    "The existing configuration is protected or rules overlap.",
  "Git 含条件引用，无法排除其他仓库的冲突。请在 Git 中核对。":
    "Git has conditional includes. Conflicts in other repositories cannot be ruled out. Check in Git.",
  "引用文件或 XDG 已有该域名的代理，已阻止覆盖":
    "An included file or XDG already sets a proxy for this domain. Overwrite blocked.",
  "快照或预览已过期，请重新预览。":
    "Snapshot or preview expired. Preview again.",
  样本与预设或参数组不一致: "Sample does not match the preset or parameters.",
  语言: "Language",
  "配置 {tool}": "Configure {tool}",
  "用户级 .npmrc · 项目可覆盖。上次扫描：{hint}":
    "User .npmrc · Project settings can override it. Last scan: {hint}",
  "仅修改 {key} 的 HTTPS 代理项，其他域名、通用代理和 SSH 配置不变。":
    "Only the HTTPS proxy for {key} changes. Other domains, general proxy settings and SSH are unchanged.",
  "仅修改用户 .npmrc 的 {key}，不改变 registry 或其他代理项。共用该文件的工具也可能受影响。":
    "Only {key} in your .npmrc changes. Registry and other proxy settings are unchanged. Tools sharing this file may also be affected.",
  "运行文件 {count} 条规则 · {mode} 模式 · 仅展示可识别的前置域名规则":
    "{count} runtime rules · Mode: {mode} · Only recognized prepended domain rules are shown",
  "检测到 {keys}，当前环境的设置可能覆盖文件。":
    "Detected {keys}. Environment settings may override this file.",
  "{count} 条已识别 · {scope}": "Recognized: {count} · {scope}",
  "。": ". ",
  "、": ", ",
  "配置已变化，复核结果失效，请重新扫描。":
    "Configuration changed. Verification is no longer valid. Rescan.",
  "复核失败，请重新扫描。": "Verification failed. Rescan.",
  "撤销失败，请核对文件并重新扫描。": "Undo failed. Check the file and rescan.",
  "无法预览，请核对输入和配置后重新扫描。":
    "Preview unavailable. Check your input and configuration, then rescan.",
  "写入未确认，请核对文件并重新扫描。":
    "Write not confirmed. Check the file and rescan.",
  "扫描失败，旧快照已停用。请在 Windows 桌面应用中重新扫描。":
    "Scan failed. The previous snapshot is disabled. Rescan in the Windows desktop app.",
  "无法打开 PowerShell，请检查端口与绕过地址。":
    "Cannot launch PowerShell. Check the port and bypass addresses.",
  "PATH 中发现 {count} 个": "Found in PATH: {count}",
  "{count} 个工具": "Tools: {count}",
  "检查仓库连接": "Check repository access",
  "支持 Node 22.22.3 + npm 10.9.8 或 Node 22.23.5 + npm 10.9.9。隔离安装，阻止跨站下载。": "Node 22.22.3 + npm 10.9.8 or Node 22.23.5 + npm 10.9.9. Isolated install; cross-site downloads blocked.",
  "浅克隆对照": "Shallow clone",
  "Git ls-remote · 只查远端提交，不下载仓库。每次最多 15 秒，不代表克隆速度。": "Git ls-remote · Checks the remote revision without downloading the repository. Up to 15 s per attempt. Not a clone speed test.",
  "远端查询仅在本次窗口展示，不计入克隆历史。": "Remote checks stay in this window and are not saved as clone history.",
  "任务对照": "Task comparison",
  "比较同一任务的两种代理参数，不改变你的配置。": "Compare two proxy settings for the same task without changing your configuration.",
  "{groups} 组 × {rounds} 轮 · 共 {count} 次": "{groups} groups × {rounds} round(s) · {count} attempts",
  "本次实验": "This run",
  "正在停止…": "Stopping…",
  "实验完成": "Run finished",
  "成功 {success} · 失败 {failed} · 未完成 {left}": "Passed {success} · Failed {failed} · Outstanding {left}",
  "先看成功次数，再看耗时。条形越短，成功样本耗时越少。": "Check success counts first. Shorter bars mean less time for successful attempts.",
  "每阶段最多 120 秒。": "Up to 120 s per stage.",
  "三轮交替顺序，全部成功且起点和产物一致才比较。": "Order alternates over three rounds. Comparisons require all attempts to succeed with matching starts and outputs.",
  "只比较同一仓库内的两组结果。": "Each repository is compared separately.",
  "请输入 1–65535 之间的端口。": "Enter a port between 1 and 65535.",
  "成功样本中位数": "Median of successes",
  "未完成": "Not completed",
  "准备实验…": "Preparing…",
  "样本不完整": "Incomplete samples",
  "样本不完整，不排名": "Incomplete samples. No ranking.",
  "升级起点不同或证据不足，暂不比较": "Starting versions differ or lack evidence. No comparison.",
  "产物不同，暂不比较": "Outputs differ or are unconfirmed. No comparison.",
  "单轮耗时仅供参考，不排名": "One round only. No ranking.",
  "耗时接近": "Similar times",
  "代理参数组耗时少 {delta}%": "Proxy settings took {delta}% less time",
  "直连参数组耗时少 {delta}%": "Direct settings took {delta}% less time",
  "最低中位数并列": "Tie for lowest median",
  "官方源 · 直连参数组": "Official · Direct settings",
  "官方源 · 本地代理参数组": "Official · Local proxy settings",
  "镜像 · 直连参数组": "Mirror · Direct settings",
  "镜像 · 本地代理参数组": "Mirror · Local proxy settings",
  "本次中位数最低：{label} · {time} s": "Lowest median this run: {label} · {time} s",
  "测速超时": "Test timed out",
  "域名解析失败": "DNS resolution failed",
  "TLS 连接失败": "TLS connection failed",
  "连接失败，请检查网络或端口": "Connection failed. Check network and port.",
  "服务器拒绝访问": "Access denied by server",
  "请求失败，请检查工具版本和网络": "Request failed. Check tool version and network.",
  "工具版本不同，暂不比较": "Tool versions differ. No comparison.",
  "Node 与随附 npm 版本组合未经验证，暂不运行": "This Node and bundled npm pair has not been validated. Experiment blocked.",
  "已阻止非预设请求或子进程": "Blocked a non-preset request or child process",
  "未在 PATH 找到 Node.js / npm": "Node.js / npm not found on PATH",
  "无法启动 Git，请检查 PATH": "Cannot launch Git. Check PATH.",
  "未在 PATH 找到 Python / pip": "Python / pip not found on PATH",
  "未在 PATH 找到 Windows curl": "Windows curl not found on PATH",
  "无法确认远端 HEAD": "Could not verify remote HEAD",
  "未生成可测量的 pack": "No measurable pack was generated",
  "准备 {time} · {start} → 升级 ": "Setup {time} · {start} → Upgrade ",
  "对比同一任务的耗时与成功次数": "Compare elapsed time and success counts for the same task",
  "GitHub / GitLab 远端查询或浅克隆": "GitHub / GitLab remote HEAD or shallow clone",
  测速失败: "Test failed",
  "上次扫描 · 用户默认源：{host}": "Last scan · User default: {host}",
  "第 {round} 轮 · 正在请求…": "Round {round} · Requesting…",
  成功: "successful",
  "查看环境趋势": "Filter trends",
  "所有环境": "All environments",
  "这个环境暂无记录。": "No records for this environment.",
  "趋势从左到右按记录顺序排列，越高越慢，短横线表示未计时。筛选不改变新记录的环境。": "Trends run oldest to newest. Taller bars are slower; dashes are untimed. Filtering does not change the label for new records.",
  未标记: "Unlabeled",
  家庭: "Home",
  办公: "Work",
  移动: "Mobile",
  "Claude Code 2.1.357 → 2.1.358 · 独立准备旧版，换空缓存后只计升级耗时。{rounds} 轮共 {count} 次准备和同样次数的升级，可能超过 1 GB。禁用脚本，不改本机 CLI。":
    "Claude Code 2.1.357 → 2.1.358 · Prepare the old version separately, then time only the upgrade with an empty cache. Rounds: {rounds}. Setups and upgrades: {count} each. May exceed 1 GB. Scripts disabled. Local CLI unchanged.",
  "npm 隔离冷安装 · 每轮下载四份依赖，{rounds} 轮共 {count} 次，可能超过 1 GB。禁用脚本，不更新本机 CLI。":
    "Isolated npm cold install · Four dependency downloads per round. Rounds: {rounds}. Total downloads: {count}. May exceed 1 GB. Scripts disabled. Local CLI unchanged.",
} as const;

export type Language = "zh-CN" | "en";
export type Message = keyof typeof english;
const preference = "fucktun.ui.language";

export function readLanguage(storage?: Pick<Storage, "getItem">): Language {
  try {
    return (storage ?? window.localStorage).getItem(preference) === "en"
      ? "en"
      : "zh-CN";
  } catch {
    return "zh-CN";
  }
}

export function saveLanguage(
  language: Language,
  storage?: Pick<Storage, "setItem">,
) {
  try {
    (storage ?? window.localStorage).setItem(preference, language);
  } catch {
    // Storage is optional. The current window keeps its selection in React.
  }
}

// Only application-owned messages are keys. Values are inserted once, never looked up.
export function textFor(language: Language) {
  return (key: Message, values?: Record<string, string | number>) => {
    const template = language === "en" ? english[key] : key;
    return values
      ? template.replace(/\{(\w+)\}/g, (_, name) => String(values[name]))
      : template;
  };
}
export type Translate = ReturnType<typeof textFor>;

// Only exact, fixed native errors may be shown. Never stringify exceptions.
export function editorFailure(error: unknown, writing: boolean): Message {
  switch (error) {
    case "影响范围已变化或未授权，请重新预览。":
    case "来源已变化，请重新扫描":
    case "配置已在外部变更，已阻止覆盖。请重新扫描。":
    case "规则已一致，无需写入":
    case "目标须为小写精确域名或有效配置项":
    case "域名格式无效":
    case "请先选择有效的策略组":
    case "原配置受保护或规则重叠":
    case "Git 含条件引用，无法排除其他仓库的冲突。请在 Git 中核对。":
    case "引用文件或 XDG 已有该域名的代理，已阻止覆盖":
    case "快照或预览已过期，请重新预览。":
      return error;
    default:
      return writing
        ? "写入未确认，请核对文件并重新扫描。"
        : "无法预览，请核对输入和配置后重新扫描。";
  }
}
