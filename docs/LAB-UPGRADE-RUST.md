# v0.4.1 · Claude Code 隔离升级（Rust）

## 方案与验收顺序

- [x] `src-tauri/src/bench.rs`：先写白名单反例，确认原实现尚不支持升级。仅开放 `claude-upgrade`（官方）和 `claude-upgrade-mirror`（既有镜像）；沿用单任务、临时目录、路径参数与取消标志。旧任务序列化不新增键。
- [x] `src-tauri/src/bench/upgrade.rs` 及离线测试：先用临时目录、合成清单和替代执行器覆盖成功、缺包、旧版本残留、错误声明、空文件、缓存污染、超时、取消、错误脱敏；不启动真实下载。
- [x] 复用冷安装的 Node/npm 隔离命令。每样本在新私有项目中精确装 `@anthropic-ai/claude-code@2.1.357`，验收后保留项目、双锁和 `node_modules`，换全新空缓存，原地精确装 `2.1.358`。两次使用同一 Node、registry 和直连/本地代理参数；禁止安装脚本、bin 链接和执行 Claude。两个进程各自计时、各限 120 秒，阶段间不重置取消标志。失败按准备/升级返回固定中文原因，不转发路径、URL、清单和日志。
- [x] Windows x64 两个版本均按已确认的同版 `@anthropic-ai/claude-code-win32-x64` 契约验收。核对主包的 `optionalDependencies`、两包磁盘名称/精确版本、平台包根目录非空普通文件 `claude.exe`、项目锁中两包的精确版本、隐藏安装清单的路径/版本和 integrity；不能用项目锁或主包占位文件替代实装。复用按路径排序的安装摘要；不把 `resolved` 算入摘要或用于推断首跳。
- [x] 只给升级样本增加 `start`（旧版本 · 摘要）和 `setup_ms`；`commit` 为目标版本 · 摘要，`ms` 仅为升级进程耗时，`bytes=0`，`verified=false`。前端另行比较起点和终点，不将准备、冷安装与升级时间混排。
- [x] 定向运行 `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml bench::`、`rustfmt --edition 2021 --check src-tauri/src/bench.rs` 和差异检查。不运行 `--ignored`、公开网络或真实 CLI 实验。

## 离线记录 · 2026-12-28

Windows x64，PowerShell 进程 PATH 前置 `C:\msys64\mingw64\bin`。首次定向白名单测试在 `claude-upgrade` 失败；补测发现旧项目锁丢失仍会进入升级、最后一次进程轮询超时后成功退出可能被接收，现均拒绝。上述 `bench::` 定向测试 **12 通过、0 失败、3 忽略**（原有 `network`、`lab_network`、`timeout`）。格式和差异检查通过。

`src-tauri/src/bench/upgrade/tests.rs` 用临时项目与替代执行器检查实际构造的命令、缓存与阶段顺序，以合成文件验收两包和双锁。模拟耗时 500 / 23 ms 只用于断言字段没有混算。冷安装仍传无版本包名，不要求升级专用的项目锁；复核后 Claude 冷安装也必须满足同版本平台包、非空可执行文件与实际安装锁的要求，序列化保持原五个键。

## 证据边界

摘要比较的是安装清单，不是逐文件哈希、发布者认证或流量证据。不同 registry 的包体 URL、重定向及真实出站不能靠命令参数或锁文件证明。仅验证固定版本契约，不外推至 ARM64、未来版本或本机全局安装。

未运行 Node/npm、Claude、安装脚本或公开下载；取消、超时用模拟返回值验证，未实测进程树终止。两个指定版本的真实包布局、源可用性、代理路径、重定向与包体边界仍待整体验收。平台文件只检查 `node_modules/@anthropic-ai/claude-code-win32-x64/claude.exe` 是否为非空普通文件，不执行、不校验签名。

上文“未运行”仅指后端独立测试阶段。整合后的桌面单轮、工作区与请求保护、复测边界见[实验室记录](LAB-V041.md)。
