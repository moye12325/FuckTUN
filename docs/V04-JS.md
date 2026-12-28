# v0.4 E1 · JS 工具源识别

目标：在软件源中心解释 pnpm / Bun 为什么可能与 npm 不同。只读优先，不增加第二个 `.npmrc` 写入者，不用 npm 的测速结果代表 pnpm 或 Bun。

1. 用空项目、临时 HOME / AppData 运行隔离探针。pnpm 检查 `config get registry`，Bun 只查询本地模拟 registry。记录确切版本和命令；不把结果推断为所有版本的安装行为。
2. 同一次扫描复用 npm 文件快照，另查 pnpm 的 rc、auth.ini、config.yaml 和 Bun 用户 `.bunfig.toml`、XDG `.npmrc`。显示版本候选，不运行任何 shim，不自动读项目文件。存在自定义位置或无法读取时显示待核对。
3. 仅展示内置 HTTPS 目录的精确匹配。多源、作用域、认证、冲突、环境重定向均保守处理，不把文件内容、私服地址或解析错误传给前端。缺失文件不等于使用官方源。
4. 合成测试先覆盖共享与独立来源、冲突、敏感数据、环境及缺失文件；再做隔离桌面验收。后续再规划原生写入、代理键优先级及工具专属测速。

参考：[pnpm 配置](https://pnpm.io/configuring)、[pnpm config](https://pnpm.io/cli/config)、[Bun npmrc](https://bun.com/docs/pm/npmrc)、[bunfig](https://bun.com/docs/runtime/bunfig)。本轮不跟随任意用户指定的配置路径。

## E1 当前实现（开发中）

当前桌面版已增加只读的 pnpm / Bun 候选卡片：

- pnpm 以 `10 · 源候选` 和 `11 / 12 · 源候选` 分开显示；检查用户 `.npmrc`、Windows `%LOCALAPPDATA%/pnpm/config/config.yaml`、`auth.ini`，并把 `PNPM_CONFIG_*` 环境覆盖降级为待核对。它不会执行 pnpm shim，也不会写 `config.yaml` 或 `auth.ini`。
- Bun 检查用户 `.bunfig.toml` 和 XDG `.npmrc` 的默认 `install.registry`。scope、token、URL 对象、复杂 TOML 和非内置公共地址只读且脱敏；它不会把 npm 的写入按钮复制给 Bun。
- 共享 `.npmrc` 只作为证据提示，不新增第二个写入者。缺失配置不推断为官方源，存在冲突也不选择“看起来更像”的一份。

本地 E1 探针（2026-12-27）已覆盖 pnpm 10.30.3、11.29.1、12.31.0 和 Bun 1.5.0；四项隔离测试通过。pnpm 10 对独立现代配置的行为与 11/12 不同，因此版本候选必须分开展示。Bun 的共享 `.npmrc`、XDG `.npmrc` 和 `.bunfig.toml` 通过本机回环 registry 顺序命中验证。这个探针不等于所有项目层配置都已支持。

复测需本机 `%APPDATA%/npm/node_modules/pnpm` 已有 pnpm 10.30.3，另在隔离目录准备指定的 Windows x64 工具（准备依赖需网络）：

```powershell
npm.cmd install --prefix src-tauri/target/js-check --ignore-scripts --bin-links=false --no-audit --no-fund pnpm@11.29.1 @pnpm/exe.win32-x64@12.31.0 @oven/bun-windows-x64@1.5.0
node --test scripts/js-compat.probe.mjs
```

## 用户级换源预览 · 2026-12-28

[隔离记录与回放](../scripts/pnpm-research/README.md)：pnpm 10.30.3 / npm 10.9.8 共 36 次 registry 读取。合成用户 `.npmrc` 的显式公共声明能同时影响这两个版本；项目、用户文件重定向、环境及 XDG 可使结果不同。默认 pnpm `get` 会尝试委派，不能把它当另一份独立证据。

[实拍](images/impact.png)中的提示由 `src/npmPreview.ts` 按上次扫描的工具、代际、层、保护状态和公共源共同判定，**不按 URL 相同推测共享**。只在用户层有明确声明时区分可能共用、另有独立配置和待核对；独立不代表不受影响。未知层、缺失、冲突或仅有默认推测不承诺生效。修改代理和排除项不复用 registry 结论。镜像的绕行告警不抹掉明确的共享源声明；XDG `.npmrc` 可能与用户路径指向同一文件，按待核对处理。独立文件变化后应重扫；不会联动编辑。没有新增 pnpm/Bun 写入口或下载实验。
