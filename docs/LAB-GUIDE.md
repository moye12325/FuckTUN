# 网络实验室 / Network Lab

开发分支预览，非已发布的 v0.6.0。下图是旧版 Windows 隔离桌面的任务预览（新版已增加下载确认与批次上限），端口和历史开关为测试场景，不是公网测速结果。

## 先确认问题，再选任务

打开 **高级工具 → 网络实验室**。确认本地代理端口，先选「快速 · 1 轮」，点击「开始对照测速」才会请求预设站点。浅克隆、npm、pip 和 Conda 还需点「确认本次下载」，更换任务或离开后重新确认。每批最多 12 个阶段，模拟升级每次算两个。可以中途停止。这不是限速或字节上限，仍会共享带宽，游戏中不建议运行。实验不修改开发工具配置、系统代理或 Clash 规则。

| 我想知道 | 选择 | 实际发生什么 |
| --- | --- | --- |
| Git 能连上吗？ | Git 对照 → 检查仓库连接 | 查询两个公开仓库各自的远端 HEAD，分别用直连参数和代理参数。每次最多 15 秒，不下载仓库。 |
| 为什么 clone 很慢？ | GitHub 或 GitLab → 浅克隆对照 | 实际下载深度 1 的仓库，不检出文件。只比较同一仓库，连接耗时不代替克隆耗时。 |
| npm 换了国内镜像还该走代理吗？ | Claude Code、Codex 或 Gemini CLI → 双源对照 | npm 官方源与 npmmirror 各跑两组参数。只想测已识别的公开用户源时选「当前源对照」。私有、带认证或未知源不可选，不会自动切换。 |
| 升级 Claude Code 需要多久？ | Claude Code → 模拟升级 | 每次在隔离项目准备 2.1.357，换空缓存后计时升至 2.1.358。不更新本机 CLI。双源只允许一轮；单源最多三轮，仍可能超过 1 GB。 |
| Python 包或 Conda 索引慢吗？ | pip 或 Conda | 仅下载 NumPy wheel 或 Anaconda 官方 Windows 索引，不安装，不测依赖求解。 |
| pnpm、uv、Cargo 访问公共源慢吗？ | pnpm / uv / Cargo | Windows curl 分别请求 npm 上的 pnpm 元数据、PyPI 的 idna 元数据、crates.io 的 serde 索引。单次 20 秒，不跟随跳转。不是原生安装、下载包或依赖求解。 |

npm 实验只支持 Node 22.22.3 + npm 10.9.8 或 Node 22.23.5 + npm 10.9.9。其他版本不能运行此实验，不代表本机网络故障。除 Git 连接检查与上述三项公共元数据外，每阶段最多 120 秒。

![Git 连接检查，两个仓库分开](images/lab-git-dev.png)

![Claude Code 双源三轮模拟升级预览](images/lab-npm-dev.png)

## 怎么读结果

- **先看成功次数，再看耗时。** 一轮只用于排查。三轮会反转第二轮顺序；只有同批全部成功、产物一致、升级起点一致时才比较中位数。双源总排名需要全部 12 次结果可比。取消、失败或样本不一致时不要用剩下的最快一次做决定。
- **参数不是出站证明。** 即使 GitHub 连接检查直连组成功，也不说明浏览器能直连，更不说明 clone 更快。不要仅凭这个结果关闭代理。详见[测速协议](BENCHMARK.md)。
- 本地历史默认关闭。开启后只记录符合条件的三轮汇总；停止的批次和 Git 连接检查不写入历史。

## 从实验到决定

1. **找基线。** 上次扫描有明确 Git HTTPS 规则或受支持的 npm 用户源及路径时，卡片标明对应参数组。端口、源不匹配，或配置有冲突，便只对照参数。改完配置请重新扫描，旧结果不套用新配置。这不是在运行的 Agent 中抓取流量。
2. **看证据。** npm 代理组核对连接对端和隧道目标，升级准备和计时两阶段都要通过。curl 核对回环对端。Git、pip、直连组和 Clash 最终出口未知。
3. **再决定是否复测。** 同一批三轮、相同起点和产物，且中位耗时减少至少 10% 和 100 ms 时，才可能出现「预览优化建议」。例如已用镜像且配置了代理，可先复测该源的直连参数，无需关闭全局代理。双源要求四组可比；npm 只会建议从已核对首跳的代理组复测同源直连，不建议取消已有绕过。只针对浅克隆或同源 npm 任务。锁定本次会话可隐藏建议。没有自动改写。
4. **按需分享。** 完成后点「导出脱敏图表」，选择普通本地磁盘文件夹。`FuckTUN-lab.svg` 重名自动编号；不含地址、配置、个人路径、原始错误或环境标签。失败组只记成功次数。图表不证明实际出站或产物可比。
5. **可选历史。** 先开启保存，再给新记录选家庭、办公或移动等标签。「查看环境趋势」只筛选，不改变新记录标签。图中左旧右新，越高越慢，短横线表示未计时。最多 100 条、按小时保留 7 天。关闭不删除；清空会删除所有环境记录。不同批次的版本、产物及网络条件可能不同，不跨组排名。

## English quick start

Development branch only, not the published v0.6.0. The screenshots show an isolated Windows desktop before any public test. Under **Advanced → Network lab**, check the loopback port, select a task and start with one round. Only starting a run contacts the preset sites. Shallow clones, npm, pip and Conda require an extra download confirmation. The 12-stage limit per batch does not cap bytes or bandwidth. You can stop a run without changing your tools, system proxy or Clash rules.

- **Git:** check remote HEAD first (15 seconds per attempt, no clone). To measure transfers, choose a depth-one clone. Compare the two parameter groups within each repository, never GitHub against GitLab.
- **npm:** compare the official registry and npmmirror with and without an explicit proxy. Current-source mode only accepts a recognized public user registry. Requires Node 22.22.3 + npm 10.9.8 or Node 22.23.5 + npm 10.9.9. Claude Code can simulate 2.1.357 → 2.1.358 without updating your CLI. Upgrades count twice: one dual-source round or up to three single-source rounds, potentially over 1 GB.
- **pip / Conda:** download a NumPy wheel or the Windows package index, not a full install. Most stages have a 120-second limit.
- **pnpm / uv / Cargo:** Windows curl fetches the pnpm package metadata, PyPI idna JSON or the serde sparse index (20 s per request). These are resource checks, not native commands, package downloads or install speeds.

Check success counts first. A single round is not ranked. Compare medians only for three complete rounds with matching artifacts and, for upgrades, matching starting packages. Parameter groups do not prove actual egress. Optional local history excludes cancelled runs and Git HEAD checks.

The baseline is a parameter match to the last user-file scan, not a trace of your project or Agent. Rescan after edits. An observed npm proxy hop requires a matching peer and tunnel target, including both upgrade stages. Curl checks the peer. Git, pip, direct hops and Clash egress remain unknown.

Read-only suggestions are limited to shallow clones or the same npm registry. They require a matching baseline, three comparable rounds and at least 10% **and** 100 ms lower median time. Dual registry tasks require four comparable groups. npm can only suggest retrying direct from a verified proxy baseline; it never suggests removing a bypass. Lock routes for this session to hide suggestions.

After a completed run, choose **Export sanitized chart** and a local folder to create a non-overwriting SVG. Only task labels, parameter groups, counts and complete timings are included. Optional history is local (100 records, 7 days by UTC hour). Label new runs manually; filtering does not relabel them. Taller bars are slower; dashes mark untimed runs. Turning off storage stops future recording; clearing removes all environments. Do not rank across batches.
