# 验证记录

基线见 [验证页](../../VERIFICATION.md)。此前结果不能替代本轮测试。初始额度 5,000,000,000 字节；按阶段记录预留。下文有一次 npm 公开升级对照，余额为估算，不是流量计读数。

### E4 / E5 集成前后

- .NET 严格 XML 与路径/环境隔离，Mamba 共享和独立声明：先见空桩失败，再做定向及集成测试。SDK 10.0.405 显式配置探针 9 项，独立 NuGet 和 Mamba 家族无 CLI 实测。Python 3 项、Go 6 项、JS 版本探针 4 项均通过，均未接触真实项目。升级研究为回环合成场景，15 项通过，尚未接入。
- 软件源筛选从不存在的能力表、缺少 review 字段开始补测。首次桌面检测发现 WebView2 拆分计数文本，统一为一个可访问字符串；旧版号检查失败后改用 package.json。两次隔离 Windows 桌面回归已到取消步骤并通过，包含六工具撤销及模拟订阅字节核对。独立评审又发现保护行漏筛、单独环境覆盖、混合代理线索和旧共享入口保护不足，追加失败用例后再验收。
- 预算：桌面取消前可能启动 GitHub 公开浅克隆，未量出精确流量；按每次预留 50 MB，E5 含已跑和重跑共预留 6 次 300 MB，不足再补计。剩余可安排 4,700 MB。无公开 npm 实验。仅计算本轮，1 GB = 1000 MB。

最终本机 E5：Rust 69 通过、4 忽略，Node 13 通过，探针见[完整验证](../../VERIFICATION.md)。ZIP 四文件核对和解压冒烟通过。之前的注入变量误判来自测试脚本将键置空而非删除，已修正并复跑同一 ZIP。版本与校验见[预览说明](../../releases/v0.4.0.md)。

