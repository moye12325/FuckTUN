# Git / npm 只读证据实验 · 2026-12-28

**结论：可以接入“工具在限定快照上返回的值”，不可以显示“当前请求已走代理”或“已直连”。** 即使读到了期望值，也未证明它来自刚改的文件。Git 裸键和空串、npm 缺省和空排除在这里不可区分。扫描阶段仍不启动 CLI。

## 复现与范围

在该工作树根目录，使用本机 PowerShell 7：

```powershell
pwsh -NoLogo -NoProfile -NonInteractive -File .\scripts\evidence-research\run.ps1
```

2026-12-28，Windows x64，PowerShell 7.6.11，Node v22.22.3，Git 2.55.0.windows.3，npm 10.9.8。`probe.mjs` 仅用 Node 内置库；`RESULTS.txt` 为脱敏复跑记录。最终 **34 × 2 + 30 = 98 次配置查询，64 组断言全部符合**，不含版本调用和解析器拒绝测试。退出 0 是断言匹配（包括预期失败），1 是不符，2 表示隔离/工具/版本/清理等失败。仅认上述版本，换版本须重新评审。直接执行不更新结果文件。复测在启动器父环境注入无效 NODE_OPTIONS、非数字 GIT_CONFIG_COUNT 和合成 NPM_CONFIG_REGISTRY / NPM_CONFIG_NOPROXY，退出 0，输出与 RESULTS.txt 逐行一致，无残留临时目录。

- 必须经 `run.ps1`：先清空环境再启动绝对路径 Node，避免继承预加载、工具配置、代理、搜索路径、跟踪等。每个子进程再从白名单构造环境；无 shell、无 PATH 工具发现，不经 npm.cmd。临时根由本目录下 `mkdtemp` 生成，HOME、用户目录、AppData、XDG、临时目录和缓存均隔离，检查真实路径后在 finally 清理本次目录。信任本机已安装二进制、随包代码和工作目录；不是恶意软件沙箱或系统级断网审计。
- Git 禁系统配置和交互，固定合成全局文件、最小空仓库、工作目录和查找边界。只在内存中拼固定公共主机与相同虚构仓库路径，作匹配参数；含站点的规则只经 stdin 或合成环境传入。代理、registry、排除仅用 `.invalid`；不使用用户地址、凭证或真实项目。只做配置读取，无远程操作。
- 直接用随 Node 安装的 npm CLI，校验安装包自带 npmrc 仅为 AppData 前缀模板；固定 `--prefix` 到合成目录，`--workspaces=false`，明确 userconfig/globalconfig；离线、忽略脚本、禁更新提示/审计/捐赠提示、日志数为 0。未调用安装、项目脚本、测试或构建。无 npm 默认公网源样本：即使空用户文件也设合成全局 registry。
- stdout/stderr 只在内存判读，10 秒、每流 8 KiB 上限；只输出固定 ID、枚举、版本和退出状态。无关 Git 头、npm tag 作为哨兵；多余记录、诊断和未识别值不回显。原始内容、文件路径、URL、scope 不进结果。无任何真实配置读写或产品接入测试。

## 运行前预期（先登记，实测另列）

只问“指定版本、合成上下文、给定键/目标，CLI 返回什么”。没有请求，首跳、实际绕过和 Clash 最终出站一律未知。不得把环境中有代理、没有值、返回空值或命令失败解释为直连。

1. Git：同一虚构仓库的 GitHub / GitLab HTTPS 样例分别查询 `http.proxy`。预期全局通用值两者共享；站点规则只覆盖本站，路径更具体者优先；重复同级取末项。空串应区别于未命中，裸键和坏文件不应被当作明确空串。只取 `http.proxy`，不枚举整个 `http` 节。
2. Git：预期普通查询会跟随普通 include，限定文件默认不跟随；显式开关应能改变结果。预期 `GIT_CONFIG_COUNT` 同键覆盖普通文件，`-c` 再覆盖；`--global` / `--file` 不等于合并读取；普通 HTTP(S)/ALL/NO_PROXY 不会变成 Git 配置键。未证明条件包含、改写、remote 或传输行为。
3. npm：预期全局文件 < 用户 < 合成项目 < `NPM_CONFIG_*` < CLI；`--global` 跳过项目。registry 与固定 scope 分开；proxy、https-proxy 分开；noproxy 单项、数组、显式空和缺省的文本表示需核对。预期普通 HTTP(S)_PROXY 不会填充对应键，NO_PROXY 可能提供 noproxy 默认值，不能等同于覆盖显式配置。
4. 反例：无关键不得出现在指定键结果中；意外输出、报错、超时、格式漂移、未知版本不能升级为肯定证据。所有断言预先用固定枚举表示，首次不符保留原因，不以宽松匹配修绿。

