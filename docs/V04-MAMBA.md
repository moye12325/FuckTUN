# E4b · Mamba / Micromamba 用户层只读证据

## 方案（2026-12-28）

1. 核对官方文档及源码，区分版本、配置搜索、列表合并、前缀与环境覆盖。只有能保证隔离并核实来源及摘要时才运行临时 CLI；不执行项目或依赖安装。
2. 每次扫描复用传入的 Conda `.condarc` 快照，不重新读取；仅检查同一用户目录下的固定本地位置，逐级拒绝链接和异常。对重定向、活动环境、其他配置层不跟随、不推断。
3. `mamba`、`micromamba` 各一张卡片，区分 Conda 共享、家族独立声明和多层冲突。只认单一白名单 HTTPS 渠道；未配置、集合、别名、多源、认证、复杂或不可读时不给地址。代理证据独立于实际出站；不写入、不测速、不回传文件、路径、环境值或解析错误。
4. 在临时目录以合成配置先验证空桩失败，再实现并运行离线定向测试；将界面夹具、实测边界和未测项留在本文。UI、共享变更提示、冒烟与交接由主任务负责。

## 依据与探针决策

- [Mamba 2.0 迁移说明](https://mamba.readthedocs.io/en/latest/developer_zone/changes-2.0.html)：2.0 起 Mamba CLI 改用与 Micromamba 相同的实现。两张卡均为 **2.x 用户文件候选**，不套用到旧 Python 版，也不表示安装或发现了对应版本。
- [配置指南](https://mamba.readthedocs.io/en/latest/user_guide/configuration.html)说明列表可能跨层追加，不能把 `.mambarc` 当成覆盖 `.condarc` 的开关。指南概述存在旧版叙述，具体按 [libmamba 2.3.3 的配置搜索、前缀回退和代理键](https://github.com/mamba-org/mamba/blob/2.3.3/libmamba/src/api/configuration.cpp#L1904-L2014)与 [Windows 用户目录选择](https://github.com/mamba-org/mamba/blob/2.3.3/libmamba/src/util/environment.cpp#L138-L181)限定范围。`CONDARC`、`MAMBARC` 可能引入额外文件，根前缀和目标环境也可能提供配置；不解析它们的值。
- **两款 CLI 均未实测**。无现成 CLI；默认搜索含固定 `C:\ProgramData\conda`，Windows 已知文件夹也未必随环境变量隔离。显式指定 rc 文件会改变待测的默认发现行为。没有可确认隔离的 Windows 环境，未下载、安装或运行探针，实验下载流量 **0 字节**（仅查官方文档和源码）。后续仅在一次性离线沙箱内，用经发行来源与摘要校验的 CLI 和合成文件比对 `config list --sources`，不收集原始输出。

## 扫描范围与界面夹具

以下均用隔离、固定本地磁盘上的临时 `USERPROFILE`。移除进程内 `CONDARC`、`MAMBARC`、`CONDA_*`、`MAMBA_*`，清空其他夹具遗留文件；`XDG_CONFIG_HOME` 不设或精确指到临时用户的 `.config`。不设置任何变量去重定向到真实配置。两行依次是 `mamba`、`micromamba`，用途同为 `2.x · 渠道候选`，`switchable`、`bypass` 恒为 `false`。表中 `main` 指 `https://repo.anaconda.com/pkgs/main/`，`mirror` 指 `https://mirrors.tuna.tsinghua.edu.cn/anaconda/pkgs/main/`，写夹具时替换成完整 URL。

| 用户夹具（未提及的文件不存在） | `layer` | `endpoint` | `review` |
|---|---|---|---|
| 无文件 | 未发现用户声明 | null | false |
| `.condarc`：`channels: [main]` | 共享 .condarc | main | false |
| `.mambarc`：`channels: [mirror]` | 独立 .mambarc | mirror | false |
| 同时有以上两份非空声明，即使 URL 相同 | 多份配置 | null | true |
| `.condarc`：`channels: [defaults, conda-forge]` | .condarc 待核对 | null | true |
| `.mambarc`：`channels: [https://hidden.invalid/]` | .mambarc 待核对 | null | true |
| 仅 `.mambarc`：`proxy_servers: {https: http://127.0.0.1:7890}` | 代理待核对 | null | true |
| `CONDA_PREFIX` 或 `MAMBA_ROOT_PREFIX` 或 `MAMBARC` 存在 | 环境待核对 | null | true |

- 共享提示含 `与 Conda 共享用户声明`；独立提示含 `独立于 Conda 用户文件`；两份并存含 `渠道可能合并`。通用 `HTTP_PROXY`、`HTTPS_PROXY`、`ALL_PROXY`、`NO_PROXY` 只改变路径证据，显示 `检测到代理环境或排除项，未核实实际出站。`，不把单一公共声明变成待复核；工具代理变量则按覆盖保护。
- 不对系统目录、项目、根前缀、活动环境、全局凭据、命令参数或最终请求作结论。仅判断两份用户声明，不解析片段；额外检测用户目录下 `.conda`、`.mamba`、`.config/{conda,mamba}`、`AppData/Roaming/{conda,mamba}` 中的同族 rc 文件和片段目录，发现即保护，不枚举内容。自定义 XDG 路径不跟随。Windows 已知文件夹如果与这些固定位置不同，可能遗漏配置。
- 单一 `channels` 数组只接受上述两条 HTTPS 地址及 `https://conda.anaconda.org/conda-forge/`，允许省略一个末尾斜杠。`defaults`、`conda-forge` 裸名称、映射、额外键、认证、复杂 YAML 一律不展开。保护优先，可能把无关的环境变量、注释或附加设置也标为待核对。独立声明不是 Conda 写入目标，不提供独立换源、代理修改或测速。

## 本轮验证

- `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml sources::mamba`：空桩阶段确认失败；补充的路径歧义、大小上限和私有重扫标签反例也分别确认先失败，修复后 **10 通过、0 失败**。只使用临时目录合成数据（含 Windows 目录联接），检查序列化脱敏、共享快照不重读、独立文件未被改动及两行复核状态。`rustfmt --edition 2021 --check src-tauri/src/sources/mamba.rs` 通过。
- 适配器仅接受固定盘上的用户路径；检查并持有父目录句柄，拒绝重解析点、路径歧义与异常文件。`.mambarc` 读取及单份 YAML 解析上限 256 KiB。上述防护不改变上游 Conda 快照的获取方式。未启动应用，未测桌面、真实 CLI、配置写入或网络行为。

集成追测：文件代理与通用代理环境同时出现时合并提示，仍不显示原值；上游 pip / Conda 遇活动环境线索时不再沿环境目录读取，保护相应写入。非本机代理在旧代理界面亦隐藏。
