# T12/13 · pnpm 与 npm 的离线配置证据（2026-12-31）

**保持只读。** 在本次 Windows x64、Node 22.22.3、pnpm 10.30.3、npm 10.9.8 组合下，只改合成用户 `.npmrc` 的 `registry` 就能同时改变两边读数。项目文件能盖过用户值。不能给 pnpm 增加第二个共享文件写入口，也不能把 npm 的读数当作 pnpm 的实测。

## 本次实跑：12 组、24 次查询

[脚本](../scripts/pnpm-offline.mjs)直接运行两个本地 CLI 的 JS 入口，不是[历史回放](../scripts/pnpm-research/README.md)。A / B 分别代表 npm 官方源 / npmmirror 的完整 HTTPS 目录字符串，仅作配置值对照；每项按 **pnpm、npm** 顺序记录。版本检查不计入查询数。没有执行默认的 pnpm `config get`（旧实验发现可能委派给 npm）。实际参数如下：

- pnpm：`--ignore-workspace --dir <合成项目> config get registry --location=project`
- npm：`--prefix=<合成项目> --workspaces=false config get registry`

| 场景 | 用户 `.npmrc` | 其他输入 | 读数 |
| --- | --- | --- | --- |
| absent | 缺失 | 无 | AA |
| user-A | A | 无 | AA |
| user-B | B | 无 | BB |
| npm-env | B | `NPM_CONFIG_REGISTRY=A` | AA |
| pnpm-env | B | `PNPM_CONFIG_REGISTRY=A` | BB |
| redirect | B | `NPM_CONFIG_USERCONFIG` 指向另一份合成文件 A | AA |
| user-restored | A | 移除覆盖，恢复用户字节 | AA |
| project-A | B | 项目 `.npmrc` 为 A | AA |
| project-match | B | 项目 `.npmrc` 为 B | BB |
| project-cleared | B | 项目文件置空 | BB |
| legacy-conflict | B | 项目文件空，`rc` 为 A | BB |
| legacy-only | 空 | 项目文件空，`rc` 为 B | BA |

这里的 `rc` 是合成 `%LOCALAPPDATA%/pnpm/config/rc`，未设 `XDG_CONFIG_HOME`。`--location=project` 在此并非只读项目文件。缺失与显式 A、多个文件同值与只声明一次，均可能得到相同读数；仅凭值无法确定来源。`rc` 单独影响 pnpm 不代表它有稳定优先级，更不代表安装时一定采用这个值。每组后核对所有已建夹具的字节；恢复是测试脚本重置输入，不是产品撤销测试。

## 隔离与复测

仅在可信的本地 C 盘工作树根目录、已有普通目录 `portable/m4tmp` 的前提下复测。使用无 Profile 的一次性 PowerShell 进程；`$node` 指向已核验的 Node 22.22.3 `node.exe`（旁有随附 npm），`$pkg` 指向已核验的 `node_modules\pnpm` 包目录，均为本地绝对路径。脚本固定 Node、pnpm 入口和主体、npm 入口 SHA-256 并检查版本；指纹不是整个依赖树的签名。前提不符即停止，不安装、不搜索 PATH、不走 shim。

```powershell
$env:NODE_OPTIONS = $env:NODE_PATH = $null
$env:NODE_DISABLE_COMPILE_CACHE = '1'
$hostDir = (New-Item -ItemType Directory -Path ('portable/m4tmp/pnpm-host-' + [guid]::NewGuid())).FullName
$env:TEMP = $env:TMP = $env:HOME = $env:USERPROFILE = $env:APPDATA = $env:LOCALAPPDATA = $hostDir
& $node --check scripts/pnpm-offline.mjs
if ($LASTEXITCODE) { throw 'syntax' }
& $node --no-global-search-paths --no-addons scripts/pnpm-offline.mjs $pkg
if ($LASTEXITCODE) { throw 'probe' }
```

子进程用 `windowsHide: true`、管道、无 shell 和独立白名单环境。每次在 `portable/m4tmp/pnpm-cli-*` 下建合成 HOME、项目、AppData、临时目录、前缀及缓存；结束清理该轮目录。Node 权限只给 CLI 读其包与夹具、写缓存目录（含临时目录），不授予派生进程、worker 或原生扩展。启用离线模式，关闭更新、包管理器版本自动切换、脚本与审计，预加载拦截常见网络与 DNS 入口。异常只报告阶段；本轮未触发拦截。**不是 OS 级断网或抓包证明**。不读取真实用户配置，不执行安装、访问站点或做注册表实验。

## 只读收紧与验收

- `src-tauri/src/sources/js.rs`：pnpm 11/12 候选中，共享 `.npmrc`、`auth.ini`、`config.yaml` 的公共声明互相矛盾时，改为待核对、无端点；后续同值不能消除冲突。明确共享声明提示项目或环境可能覆盖。pnpm 10 遇到旧 `rc` 的源声明仍保守处理。未改变 Bun 的叠加规则，也未新增写入、测速或项目扫描。
- Rust 反例 `pnpm_conflicting_declarations_are_not_independent_proof` 先红（5 过、1 失败），修正后 6/6 通过。仅运行 `cargo test -j1 --locked --offline --manifest-path src-tauri/Cargo.toml sources::js`，进程 PATH 前置 `C:\msys64\mingw64\bin`，TEMP/TMP 使用工作树下独立临时目录。已有未使用代码警告。脚本语法检查通过，实跑末行 `PASS pnpm=10.30.3 npm=10.9.8 queries=24`。
- **未测** pnpm 11/12 CLI（本轮只做静态冲突反例）、其他版本与工作区、安装和流量、代理行为、生产写入/并发/撤销、GUI 及全量回归。建议继续保留原生写入门槛：先在目标版本证明独立文件的作用范围和覆盖条件，再验证冲突拒写、回读与字节撤销。不要将共享 `.npmrc` 或本次 `rc` 读数作为放行依据。