## 首轮偏差与追加预期

首轮 23 组 Git × 2 + 18 组 npm = 64 次配置查询，4 组与预先断言不符（退出 1）：

- G04 裸键与 G03 `proxy =` 一样是单个 NUL，而非可区分的 bare；只认“空输出值”，不据此证明禁用。
- G05 坏语法确实失败，返回 128；初版预期标签笼统写成 `error`，现固定为 `error:128`。
- N07 普通环境四件套存在时 noproxy 仍为空，未读到预期的 skip；N16 `proxy=` 得到空行而非 `null`。分别固定实际文本。

追加前假设：`--file` 默认不展开 include；缺失包含可被已有值掩盖；`includeIf` 随合成 gitdir 改变；URL 特例优先于更晚的通用键。普通 NO_PROXY 单独设置也不填 npm 的 noproxy；`NPM_CONFIG_NO_PROXY` 未必等于 `NPM_CONFIG_NOPROXY`。`--location=user` 未必能隔离项目；只改排除列表应不改变其余四键，但环境可以遮住改动。另测用户文件重定向与固定 CLI 路径的区别。

## 接入候选的补测预期

既然指定配置文件、项目与环境会改变答案，最后按准备建议的命令形态重测：Git stdin + 禁包含应无视片段和命令层注入，返回两个不同站点值；npm 全局模式 + 显式固定两份 rc + 仅四个非 scope 键应看不到项目或旁路 scope，改后只变 noproxy。构造额外输出和噪声测试判读拒绝分支，不得输出原文。

## 实测：Git

命令形态：`git [ -c … ] config [限定来源/包含选项] --null --get-urlmatch http.proxy <固定 HTTPS 样例>`。结果顺序为 GitHub / GitLab；A–D 为互异合成代理。只查一个键，不查整个 http 节，不开 `--list`、来源回显或追踪。

| 组 | 观察 | 证据边界 |
|---|---|---|
| G01–05 | 无值：退出 1，无 stdout/stderr；普通 A：退出 0，A 后接 NUL；显式空与裸键均为 0 + 单 NUL；坏语法退出 128。 | 必须分开未命中、空文本、非空、失败。不可 trim 后合并。 |
| G06–10、33 | stdin 单文件：站点 B 胜过更晚通用 A，另一站 A；路径 C 胜站点 B，另一站 D；站点空可盖通用；相同站点重复末项胜。异路径、仅字串前缀、异 scheme 不匹配。 | 仅这两个完整 HTTPS 样例；不能按域名推广到其他仓库、SSH、端口、重定向。 |
| G11–15、24–28 | 普通合并读相对 include 得 B；关闭得 A；`--global`、`--file` 默认 A，显式 `--includes` 得 B。缺失片段可返回 miss，也可仍返回 A。两条 gitdir 条件一中一不中，分别 B、A。 | 成功不证明包含完整；临时 Git 目录不能代表真实项目。不得对不可信路径展开包含。 |
| G16–23、29–32 | 普通 HTTP_PROXY、HTTPS_PROXY、ALL_PROXY、NO_PROXY 组合不把 miss/A/空变成其他配置值。`GIT_CONFIG_COUNT` + KEY/VALUE 同键 A→C，`-c` 再到 D；`--global` 与 stdin 仍 A。环境站点键使结果 B/A，加通用 `-c` 后 B/D。空配置注入返回空。只有 remote 代理和无关头时两个样例都 miss。 | 优先级与 URL 特异性须同时看。不能从配置键反推传输层环境、remote 选用或 URL 重写。 |
| G31、34 | `config --file - --no-includes --null --get-urlmatch http.proxy <样例>`；后者同时有站点、通用、include 及同键环境注入，仍 B/A。 | 适合限定快照验证；忽略的层仍未知。 |

