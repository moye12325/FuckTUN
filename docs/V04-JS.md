# v0.4 E1 · JS 工具源识别

目标：在软件源中心解释 pnpm / Bun 为什么可能与 npm 不同。只读优先，不增加第二个 `.npmrc` 写入者，不用 npm 的测速结果代表 pnpm 或 Bun。

1. 用空项目、临时 HOME / AppData 运行隔离探针。pnpm 检查 `config get registry`，Bun 只查询本地模拟 registry。记录确切版本和命令；不把结果推断为所有版本的安装行为。
2. 同一次扫描复用 npm 文件快照，另查 pnpm 的 rc、auth.ini、config.yaml 和 Bun 用户 `.bunfig.toml`、XDG `.npmrc`。显示版本候选，不运行任何 shim，不自动读项目文件。存在自定义位置或无法读取时显示待核对。
3. 仅展示内置 HTTPS 目录的精确匹配。多源、作用域、认证、冲突、环境重定向均保守处理，不把文件内容、私服地址或解析错误传给前端。缺失文件不等于使用官方源。
4. 合成测试先覆盖共享与独立来源、冲突、敏感数据、环境及缺失文件；再做隔离桌面验收。后续再规划原生写入、代理键优先级及工具专属测速。

参考：[pnpm 配置](https://pnpm.io/configuring)、[pnpm config](https://pnpm.io/cli/config)、[Bun npmrc](https://bun.com/docs/pm/npmrc)、[bunfig](https://bun.com/docs/runtime/bunfig)。本轮不跟随任意用户指定的配置路径。
