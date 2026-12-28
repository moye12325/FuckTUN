# uv 0.12.8 离线研究夹具（Windows x64）

只复现实验：用合成 `uv.toml` 校验两个公共默认索引的声明、临时文件变更和撤销。不接入应用、不接收真实配置路径或 URL，无下载、安装、联网或发布模式。不要以管理员身份运行，不要在真实用户目录、工作项目或共享目录内做临时实验。

## 运行

脚本从自己的目录定位 Rust 源码，调用者的当前目录不参与工具或配置发现。不依赖 Git、Cargo、包管理器、产品构建脚本或网络。

需要 PowerShell 7.4+、受信任的真实 Windows GNU `rustc.exe`（非 rustup 代理）、配套 MinGW `gcc.exe`、相同工具链已有的 `libtempfile-*.rlib` 和同目录的传递依赖，以及下述精确 `uv.exe`。缺一即停止，不自动获取。调用者负责预先审核编译器、链接器、依赖和本目录源码；它们不是由 uv 指纹担保的。

在仓库根目录运行下面的命令。先将 `$scratch`、`$uvExe`、`$rustcExe`、`$gccExe`、`$rlib` 设为自己审核过的**本地绝对路径**，不要把赋值或终端历史加入仓库。`$scratch` 必须是事先创建、独占的空白临时父目录；不是系统临时根目录。使用标准盘符、反斜杠，无末尾分隔符、分号、重解析点、UNC 或映射盘。六个参数必须全部显式传入。

```powershell
$repo = (Resolve-Path -LiteralPath .).Path
pwsh -NoProfile -NonInteractive -File .\scripts\uv-research\run.ps1 `
  -RepoRoot $repo -ScratchParent $scratch -Uv $uvExe `
  -Rustc $rustcExe -Gcc $gccExe -TempfileRlib $rlib
```

正常只输出 `PASS`，退出码 0；错误只输出 `FAIL` 和固定阶段（inputs、uv-pin、change-pin、workspace、compile、suite、cleanup），退出码 1。不提供详细日志开关。不要单独运行测试二进制或公开临时产物，二进制可内嵌编译路径。清理失败时停止，手工检查本次私有临时目录，不要打包或递归清空上级目录。

## 固定证据和运行边界

- `uv.exe` SHA-256：`69A60E42E824019A3E97577670E58F76652ED98F0B16F75EC46981012459929E`。运行期间保留只读共享句柄；先核对摘要，再用 `--no-config --version` 检查 0.12.8。其它构建即使报告相同版本也不放行。
- 只从 `src-tauri/src/config.rs` 提取 `f935ea700a353be37bd7f9cfc8498cc6e4cb8cd8` 的两个片段：从 `pub fn read(path: &Path)` 至 `fn safe_proxy(` 之前，以及从 `pub struct Change {` 至随后的 `#[derive(Serialize, Clone)]` 之前。依次拼接，CRLF 转 LF，按 UTF-8 计算 SHA-256：`6F22F6A6A2E386A5FADE06542FCBEE3FC236CEB12887ECCE0C86519DC74790A8`。包括 `validate`、`matches`、`write`；校验片段内容而非分支名或整个仓库。漂移时需重新审查，不提供绕过参数。
- 只在空父目录下新建随机子目录，写入已核验的 `change.rs`，以 `rustc --test` 编译。正常退出仅删除本次已知文件及空子目录。编译器和测试进程均清空继承环境，限定 PATH、配置和临时目录，超时 135 秒，双流分别限 8192 字符，拒绝 stderr；测试需 14 项全通过、无忽略，且包含真实 CLI、运行环境和 Change 校验用例。测试后端在文件 I/O 前核对完整环境、工作目录及执行文件位置，所有写入指向新建的合成夹具。
- 每次 uv 子进程再次清空环境、关闭 stdin，隔离用户、系统、缓存和工具目录。固定 `--offline --no-cache --no-python-downloads`；除版本外只传合成 `--config-file` 和 `pip install --show-settings --dry-run sample`，读取设置后早退。每次限 12 秒、每条流最多 65536 字节，stderr 非空、超长或失败均拒绝。原始输出只在内存中判断，不写日志、不转发。没有公开请求或安装步骤；这些运行约束不是 OS 级网络隔离证明。
- 仅允许无名或 `main` 的单个 `[[index]]`，固定字面量、字段顺序和 `default = true`，在 PyPI 与 TUNA 两个公共常量间替换 URL，其他字节不变。拒绝额外层、环境或代理风险、证据不足、过期令牌和撤销冲突。实验使用模拟文件标识、代次和故障注入；默认后端只读。未证明真实配置发现、项目优先级、实际生效、代理首跳、跨进程原子性、ACL 或真实用户目录的安全发布。不得作为产品写入适配器或用户授权。