## 实测：npm

`config get registry proxy https-proxy noproxy @probe:registry` 仅用合成固定 scope。多键结果严格按所列顺序逐行 `键=值`，单键只有值和行尾。G/U/P/E/C/R 为全局文件/用户/项目/配置环境/CLI/重定向的不同 registry，S/T/Z 是 scope 源；代理列仍用 A–D。`null`、`undefined`（结果简写 undef）和空行都是文字观察，不当作类型或路径证明。

| 组 | 观察 | 证据边界 |
|---|---|---|
| N01–06、22 | 合成全局 G → 用户 U → 项目 P；`--global` 回到 U，`--location=user` 仍 P。`NPM_CONFIG_REGISTRY/PROXY/HTTPS_PROXY/NOPROXY` 及合成 scope 对应配置环境全部覆盖，命令行 registry 再胜。 | 不带 `--global` 的读取不能代表全局安装；此处全局也是读取模式，不是安装。 |
| N07–09、16、19–21、28 | 普通四环境组合下，未设两代理仍是 null/null，排除仍空；已有用户值不变。单独大写或小写 NO_PROXY 亦空。`NPM_CONFIG_NO_PROXY` 未盖旧排除，`NPM_CONFIG_NOPROXY` 能盖。只设一种代理，另一键仍 null；`proxy=` 为空行。 | 工具配置显示不等于底层请求库实际使用的值。 |
| N10–12、18 | 数组与逗号串得到同一行；空与未设均为空行。 | 无法还原原文件写法，更不能证明域名边界、端口或通配符绕过。 |
| N13–15、17、27 | 单取 scope 得 S，无该项得 undefined；单取 registry 得 U；空 `NPM_CONFIG_REGISTRY` 未盖 U，非空改默认源未改 S。 | 默认源不代表 scope、锁文件、tarball、CDN 或脚本目标；未枚举其他 scope。 |
| N23–26 | 两份仅差追加排除的合成快照，其余四键不变；环境能遮住新列表。重定向 userconfig 读 R，CLI 钉回后 U。 | 钉路径改变问题本身，不能叫作“已确认当前用户环境”。 |
| N29–30 | `--global --userconfig=<临时用户> --globalconfig=<临时全局> config get registry proxy https-proxy noproxy`，保留前述隔离选项。存在项目覆盖时仍 U/A/B，最后一列由旧项变为旧项加新项。 | 推荐四键复核，不输出 scope；固定字段仍可能敏感，不能直接转发。 |

## 接入建议与停止条件

1. **文件层**：预览说明保留项，确认前重查快照，写后重新读取并独立核对目标键、旧排除与其他字节。冲突阻止覆盖或撤销。本文的前后对照是两个合成输入，未验证产品写入、撤销或并发。
2. **工具层**：只在用户主动复核时，用受信任绝对路径、干净环境、固定参数与超时限长。使用 G34 / N29–30 形态，仅回放已安全识别、无认证的白名单键；不能把完整真实 rc 交给 CLI 或让用户控制参数。只在后端比对，返回“限定输入下读到预期值 / 不一致 / 未知”和固定目标 ID，不传原值。禁止 `npm config list`、无键 get、动态 scope、整节 Git 查询。若仅重建子集，必须标为子集回放而非“工具读取了原文件”。
3. **未覆盖上下文**：存在包含、重写、remote、环境覆盖/重定向、未知 scope、凭证、变量、复杂或重复写法、未纳入的全局/项目/系统配置时，不推断完整生效、不自动写。空、缺失、字面占位、异常格式、额外输出、报错、超时或版本漂移不作肯定路径证据；不得转录错误内容。
4. **请求与出站层**：本实验不发请求。实际目标、是否经过本地代理、是否绕过、Clash DIRECT 或策略组全部未知。未来须分别取得与那一次授权任务唯一对应的请求和出站证据，不能从配置或耗时升级。
