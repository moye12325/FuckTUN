# uv 默认索引 · Windows x64 离线证据（2026-12-31）

## 复测

仅在工作树根运行，`portable/m4tmp` 为已存在的本地普通目录。当前机器的 WinGet 链接先解析为受信任的本机程序；不向脚本传用户配置、URL 或其他参数。

```powershell
$env:TEMP = $env:TMP = (Resolve-Path portable/m4tmp).Path
$env:PATH = 'C:\msys64\mingw64\bin;' + $env:PATH
node --check scripts/uv-offline.mjs
node scripts/uv-offline.mjs (Get-Item -LiteralPath (Get-Command uv.exe -CommandType Application).Source).Target
cargo test -j1 --locked --offline --manifest-path src-tauri/Cargo.toml --config 'profile.test.package.fucktun.codegen-units=64' sources::python
```

- uv **0.12.8**，SHA-256 `69a60e42e824019a3e97577670e58f76652ed98f0b16f75ec46981012459929e`。版本、摘要不符或 stderr 非空即失败。空工作目录，环境白名单，隔离 HOME、USERPROFILE、APPDATA、LOCALAPPDATA、PROGRAMDATA、XDG、临时及缓存目录。隐藏窗口、无 shell、关闭 stdin、限时限输出，仅打印固定结果，清理本次文件及空目录。
- `--offline --no-cache --no-python-downloads`，版本加 `--no-config`，实验只传合成 `--config-file` 和 `pip install --show-settings --dry-run sample`。**4 个正例通过**：无名 LF、`main` CRLF 带注释及无末尾换行，分别传 PyPI、清华镜像；目标出现一次且对应唯一 `default: true`，配置字节未变。**2 个反例通过**：去掉 default 后为 false；加 `UV_DEFAULT_INDEX` 同时出现两个地址，不能判断优先级。
- Rust 红测 3 项失败后，过滤测试 **12/12 通过**（含相邻 `python_tests`）。默认测试程序被占用，命令行仅为本包改测试代码生成单元数以隔离产物。覆盖双向逐字节替换、重复 URL 注释、二次读取、私服/凭据、多源、覆盖、系统层、硬链接与目录联接。未测统一写入、并发发布、撤销、真实目录发现、实际下载或出站；离线选项不是 OS 级断网证明。

## 原生接入边界

`sources::python::preview_uv()` 返回 `(PathBuf, String, sources::Plan)` 或固定中文错误。路径固定为进程 `%APPDATA%/uv/uv.toml`，拒绝工具、代理、活动环境等风险键与系统层冲突；不创建文件，不执行 CLI。仅允许替换前后均 ≤1024 字节的单一 `[[index]]`，按顺序为可选 `name = "main"`、双引号精确公共 URL、`default = true`。保留注释、空白和原换行；混合换行、旧字段、转义地址等只读。

`key = "public-source"`，只展示内置 `from` / `to`。路径、原文和 `after` 仅留原生侧。确认时重新预览并核对路径、快照与计划；写入及撤销仍须统一保护路径、检查外部变更并回读。仅证明文件声明，未核实项目、Windows 已知文件夹映射、实际使用的 uv 版本或命令覆盖。不能满足发布保护时保持只读。

## 统一写入集成（T11）

`cargo test -j1 --locked --offline --manifest-path src-tauri/Cargo.toml config::tests::active_env_scan` 先因缺少 uv 分支失败，接入后 3 个隔离子环境通过。普通环境验证原文和路径仅留在原生快照、预览固定公共地址、修改注释使原预览失效、写入和撤销前再次拒绝外部变更、写入后新增硬链接拒撤销，移除链接后字节级恢复。活动 Conda/虚拟环境与自定义输入拒写。复用现有临时文件替换机制，最后一次核对至替换之间不是内核级条件写入，不宣称消除所有竞态。未执行真实用户写入、自动发现验证或安装下载。
