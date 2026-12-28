# v0.4 / E2 · Python 安装源（只读）

## 交付约束

1. 拆开 uv、PDM、Poetry 与 pip。只认文件中的安装源声明，不把用户层候选说成有效配置，不执行项目脚本，不联动 pip 换源。先做隔离探针与 Rust 反例，再接入界面、验收并更新交接页。
2. uv：检查 `%APPDATA%/uv/uv.toml`，仅接受单个显式 `default=true` 的 `[[index]]` 或独立的旧式 `index-url`。不把额外索引、`[pip]` 局部配置当全局默认。PDM：检查 `%LOCALAPPDATA%/pdm/pdm/config.toml`，仅接受 `[pypi] url`。两个工具有同相对路径的 ProgramData 文件时不猜合并结果。
3. Poetry：`%APPDATA%/pypoetry/config.toml` 的 `repositories` 是发布配置；只提示其存在，不显示仓库名和地址，不读取 `auth.toml`。安装源应核对项目 `pyproject.toml` 的 `[[tool.poetry.source]]`，本阶段不扫描项目。
4. 文件不明、多源、认证、工具环境覆盖、目录重定向或活动环境均保守处理。只将内置公共 HTTPS 常量传给界面。用假私服和错误 TOML 验证脱敏；临时用户桌面测试确认 pip 换源与撤销不改其他文件。

参考：[uv 配置层级](https://docs.astral.sh/uv/concepts/configuration-files/)、[uv 索引](https://docs.astral.sh/uv/concepts/indexes/)、[PDM 配置](https://pdm-project.org/en/latest/usage/config/)、[Poetry 仓库](https://python-poetry.org/docs/repositories/)。

## 隔离复测 · 2026-12-27

Windows x64、Python 3.12.10、uv 0.12.8，使用独立的空 `src-tauri/target/python-check` 目录。准备依赖需要网络，不会安装到系统 Python；复测本身只检查配置，不执行包安装。探针固定 platformdirs 版本，重定向已知文件夹到临时目录，以免只设置 APPDATA 时误读真实目录。

```powershell
uv --no-config --no-python-downloads pip install --only-binary :all: --python (Get-Command python.exe).Source --target src-tauri/target/python-check pdm==2.30.0 poetry==2.5.3 platformdirs==4.16.0
python scripts/python-compat.probe.py -v
```

- uv：显式临时 `--config-file` 和 `pip install --show-settings`，离线模式下能看到新旧两种索引声明。`PIP_INDEX_URL` 未进入该结果；添加 `UV_DEFAULT_INDEX` 后输出中出现两个地址，不据此断言请求顺序。
- PDM 2.30.0：`config pypi.url` 读出用户文件声明；`PDM_PYPI_URL` 可覆盖它。Poetry 2.5.3：`config repositories.upload` 能看到模拟发布仓库，但 `source show` 未列出安装源，直到增加项目源声明。
- 以上不验证真实下载、安装顺序或出站。当前遇到活动环境、工具专属环境变量或系统层文件只提示核对，未还原项目与终端的完整优先级。

## uv 单一默认索引 · 2026-12-28

[隔离研究](../scripts/uv-research/README.md)在 Windows x64 用固定指纹 uv 0.12.8、显式临时配置和离线设置查询，验证 PyPI 与清华镜像双向往返及逐字节恢复。`UV_DEFAULT_INDEX` 可使两个地址同时出现，不能推断优先级。研究中的写入、回读和撤销仅针对合成临时文件，不编入应用。

软件源中心只给单一 `[[index]]`、`default=true`、标准 PyPI / 清华镜像地址、无名称或名称为 `main` 的窄子集增加“用户级单一默认索引”提示。产品按解析后的 TOML 语义识别，允许换序、引号变化和注释等；比研究夹具的严格字节格式更宽，不能用作写入资格。旧字段、缺尾斜杠不提升证据；系统层、活动环境、工具环境覆盖等仍需复核。显示的是文件声明，不是执行 CLI 的结果。生产写入还需验证文件身份、并发发布及撤销期间的替换，故不开放 uv 写入、代理或下载对照。
