# 开发工具边界 · 架构复核（2026-12-31）

适用 `feat/terminal-hub`，实现快照 `188eb99`，审查标准 [产品边界](TERMINAL-HUB.md)（`30775ce`）。这是代码和隔离测试结论，不是已完成整改或公网实测。下列行号指该快照，可在本地用 `git show 188eb99:文件` 对照。

**结论：保留工具适配和安全写入，收窄授权。** 程序不是系统流量转发器。未发现运行时代码设置 Windows 全局代理、WinHTTP、TUN、路由、DNS、服务、商店、浏览器或游戏的路径。但当前可选操作能写共享 Clash 规则、修改未来 Shell 的环境、给 Agent 本身及后代传递代理。没有触碰系统代理，不等于单工具隔离，也没有证据表明某台电脑的游戏或商店流量已经改变。

## 1. 从入口到副作用

代码范围：`src/`、`src-tauri/src/`、`src-tauri/tauri.conf.json`。以 [Tauri 命令注册](../src-tauri/src/main.rs) 为入口，分别追踪前端调用、Rust 分派、文件、启动进程与请求；不是对第三方二进制、所有依赖或真实系统流量的全面证明。

| 触发方式 | 当前实现与证据 | 实际边界 / 决策 |
| --- | --- | --- |
| 启动或重新扫描 | `src/main.tsx:693` → `main.rs:39` → `config.rs:914`；`clash.rs:258` 读取运行配置和规则，向回环 mixed-port 做 300 ms TCP 检查；Git 版本及配置查询包含 `--includes` | 没有从启动追到公共 HEAD/实验任务。不是零 I/O：会启动本地 Git，引用文件位置由 Git 解析，不能承诺不涉及重定向目录或网络共享。保留只读端口发现，复核多余的规则/组读取和外部引用 |
| 项目检查、诊断、配置复核 | `project.rs:151,189` 用户选目录后读取；`doctor.rs:226,305` 只看调用环境；`main.rs:176` → `config/evidence/replay.rs:165,214,265` 隔离重放 Git/npm 配置 | 保留。项目报告、继承变量、隔离 CLI 读数分别描述，不算公网出站；不是监控其他进程 |
| 预览、应用、撤销 | `main.rs:63–85,119–173` → `config.rs:1000` 的 `Scan::preview` → `Change::write`（678） | 保留版本号、单次确认、重算目标与内容、外改检查、回读及 20 次会话撤销。当前 `Request` 只有工具、键、值与版本，不包含用途或批准的共享范围；`needs_guard`（635）并未对所有文件使用同一目录保护，不能宣称所有写入保护等价 |
| Git 与自定义直连 | `config.rs:404,1032–1054,1148`、`routes.rs:170,222`；`DirectRoutes.tsx:155–167` | Git 只改用户级按主机的 HTTPS 代理，其他项目、IDE、Agent 调用同一 Git 配置也可能使用；不包含 SSH 或 gh API。保留并展示共享范围。私域清单按行号引用、显式明文保存与应用分开；`routes` 还可走 Profile，不能只拦 `shell` |
| npm 与其他包管理器 | `config.rs:1004–1031,1062–1154`、`tools.rs`、`sources.rs`、`sources/uv_edit.rs` | `.npmrc`、pip、Conda、Cargo、Yarn 等配置项作用域不同，未必能按域名或命令拆分。uv 是受限用户源切换，pnpm 无独立写入口。已有[离线证据](PNPM-EVIDENCE.md)表明 npm 与特定 pnpm 版本共享源；不能把 pnpm 只读解释成它不受 npm 写入影响 |
| 临时终端、Agent | `SessionLauncher.tsx:40` → `session.rs:72–113,158–235`，固定目标解析，Shell 和 Agent 共用 `configure`，先设变量再启动 | 对子进程设置 HTTP / HTTPS / ALL 代理和 NO_PROXY，不修改父环境。项目选择器只限定工作目录，不能限定网络用途。冲突确认不是授权 Agent 的模型、登录或项目运行时 |
| 快速检查、网络实验室 | `main.tsx:577,850`、`Bench.tsx:102,134,252` → `main.rs:189–205` → `probe.rs`、`bench.rs` | 分别由点击发起，后者可能下载真实软件包。只保留主动、独立的排障流程；禁止自动测速、根据结果改规则或声称复现项目。`tauri.conf.json` 限制 WebView 连接，不能约束 Rust 启动的子进程 |
| Windows 用户环境 | `session.rs:68–69` 的 `#[cfg(test)] mod user_env_model`，`session/user_env_model.rs` 仅内存模拟 | 不是生产注册表开关，不要把测试模型转为功能。无需管理 `svchost.exe`、维护进程黑名单或为商店强制直连 |

## 2. 优先解决的边界冲突

### P0-A · 公共规则仍可被写入

- **证据**：`main.tsx:957,1092,1141,1210` 与 `SourceHub.tsx:315` 提供不止一个入口。`config.rs:425,1077,1119,1154,1197` 允许有效的 `clash` 请求，`clash.rs:196` 在活动订阅规则扩展的 `prepend` 中生成 `DOMAIN`。不是启动自动写入，须经预览确认；重载生效后可能改变使用同一 Clash 规则的其他应用访问同域名时的出口。
- **建议**：先用失败测试覆盖公开域名和有效策略组的直接 IPC，再从原生预览与应用重校验拒绝此类新变更，最后移除所有联动入口及误导性承诺。读端口不需要写规则。不要擅自删掉用户已有规则或把当前文件当作旧版本备份。

### P0-B · Profile 与启动进程的授权太宽

