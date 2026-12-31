# 网络实验室 / Network Lab

开发分支预览，非已发布的 v0.6.0。下图是 Windows 隔离桌面的任务预览，端口和历史开关为测试场景，不是公网测速结果。

## 先确认问题，再选任务

打开 **高级工具 → 网络实验室**。确认本地代理端口，先选「快速 · 1 轮」，点击「开始对照测速」才会请求预设站点。可以中途停止。实验不修改开发工具配置、系统代理或 Clash 规则。

| 我想知道 | 选择 | 实际发生什么 |
| --- | --- | --- |
| Git 能连上吗？ | Git 对照 → 检查仓库连接 | 查询两个公开仓库各自的远端 HEAD，分别用直连参数和代理参数。每次最多 15 秒，不下载仓库。 |
| 为什么 clone 很慢？ | GitHub 或 GitLab → 浅克隆对照 | 实际下载深度 1 的仓库，不检出文件。只比较同一仓库，连接耗时不代替克隆耗时。 |
| npm 换了国内镜像还该走代理吗？ | Claude Code、Codex 或 Gemini CLI → 双源对照 | npm 官方源与 npmmirror 各跑两组参数。只想测已识别的公开用户源时选「当前源对照」。私有、带认证或未知源不可选，不会自动切换。 |
| 升级 Claude Code 需要多久？ | Claude Code → 模拟升级 | 每次在隔离项目准备 2.1.357，换空缓存后计时升至 2.1.358。不更新本机 CLI。双源三轮是 12 次准备和 12 次升级，可能超过 1 GB。 |
| Python 包或 Conda 索引慢吗？ | pip 或 Conda | 仅下载 NumPy wheel 或 Anaconda 官方 Windows 索引，不安装，不测依赖求解。 |

npm 实验只支持 Node 22.22.3 + npm 10.9.8 或 Node 22.23.5 + npm 10.9.9。其他版本不能运行此实验，不代表本机网络故障。除 Git 连接检查外，每阶段最多 120 秒。

![Git 连接检查，两个仓库分开](images/lab-git-dev.png)

![Claude Code 双源三轮模拟升级预览](images/lab-npm-dev.png)

## 怎么读结果

- **先看成功次数，再看耗时。** 一轮只用于排查。三轮会反转第二轮顺序；只有同批全部成功、产物一致、升级起点一致时才比较中位数。双源总排名需要全部 12 次结果可比。取消、失败或样本不一致时不要用剩下的最快一次做决定。
- **参数不是出站证明。** 即使 GitHub 连接检查直连组成功，也不说明浏览器能直连，更不说明 clone 更快。不要仅凭这个结果关闭代理。详见[测速协议](BENCHMARK.md)。
- 本地历史默认关闭。开启后只记录符合条件的三轮汇总；停止的批次和 Git 连接检查不写入历史。

## English quick start

Development branch only, not the published v0.6.0. The screenshots show an isolated Windows desktop before any public test. Under **Advanced → Network lab**, check the loopback port, select a task and start with one round. Only starting a run contacts the preset sites. You can stop a run without changing your tools, system proxy or Clash rules.

- **Git:** check remote HEAD first (15 seconds per attempt, no clone). To measure transfers, choose a depth-one clone. Compare the two parameter groups within each repository, never GitHub against GitLab.
- **npm:** compare the official registry and npmmirror with and without an explicit proxy. Current-source mode only accepts a recognized public user registry. Requires Node 22.22.3 + npm 10.9.8 or Node 22.23.5 + npm 10.9.9. Claude Code can simulate 2.1.357 → 2.1.358 without updating your CLI. Three dual-source rounds mean 12 preparations and 12 upgrades, potentially over 1 GB.
- **pip / Conda:** download a NumPy wheel or the Windows package index, not a full install. Except for Git HEAD checks, the limit is 120 seconds per stage.

Check success counts first. A single round is not ranked. Compare medians only for three complete rounds with matching artifacts and, for upgrades, matching starting packages. Parameter groups do not prove actual egress. Optional local history excludes cancelled runs and Git HEAD checks.
