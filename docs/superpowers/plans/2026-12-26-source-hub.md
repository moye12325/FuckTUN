# Source Hub Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** v0.3 先解决现有工具的源与分流，v0.4 复用相同能力扩展生态。

**Architecture:** Rust 解析和保护，Tauri IPC 只返回脱敏证据与固定任务 ID，React 提供来源、实验和独立预览。写入复用 Scan/Change，不绕过二次检查。

**Tech Stack:** Windows x64 / Rust / Tauri 2 / React / TypeScript / PowerShell UI Automation。

## Global Constraints

以 [设计基线](../../SOURCE-HUB.md) 为约束，[接手页](../../HANDOFF.md) 为验证入口。每个任务先加失败用例，运行并确认失败原因，最小实现后再跑对应测试和构建；独立提交并记录证据。无实测不能标记“已验证出站”。网络中断保留离线进度，不降低校验标准。

## v0.3 · P0 依赖顺序

- [x] S1 · `src-tauri/src/sources.rs` + `config.rs`：从一次扫描的用户文件快照和进程环境生成脱敏来源；npm 默认/作用域/环境/未知覆盖、认证、相似域名与伪路径单测。序列化结果无原始私服字符串。
- [x] S2 · `src/SourceHub.tsx`、`api.ts`、`main.tsx`、`style.css`：软件源导航和诊断；来源、当前代理线索、规则与实验入口，扫描不触发公共下载。测试镜像+代理、已排除、未知覆盖、默认无配置。
- [x] S3 · `sources.rs`：pip install/download 和 Conda channels 的用户层识别。附加索引、禁用索引、别名、不可读或覆盖项降级说明；Cargo/Yarn 的自定义 registry 与源替换另列 S7。
- [x] S4 · `config.rs` + `SourceHub.tsx`：npm 镜像绕过的独立预览。测试合并、去重、域边界、拒绝复杂/环境覆盖、预览后外部修改、撤销字节一致；保留 registry。Clash 只跳转已有手动预览。
- [x] S5 · `bench.rs` + `Bench.tsx` + `stats.ts`：保留官方基准，新增 npm 双源四路径矩阵；后端限定公共任务，验证版本及依赖完整性，隔离、交替、取消、缺样不推荐；标明当前源与基准差异。先离线测试，再按需受控联网。
- [x] S6 · `config.rs` + `SourceHub.tsx`：npm 公共默认源单独切换，告知 .npmrc 共享范围，拒绝私服/认证/不确定覆盖；验证不触碰 proxy、scope 或锁文件，冲突和撤销回归。
- [x] S7 · `sources.rs` + `tools.rs`：补 Cargo/Yarn 和复杂覆盖提示，扩展 pip/Conda 公共候选与可安全表达的独立预览，无法安全表达保持只读。为各工具保存合成配置样本和回归。
- [x] S8 · `scripts/smoke.ps1`、README、BENCHMARK、VERIFICATION：隔离目录 Windows UI 测试、真实公开目标验证、整理未覆盖能力，全部 P0 复核后才改版本、打包并发布。不能以“可编译”替代验收。已发布 [v0.3.0](https://github.com/moye12325/FuckTUN/releases/tag/v0.3.0)，公开联网单轮有三次失败，详见验证记录。

P1 独立排期：Clash 实际出站的只读验证（不可用时保持未知），本地可清除历史及建议有效期。未落地不得在发布页声称支持。

## v0.4 · 仅在 v0.3 分流契约稳定后展开

每批使用 `src-tauri/src/tools.rs`/独立 adapter、`sources.rs` 与 `src/api.ts` 的共同模型。先核对对应版本官方配置、合成正反例、只读识别，再按能力增加原生写入；仅 PATH 命中或临时终端不算原生支持。

- [x] E1 JS 第一段：pnpm、Bun 版本差异、共享/独立配置只读识别、作用域和敏感项保护；原生写入与测速留待后续 E1。
- [x] E2 Python 第一段：uv / PDM 公共单源只读识别，Poetry 发布配置隔离；环境覆盖、活动环境保护、私服脱敏、真实 CLI 配置探针、桌面撤销回归。参见 [E2](../../V04-PYTHON.md)。
- [ ] E1 / E2 后续（E5 前核对范围）：原生写入与回滚、独立测速、活动环境与多源解析；没有验证的能力继续标只读，不自动改项目文件。
- [x] E3 [Go 与 JVM 第一段](../../V04-GO-JVM.md)：模块来源与代理环境分开、Maven 单镜像范围、Gradle JVM 代理和排除列表提示、私有及认证保护、生态筛选和隔离桌面回归。Go 1.27.5 配置探针通过；Maven、Gradle 为合成文件测试，未执行项目脚本。
- [ ] E3 后续：Maven / Gradle CLI 隔离验证与多仓库场景；未验证的链路不提供写入或测速。
- [x] E4 .NET 与 Conda 家族：NuGet、.NET CLI、Mamba、Micromamba。验证共享配置、来源映射与活动环境差异；缺 CLI 需标注未实测。
- [ ] E5 交付：逐工具列明只读/写入/测速/实际验证版本，旧六工具及撤销回归，隔离桌面测试、CI、文档及便携包。Docker/WSL 和完整项目分析不挤入此版本。