- **持久路径**：`Overview.tsx:180–239` → `main.tsx:851` → `config.rs:1055`；`shell.rs:378` 的受控区块为读取该 Profile 的整个 Shell 设置四个变量。另有自定义清单通过 `routes → append_direct` 改同一作用域。受控区块解决的是文件保真，不是进程隔离。
- **临时路径**：当前直接启动 Agent 也收到这四个变量。复跑 `session::tests::hidden_shell_to_fake_agent_to_doctor`：四种隐藏 Shell 无缺席报告，模拟 Agent 的诊断子进程读到代理及例外，调用者环境未变。证明**可继承**，不证明真实 Agent 如何处理登录或 API。
- **建议**：禁止新增或更新整 Shell 托管及通过清单追加 Profile；保留查看和明确确认后的安全移除，损坏或外改则停。禁止以“只管工具”名义给整个 Agent 注入。临时 Shell 如保留，仅高级显式选择，清楚标明后代范围；不能用改名或隐藏按钮替代原生检查。

### P0-C · 共享读者和用途没有进入确认对象

- **证据**：`config.rs:1190` 的请求与返回预览描述键值和文件，不表达单项目、跨项目、共享客户端或子进程边界。`main.tsx:76,1340` 有部分 `.npmrc` 提示，但提示不能阻止单应用授权被实际扩大。文档与界面都不能声称 `npm install` 的网络已经与其脚本、`npm run dev` 或运行时隔离。
- **建议**：按实际可表达范围授权。用户只同意当前项目时，不写用户级文件；只同意 npm 且可能影响 pnpm 时，拒写或重新展示真实范围并要求另行授权。不能把非开发应用纳入共享授权。先覆盖 Git HTTPS 和 npm 两条现有路径，不扩工具数量。

### P1 · 把连通性、配置推断与真实出站分开

- `probe.rs:55,99,155` 的 curl 子进程清理环境，直连指定 `--noproxy *`，另一侧指定回环代理并清空排除。各站点并发，同站先直连再代理，每侧一次 HEAD、单次最长 6 秒。未见显式禁用 curl 默认配置的首参数；没有测得最终出口。`100..500` 且退出码 0 被判成功，测试甚至明确接受 405。
- `terminalHub.ts:75` 用 0.8 阈值生成“更快”；`QuickProbe.tsx` 显示“3 秒测通断”。`main.tsx:574–585` 结果未绑定端口快照。`terminalHub.ts:109` 和 `Overview.tsx:92` 又把未见 npm 用户代理项表述成“官方源未走代理”。这些都不足以判断 Git 克隆或包下载路径。截图中的 351 ms 不能证明直连优于代理，也无法据此还原当时的网络。
- 改为显示单次响应、状态码、超时和未测，核对默认 curl 配置隔离，端口改变后丢弃旧结果。没有代理声明只描述观察范围；不做快慢建议。用本地回环和合成指标验证，不对公网复测。

## 3. 后续实现顺序与验收

复用 `Scan → preview → apply → undo`，在原生端做授权判断，不新建全局代理服务。原生适配器先从受信任的操作及当前快照推导**作用域、目标、共享读者、继承边界、可逆性**，对照用户意图给出“可预览 / 仅可读 / 不支持”。范围摘要使用枚举与数量，私有值留在原生端。确认绑定这份摘要和具体变更；应用前重算，即便文件字节相同，受影响对象发生变化也要重新确认。现有持久设置与未写入意图分开处理。

| 顺序 | 先补的失败用例 | 通过条件 |
| --- | --- | --- |
| 1 · 公共规则 | 直接请求有效 Clash 写入、软件源及规则页入口 | 原生拒绝、无待确认变更、合成扩展文件逐字节不变；原有端口读取和 Git 预览可用 |
| 2 · 继承 | `shell` 与 `routes` 两条写路径、直接启动模拟 Agent、无冲突启动 | 不新增托管，不向非目标注入；旧块显式移除、外改保护与撤销单测；高级整窗与工具模式分开 |
| 3 · 工具范围 | Git HTTPS 与 SSH、npm 与 pnpm、同域模拟浏览器、游戏、商店、服务和运行时 | 对照父/兄弟/后代环境、模拟系统调用与配置字节；确认前后读者变化拒写；不拿下载成功代替反例 |
| 4 · 证据与首页 | 405、超时、切端口、过期响应、仅环境代理 | 只显示实际观测，主流程回到工具和规则；无后台公网探测；更新中英文与桌面验收 |

## 4. 本轮实跑与缺口

仅文档变更。在本工作树临时目录运行；进程内前置 GNU 工具链路径，npm 离线，未启动桌面或真实 Agent。PowerShell 通过本地 `portable/m4tmp/validate-50af6c1.ps1` 的 `node`、`rust` 模式调用以下命令（包装器不作为提交依赖）：

```powershell
node --experimental-strip-types --test --test-concurrency=2 scripts/*.test.mjs
npm.cmd run build
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo check --locked --offline --manifest-path src-tauri/Cargo.toml
cargo test --locked --offline --manifest-path src-tauri/Cargo.toml
cargo test --locked --offline --manifest-path src-tauri/Cargo.toml session::tests::hidden_shell_to_fake_agent_to_doctor -- --exact --nocapture
```

Node 141/141，前端构建通过，Rust fmt、check 通过，Rust 150 通过 / 9 忽略，另单独复跑继承测试 1/1（不重复计入总数）。这些结果说明**旧行为**被复现，部分旧断言正是要变更的行为。未实现上表新反例，未测真实流量、商店、游戏、Windows 服务、真实 Agent、桌面或发布包；未写真实用户配置、注册表、系统网络或剪贴板。不能用本次通过结果签署新边界验收。