[主线 Windows CI](https://github.com/moye12325/FuckTUN/actions/runs/52202375518) 通过；[v0.4.0 Windows 预览版](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.0) 已发布。标签指向 `c08c0de`，ZIP 和校验文件的 GitHub SHA-256 均与本地一致。 当前公开实验另计 npm 4 次元数据请求上限共 1.2 MB，含既有预留后余 4698.8 MB。

### 实验室 v0.4.1

- 本地首次集成：Rust 77 通过、4 忽略；Node 17 通过。隔离回环升级 15 组通过，见 [复跑](../../../scripts/upgrade-research/DESIGN.md)。Release 构建、桌面回归通过（取消占用前次预留的一次）。默认推测无快捷入口；切至镜像进入同源模拟，撤销后不可静默换源。入口预检通过。
- 附加预检 5 次元数据（第一次空对象判断错误）及 4 次 HEAD 保守计 2 MB，官方固定版本和平台包均无普通依赖，4 个包体 HEAD 均 200，不带重定向。总预留 300 + 1.2 + 2 + 1500 MB，余 3196.8 MB。最后一项为本次唯一授权执行的官方单轮对照预留（两次准备、两次升级，未按精确流量计费）。不做自动重跑。

09:58:45（北京）从 Windows 开发版真实窗口启动官方单轮对照。测试环境用合成 `.npmrc` 明确指定 npm 官方源，端口 7897，不复制真实配置。直连参数组准备 30.47 s、升级 29.24 s；本地代理参数组在升级阶段碰到 120 秒时限。无完整可比组，不排名；未核实首跳与出站，亦非开关软件的比较。临时 `.npmrc` 前后 SHA-256 相同。[实拍](../../images/upgrade.png)。独立评审发现动态包体与跳转的目标约束不足，本轮已做官方元数据/HEAD 预检但没有全程请求证据，不再追加公开下载。当前预留余量仍为 3196.8 MB。

独立评审之后：先复现裸 CR、冷安装参数不全、排队取消失效、额外失败仍有排名，以及父 workspace 依赖被请求。修正后 Windows Rust 80 通过 / 4 忽略；Node 39 通过（含 JS 兼容 4 组、请求限制 21 组），构建与 `scripts/smoke.ps1 -SkipPublic` 通过。后者不含真实 Git 取消，且最后一版预载模块在其后更新，打包需重建。详情见[实验室](../../LAB-V041.md)。

另预扣 pnpm 兼容研究 40 MB（优先复用本地）、Node 版本索引查询上限 1 MB、解压包取消复测另 50 MB（不与早先余次重复使用），余 3105.8 MB。不是实测流量。

最终开发树：先复现扫描互斥缺失、冷安装接受残缺平台和能力描述不全；修复后 Rust 81 通过、4 忽略；Node 41 通过，独立审查复测纯函数 15 通过。格式、前端、离线 release 和不启动下载的升级入口预检通过。`FuckTUN-v0.4.1-windows-x64.zip` SHA-256 `e566a852a10e51d32e631bc0e504948303766000aea3422c57c76278a68970e5`。四文件解压逐项核对，EXE 与 release 相同。初次桌面验收先后发现 3 秒固定等待不足、旧能力文案断言；改为有界等待和新断言。随后一次服务中断导致进程结果丢失，未记为成功。使用同一解压包重新运行注入环境的 `scripts/smoke.ps1 -Executable <解压 EXE>`，含 Git 取消通过，保守再预扣 50 MB，余 3055.8 MB。未重跑 npm 公网实验。

## v0.4.1 发布后核对

PR CI `52233446434` 和合并后 Windows CI `52234434106` 成功，合并提交 `d8947e4` 与已验收候选的树一致。远端读回标签 `v0.4.1` 指向合并提交；ZIP SHA-256 `e566a852a10e51d32e631bc0e504948303766000aea3422c57c76278a68970e5`，`.sha256` 文件自身摘要 `5907aacf05a216448cd85747d551686382548dd8f47e566132c222612f3396a4`，均匹配本地。未重复下载公开样本。

## Git/npm 证据层 · #14 开发工作树

- 固定 Git 2.55.0.windows.3 / Node 22.22.3 / npm 10.9.8 的合成配置实验共 98 次查询，见 [研究记录](../../../scripts/evidence-research/RESULTS.txt)。TDD 先暴露管理器接口缺失、并发状态、异常回放及非白名单排除项获准等失败；独立 CLI 夹具最初因缺运行库失败，已仅在测试进程为夹具补加载目录。回放层与前置判定现共用排除域白名单。
- `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml` 94 过，9 忽略；仅追加 `config::evidence::replay -- --ignored` 5 过（本机固定版本，合成输入）。CI 同组 Node 离线 45 过。`npm.cmd run build`、Rust 锁定离线 release 构建通过。仓库无 `npm test` 脚本，按 CI 明列六个文件运行。
- Windows UIA：`pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic` 常规回归通过；分别加 `-VerifyGit`、`-VerifyTools` 验收两类用户目录，检查手动复核、写入和撤销后清空旧结果及再次复核。附[实拍与边界](../../EVIDENCE.md)。外部改动用 Rust 临时文件覆盖；没有实测异进程竞争窗口、条件包含、用户项目、SSH、真实请求首跳或 Clash 出站。本批公开实验流量为零。

### #15 首轮独立复核后

- 先复现 `includeIf` 未命中的子配置、写出超过回读上限、重复确认/撤销、全量快照携带私有标识、部分失败抹除另一站点结果、旧 UI 保留失效结果（`-VerifyTools` 外部插入注释后仍有一个未复核）等问题。改后普通 Rust 99 过 / 9 忽略；另运行本地固定 CLI 子集 5 过。六组 Node 46 过。前端与离线锁定 release 构建通过。
- 隔离用户目录的 Git、npm 专项 UIA 分别通过，新增外改后手动复核失效、重新扫描恢复用例。完整 `Scan` + 两种预览 + 撤销标签做合成私域断言。未测试外部进程精确卡在检查与替换之间；不声称消除了该竞态。没有增加公开流量。
- 复审覆盖原 8 项问题，无新增阻断；完整 `-SkipPublic` 桌面回归再次通过。撤销只核对目标文件，不保证还原其他文件或实际生效语义。

## 实验室路径证据 · #7 开发分支

- [协议差异](../../LAB-PATHS.md)：删除 Git trace 尝试的首跳判断。先复现空集合/失败样本仍为已核对、异常产物标识仍能得到“耗时接近”；补充错误端口、错误任务、升级固定版本、缺失身份和无效首跳标志的回归。静态独立复核通过首跳与出站边界，按两条比较建议增加返回值校验。
- 合成模型 `rustc --edition=2021 -D warnings --test scripts/clash-research/tests.rs -o src-tauri/target/e4/clash-test.exe` 后 `--test-threads=1` 20 过，含不可唯一归因的反例。无真实控制器、无全局流量、无公网。Rust 锁定离线 101 过 / 9 忽略；前端构建、统计专项 11 过。真实 Git 浅克隆、网络重定向、curl 对端均未重跑，不能把合成模拟当真实链路。
- 收紧后六组 Node 共 51 过、`npm.cmd run build`、`cargo build --release --locked --offline --manifest-path src-tauri/Cargo.toml` 与 `pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic` 均通过。离线流程不含真实取消、下载与控制器归因。

### 共享源提示（#8 的一部分）

- pnpm：新增提示测试先缺模块失败，接入后 9/9。独立 `scripts/pnpm-research/run.ps1` 回放 8 项、12 场景、2 组合成往返；此次回放不运行 CLI。历史实测版本和条件见该目录说明。
- uv：单一声明提示先失败后通过，隔离版本实测和负控见 `scripts/uv-research/RESULTS.txt`，迁入仓库后再次以受信任工具链执行 14 项通过。未开放生产写入。
- `node --experimental-strip-types --test scripts/*.test.mjs` 60 通过；`npm.cmd run build`、Rust `cargo test --offline --locked` 104 通过 / 9 忽略、release 构建、隔离 UIA `-SkipPublic` 均通过。桌面包含默认推断、混合共享预览、单一 uv 候选及已有写入撤销。未跑新公网下载。
- 交叉复核后补回归：2 个 junction、2 个提示反例先红；共用 Mamba 的固定盘与父目录句柄检查后，新 JS/Python 独立文件遇重解析点退回待核对（不是所有主配置均已接入）。补 XDG 别名、上次扫描、项目覆盖、绕行前后提示一致、撤销提醒与 uv 语义/严格字节区分。独立复审通过；Rust 107 通过 / 9 忽略，Node 61 通过，前端构建、release、隔离 UIA 和[实拍](../../images/impact.png)复验通过。研究新增临时 APPDATA/pip/pip.ini 哨兵，每步验证通过，未运行下载。

## 0.4.2 候选 · 本地测速历史

- [约束和数据结构](../../LAB-HISTORY.md)。先用缺失或不一致的产物、未知工具版本及陈旧授权做失败用例，再接入收集器和存储。独立评审指出关闭写入失败后旧票仍能提交、旧窗口可关闭新授权、跨批图表易误读、清空残留标签。三组新增用例先红，修复后复审通过，历史与采集专项 35/35。
- `node --experimental-strip-types --test scripts/*.test.mjs` 96 通过；`npm.cmd run build`、`cargo fmt --manifest-path src-tauri/Cargo.toml -- --check`、`cargo test --offline --locked --manifest-path src-tauri/Cargo.toml` 107 过 / 9 忽略。单独筛选 `config::evidence::replay -- --ignored` 5 过。`cargo build --release --offline --locked --manifest-path src-tauri/Cargo.toml` 通过。
- UIA 首次出现 Git 专项首个配置检查导航未切页，跟踪确认按钮已可见且可用，仍停在初始页。隔离对照把历史场景已有的 800 ms 启动等待移至共用入口，未重放写入。`pwsh -NoProfile -File scripts/smoke.ps1 -SkipPublic` 和分别追加 `-VerifyGit` / `-VerifyTools` / `-VerifyHistory` 全部通过。后者限制子进程 PATH 不带 Node，完整六次失败尝试、区分当前与历史、关闭及清空验证通过。[实拍](../../images/history.png)只用于界面验收，非下载成绩。
- 未跑公网、控制器、多进程桌面、实时时钟七天或满三轮公网成功。跨窗口、过期、并发、配额、成功中位数与条形比例由合成用例覆盖。未增加公开实验下载预留。
- 本地 ZIP `FuckTUN-v0.4.2-windows-x64.zip` SHA-256 `4f9bcebb02b1f9d2f5c24863208df29d76142522e99f973a0617cdccd4672df1`。独立解压比对 EXE / WebView2Loader.dll / 使用说明 / MIT LICENSE 后，以 `-Executable` 指向解压副本再次运行上列四项离线桌面脚本，均通过。未重新运行公网取消。
