# pnpm / npm 共享 registry：离线回归

本目录回放已记录的 CLI 读数，并用独立的合成输入检查只读判定和字节往返。**不会启动 pnpm、npm、Corepack 或项目脚本，也不会读取或写入真实配置。** 不创建临时文件，不调用网络（含 DNS、回环），不依赖包安装。通过不代表重新实测了 CLI，也不代表当前机器的实际生效源。

## 运行

先决条件：Windows x64、PowerShell 7、已存在且受信任的 Windows x64 Node **22.22.3**。`run.ps1` 还核对与原实验匹配的 `node.exe` SHA-256；版本相同但二进制不同也会停止。指纹用于固定已验证基线，不是发行签名。调用者提供该二进制的本地绝对路径；程序和交付文件须位于普通本地固定磁盘路径，不经重解析点。没有合格工具时不下载、不换版本、不搜索 PATH、不退回到直接 CLI 执行。回放无需安装 npm 或 pnpm。

从回归目录运行。`$trustedNode` 由调用者赋值为上述已验证二进制路径，不是 shim；不要在命令后加包管理器参数。

```powershell
pwsh -NoProfile -File ./run.ps1 -NodeExe $trustedNode
```

- `0`：`PASS replay tests=8 scenarios=12 round-trips=2 live-queries=0`。
- `1`：`FAIL offline regression`。不采信记录或回放结果。
- `2`：`STOP prerequisites, isolation or incomplete report`。补齐明确前提后再运行；不降级。

启动器不继承 `NODE_OPTIONS`、`NODE_PATH`、npm/pnpm 配置、代理等调用方环境，不通过 shell 启动 Node。仅允许读取 `replay.mjs`、`regression.mjs` 和脱敏数据 `observations.txt`，不开写权限、子进程、worker 或原生扩展，不回显原始故障输出。请勿直接执行 `replay.mjs`；清环境必须在 Node 启动前完成。此处不运行第三方代码；零请求来自回放路径不使用网络 API，不是 Node 权限模型提供了 OS 级断网。不要将此启动器当作真实 CLI 的安全沙箱。

## 历史证据与回放矩阵

`observations.txt` 是 2026-12-28 隔离实测 `RESULTS.txt` 中相关枚举的规范化摘录：Windows x64、Node 22.22.3、pnpm **10.30.3**、随附 npm **10.9.8**。原报告 30 项通过、36 次独立 registry 读取。版本核对和默认 `get` 拒绝负控不计入这 36 次。本目录只依赖摘录，不访问旧实验路径，也不运行旧脚本。`replay.mjs` 把固定观察值与合成配置层、严格输出解析和只读判定分开核验；`regression.mjs` 仅模型化已覆盖的组合，不是通用配置优先级解析器。

A = `https://registry.npmjs.org/`，B = `https://registry.npmmirror.com/`。两字母依次是 **pnpm / npm**。每行只添加所列的层；项目、HOME、全局配置等其余输入均为受控隔离状态。共享文件指合成用户 HOME 下的 `.npmrc`。

| 共享文件显式值 | 额外输入 | CLI 历史读数 |
|---|---|---|
| 缺失 | 无 | `AA` |
| A | 无 | `AA` |
| B | 无 | `BB` |
| A | 项目 `.npmrc` = A | `AA` |
| B | 项目 `.npmrc` = A | `AA` |
| B | `NPM_CONFIG_REGISTRY=A` | `AA` |
| B | `NPM_CONFIG_USERCONFIG` 指向合成文件，其中为 A | `AA` |
| B | `PNPM_CONFIG_REGISTRY=A` | `BB` |
| 缺失 | 合成 `XDG_CONFIG_HOME/pnpm/rc` = B | `BA` |
| B | 合成 `XDG_CONFIG_HOME/pnpm/rc` = A | `BB` |
| B | 合成 `XDG_CONFIG_HOME/pnpm/auth.ini` = A | `BB` |
| B | 合成 `XDG_CONFIG_HOME/pnpm/config.yaml` = A | `BB` |

原隔离试验的 CLI 参数尾部（**仅记录，不是运行指令**）：pnpm 使用 `--ignore-workspace --dir <合成项目> config get registry --location=project`；npm 使用 `--prefix=<合成项目> --workspaces=false config get registry`。该 pnpm 版本的默认 `config get registry` 在实验中尝试委派给 npm，被子进程权限拒绝，不能当作 pnpm 独立读数。`--location=project` 在此读取合并后的配置，不表示只读取项目文件。`auth.ini` 和 YAML 的结论只覆盖表中合成 XDG 路径及精确字段，不外推 Windows 回退位置或其他版本。

回归只把两个无额外配置层且双读数与独立解析一致的显式声明标为已佐证。缺失不等于显式官方源，值相同不等于同一来源，未研究组合不猜测。复杂配置、额外键、重复键、非规范公共 URL、认证、代理、未知层、异常输出均拒绝或标为未确认。`AA→BB→AA`、`BB→AA→BB` 仅以合成字节模拟 npm 单键修改和撤销，检查保留注释、空白、换行及拒绝覆盖已变化的快照；不测试原子替换、并发竞态、崩溃恢复或产品写入。安装、下载、代理与网络行为不在范围内。

## 与产品覆盖的区别

表格仅是固定版本的历史 CLI 读数；其他代际的候选依据另见 [E1](../../docs/V04-JS.md)。早期 E1 中 pnpm 10 的默认 `get` 不作为独立证明。应用对无尾斜杠的规范化、同时带代理与排除项、独立文件叠加等组合仅提供静态声明提示，不是 CLI 复核。该回放是手动专项，Windows CI 无须放宽指纹检查。

## 最小产品建议

在现有 npm 用户 registry 预览旁补一条**只读**提示：“修改 npm 用户默认源可能同时影响 pnpm 10.30.3。”不把候选当作生效值。版本、共享位置或覆盖层不明时保持“待核对”；普通扫描不启动 CLI、不跟随任意重定向，不新增 pnpm 写入口，不把原始配置或路径带入提示。
