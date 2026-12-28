# v0.4.1 · 固定版本 npm 升级验证（回环研究，非 E5 交付）

**建议：每个样本从待测源独立准备相同旧树，换空缓存后原地升级。** 不把 A 的锁复制到 B；不靠删锁、替换 URL 或 npm 退出码保证可比。旧树与新树分别比摘要，下载来源另取证。与现有 `bench.rs::download` 的空项目冷安装分组，不升级用户 CLI。

## 复跑

2026-12-28，Windows x64 / PowerShell 7.6.11 / Node 22.22.3 自带 npm 10.9.8。工作树根目录下执行：

```powershell
Set-Location .\scripts\upgrade-research
$psi = [Diagnostics.ProcessStartInfo]::new('C:\Program Files\nodejs\node.exe','--no-global-search-paths upgrade.cjs')
$psi.WorkingDirectory = $PWD.Path
$psi.UseShellExecute = $false
$psi.Environment.Clear()
$psi.Environment['SystemRoot'] = $env:SystemRoot
$p = [Diagnostics.Process]::Start($psi)
$p.WaitForExit()
if ($p.ExitCode -ne 0) { throw "probe exit $($p.ExitCode)" }
```

无需安装依赖。脚本用内置模块生成只有 `package.json` 和 `marker.txt` 的 tgz；A/B 是不同端口的 `127.0.0.1`，不转发。每次在本目录独占 `run-*`，结束核对路径并清理。每阶段重建白名单环境，隔离 HOME、USERPROFILE、两种 AppData、临时目录、用户/全局 rc、prefix、cache；项目 `.npmrc` 为空。直接调用随附 CLI，预加载保护限制 Node TCP 到两监听端口，拒绝子进程；不是系统级防火墙。实际命令模板（`P` 为临时项目，`R` 为回环源）：

```text
node.exe --no-global-search-paths --require <upgrade.cjs> <node_modules/npm/bin/npm-cli.js> install
  --prefix=<P> --workspaces=false --global=false --registry=<R>/ --save-exact --ignore-scripts
  --include=optional --no-fund --no-audit --fetch-retries=0 --fetch-timeout=5000
  --package-lock=true --bin-links=false --no-update-notifier [--offline] @ft-probe/cli@<版本>
```

## 实测：15/15 断言组通过，不是 15 次有效测速

C 主包、P 可选 `cli-win32-x64`、S 固定 `shared@1.0.0`。日志 `B:P` 表示元数据，`B:P1.1.0` 表示包体；`BBA` 是隐藏锁中 C/P/S 的来源，**不是请求记录**。每例先用 6 个请求装 `1.0.0` 并验证同一旧树 `cb296d5f2212`，再单独记录升级进程从 spawn 到 exit，校验和清理均不计时。正常目标 `1.1.0` 摘要 `12fb526e39a5`（均只列 SHA-256 前缀）。

| 场景 | 计时阶段证据与判定 |
|---|---|
| same-A / same-B | 准备→计时各为 1175→1076、876→1044 ms；各仅取本源 C/P 元数据和新版包体，S 复用。回环耗时不排名。 |
| switch，A→B 旧树完整 | 只向 B 发 4 请求，锁仍为 BBA。留有 A 的引用不代表访问了 A。 |
| gap-both / gap-root | 人为移除 S 目录，留双锁或只留项目锁；都从 **A** 补 S 包体，C/P 来自 B。退出 0 且最终摘要正常。 |
| gap-hidden / gap-none | 同一缺口，仅留隐藏锁或双锁都删；都向 **B** 取 S 元数据及包体。四个缺口仅为归因实验，实际应在计时前拒绝。 |
| foreign-dist | B 准备且旧树完整，B 的 `dist.tarball` 指向 A 的 P；实收 `A:P1.1.0`，摘要仍正常，混源。 |
| cold-offline / warm-offline / warm-default | 空缓存离线退出 1 `ENOTCACHED`；复用 same-B 的计时缓存，离线及默认模式均 **0 请求**、退出 0、正确升级。模拟响应 `max-age=3600`。 |
| moving-tag / unchanged | `latest` 得到 2.0.0；再装旧版只查 C 元数据，仍是 1.0.0。均退出 0，均拒绝。 |
| platform404 / repacked | P 包体 404，主包已升级、项目锁仍列 P，但磁盘和隐藏锁缺 P；同版本换 P 内容及相应 integrity，摘要变 `53b61fdff4c6`。均退出 0，均拒绝。 |

## 后续分支验收顺序

1. **准备**：先限定 Claude Code 白名单任务、审核过的精确旧/新版及对应平台依赖契约，固定 Node/npm、OS/架构。每格每轮新项目、本源本路径准备，核对旧版、实际文件、锁引用范围和整树摘要；不同或残缺即停。准备流量单列，禁止复用上一格升级后的项目或缓存。
2. **计时**：保留本格旧树和锁，空的新缓存，精确安装目标版，不走 `latest`。沿用单任务、取消、120 s 超时（探针每进程 20 s），两阶段都可中止。失败不补样。首跳/出站未知就明示；不能把 `--registry`、`resolved` 或摘要当作流量证明。公开实验前另验包体与重定向边界；无法限制未知目标不发起，来源证据不足不作纯源推荐。
3. **验产物**：退出 0 且实际旧→新精确匹配。复用 `npm_identity` 的隐藏锁排序路径→[版本, integrity]，缺项拒绝，忽略 `resolved` 仅用于比内容。另核对主包声明、平台包实装名称/版本、隐藏锁条目和必要文件；按固定版本识别别名，不能假设平台包必与主包同版。探针另测缺 integrity、残留旧平台 manifest 和缺文件。清单摘要不等于逐文件校验。
4. **分组**：单轮只参考；同源两路径三轮 6/6 或双源四路径三轮 12/12，轮间反转顺序，起点与终点各自全组一致才比较中位数。冷安装、升级、准备时间不混合。保留脱敏摘要与失败原因，不输出原始配置或 URL。

仅验证本机上述 npm 和合成依赖图。未测真实 Claude Code、官方源/镜像、代理/Clash、其他 npm 版本、ARM64、取消链路或 UI；未接入产品或运行 E5 回归。
