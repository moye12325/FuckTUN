# v0.4 E4a · NuGet 与 .NET CLI 共享用户配置（只读）

## 实施方案 · 2026-12-28

1. 核对 Microsoft Learn 与 NuGet.Client 实现：Windows 用户主文件、附加目录、层级合并、清空与禁用、包源映射、认证和代理。只把用户文件当作声明，不推断项目还原结果。
2. `scripts/dotnet-compat.probe.py`：在临时用户目录和空工作目录中，仅用离线查询及合成文件。隔离环境、缓存、首次运行行为，避免隐式读取真实配置。若无法保证隔离，缩小探针范围并记录未测部分。
3. `src-tauri/src/sources/dotnet/tests.rs`：先测两行只读、精确公共端点、共享层冲突、私有与异常 XML、目录链接、代理线索及序列化脱敏，确认空桩失败。测试注入临时根目录，不改进程环境。
4. `src-tauri/src/sources/dotnet.rs` 和子模块：一次读取生成 `nuget` 与 `dotnet`；固定本地路径，限制文件，严格 XML 子集，额外层或歧义拒判。仅输出静态文案和目录常量，不执行 CLI、不联网、不写入。只按名称判断环境风险。
5. 仅格式化上述 Rust 文件，运行 `cargo test --offline --locked --manifest-path src-tauri/Cargo.toml sources::dotnet`。记录 CLI 版本、验证边界及隔离 UI 夹具。UI、桌面回归、交接及提交由集成人负责。

## 官方依据与判断边界

- [NuGet 配置层级](https://learn.microsoft.com/nuget/consume-packages/configuring-nuget-behavior)与 [NuGet.Config 参考](https://learn.microsoft.com/nuget/reference/nuget-config-file)：Windows 主文件为 `%APPDATA%\NuGet\NuGet.Config`，NuGet 5.7 起可加载 `%APPDATA%\NuGet\config\*.Config`。机器、用户、目录链等设置可能合并；`clear` 只清空所在集合的继承项。两张卡共用一次用户文件读取，不代表两次独立验证。
- [包源映射](https://learn.microsoft.com/nuget/consume-packages/package-source-mapping)按包 ID 限定适用源。[认证来源](https://learn.microsoft.com/nuget/consume-packages/consuming-packages-authenticated-feeds)还可能包括 `NuGetPackageSourceCredentials_*` 和凭据提供程序。[环境变量](https://learn.microsoft.com/nuget/reference/cli-reference/cli-ref-environment-variables)与 [MSBuild 还原属性](https://learn.microsoft.com/nuget/reference/msbuild-targets#restore-properties)也可能改变上下文。风险名称匹配是保守保护，不断言每一项都会被当前版本消费。
- [list source](https://learn.microsoft.com/dotnet/core/tools/dotnet-nuget-list-source) 指定 `--configfile` 时只用指定配置；列为启用不等于可匿名访问、匹配所有包或已通过代理。扫描本身不执行任何命令。

## 实现与局限

- 仅 Windows 本地固定磁盘，逐级检查 `%APPDATA%`、`NuGet`、`config` 和主文件，拒绝 UNC、非固定盘、父目录跳转、重解析点及异常文件。只读句柄限制主文件为 256 KiB 以内的 UTF-8（可带 BOM）。附加目录非空即暂停，不读附加文件、不返回文件名；无关文件也可能触发保守保护。不是多文件事务快照。
- 仅认单条字面量 `https://api.nuget.org/v3/index.json`，不做 URL 归一化；`protocolVersion` 只能省略或为 `3`。简单键名、单个前置 `<clear/>`、常见 XML 声明和注释可识别。仅清空或未声明不猜默认地址。`disabledPackageSources`（包括显式 false）、`packageSourceMapping`、凭据段、多个源、非标准地址、附加层、复杂格式、实体、异常 XML 和风险环境名均隐藏地址并 `.pending()`。无用户文件不标复核。
- 仅将简单 `http_proxy`（`http://127.0.0.1:端口`）、`no_proxy` 和常见代理环境变量记作线索。环境只按名称判断；不输出键名、包名或模式、代理值、原文、路径或错误细节。两行均不可切换或绕过。不验证系统、项目、命令行覆盖、凭据插件、实际还原或网络路径。

## 隔离复测 · 2026-12-28

```powershell
python scripts/dotnet-compat.probe.py 'C:\Program Files\dotnet\sdk\10.0.405'
$env:PATH="C:\msys64\mingw64\bin;$env:PATH"
rustfmt --edition 2021 --check src-tauri/src/sources/dotnet.rs
cargo test --offline --locked --manifest-path src-tauri/Cargo.toml sources::dotnet
```

- Windows x64，.NET SDK 10.0.405。探针以空工作目录、白名单环境、临时 HOME、AppData、ProgramData、ProgramFiles 和缓存运行 `dotnet.exe exec <SDK>\NuGet.CommandLine.XPlat.dll list source --format Short --configfile <临时文件>`。首次缺少 ProgramFiles 变量导致默认值初始化失败，改为临时目录后通过 **9 项**：主文件与附加文件分别显式读取、清空再添加、仅清空、禁用、映射、合成凭据、代理、截断 XML。禁用显示 D，仅清空无行，映射/凭据/代理仍可显示 E，截断返回 1。仅用 `.invalid` 合成地址，不打印命令输出，不执行项目或下载包。未在 PATH 发现独立 `nuget.exe`；未实测默认目录发现、层级合并、`dotnet restore` 或 IDE。
- Rust 空桩红灯 11 项，补充还原参数及密钥环境名称时单项红灯，最终 **11 通过、0 失败**。包含临时目录联接、文件边界、配置反例和两行序列化脱敏。仅格式化本模块，未运行桌面冒烟或全量回归。

## UI 夹具（仅在隔离环境使用）

临时 `%APPDATA%\NuGet\NuGet.Config`，无附加文件、相关凭据/插件/还原或代理环境变量：

```xml
<configuration>
  <packageSources><clear/><add key="ftprivate" value="https://api.nuget.org/v3/index.json" protocolVersion="3"/></packageSources>
  <config><add key="http_proxy" value="http://127.0.0.1:7897"/><add key="no_proxy" value="ftprivate.invalid"/></config>
</configuration>
```

`nuget` / `dotnet` 用途分别为 `共享包源` / `还原包源`。两行均为 `共享用户 NuGet.Config`，端点为上述公共常量，`review=false`。说明：`用户文件先清空继承的包源，再声明此源。未核对项目和命令行覆盖。` 路径：`共享文件声明了本机代理及排除列表，未验证出站。`

在 `</configuration>` 前插入 `<packageSourceMapping><packageSource key="ftprivate"><package pattern="ftprivate.*"/></packageSource></packageSourceMapping>`，预期两行 `review=true`、地址及原代理线索消失，显示 `含包源映射，请按项目依赖核对适用范围。` 正反例都不得显示 `ftprivate`、代理地址或排除域。

集成追测：无主文件但存在还原覆盖或凭据插件时，也须隐藏地址并标为需复核。该反例先失败后通过，模块合计 12 项。
