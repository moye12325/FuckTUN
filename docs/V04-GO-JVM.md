# v0.4 E3 · Go 与 JVM 只读适配计划

范围：只读识别用户层声明，区分“获取依赖的位置”和“网络路径线索”。不执行 `go`、Maven、Gradle 或项目脚本来扫描，不自动打开项目、全局配置或自定义配置路径。PATH 探测与证据分开。无远端请求、写入、测速、自动换源或 Clash 规则。已知地址仅匹配静态 HTTPS 目录，其他配置只返回固定提示。

## 验收顺序

1. 使用临时 AppData 和 `GOENV` 跑离线 `go env`，核对文件、进程、`off`、私有范围和 HTTP(S) 代理。再用 Rust 正反例实现 `%APPDATA%/go/env` 识别。`GOPROXY` 支持精确公共单源和 `,direct` / `|direct`；解释不同回退条件。`direct` 表示直接找代码仓库，不是网络直连。未发现声明时不猜工具链默认值。自定义路径、私有例外、认证、复杂链或不确定覆盖隐藏端点。
2. Maven：严格解析 `%USERPROFILE%/.m2/settings.xml` 的简单 `mirrors` 与 `proxies`，区分 `mirrorOf`、显式启用、非代理域列表；不将镜像当作 HTTP 代理。拒绝实体、复杂映射、profile、认证与非公共地址。Gradle：只读 `%USERPROFILE%/.gradle/gradle.properties` 的 `systemProp` HTTP(S) 代理和排除域声明；不从代理推断仓库，不运行 build/settings/init 脚本。重定向、活动 JVM 选项、属性转义和重复键均保守处理。
3. 将只读卡片接入软件源中心，复用静态脱敏证据，不增加写入口。临时桌面环境复测私有标识不显示，已有换源、分流和撤销不改 E3 文件。缺原生工具时明确记录未验证项。

依据：[Go Modules](https://go.dev/ref/mod#environment-variables)、[Go 配置读取](https://go.dev/src/cmd/go/internal/cfg/cfg.go)、[Maven Settings](https://maven.apache.org/settings.html)、[Gradle Networking](https://docs.gradle.org/current/userguide/networking.html)。

## 验收结果 · 2026-12-27

- `python scripts/go-compat.probe.py <go.exe 的路径>`：Windows x64，Go 1.27.5，6 项通过。使用官方 Windows zip（核对官方清单 SHA-256），只在忽略的 `src-tauri/target/e3` 目录准备工具。脚本重定向临时用户目录，禁用自动切换工具链，只调用 `go env`，验证默认用户文件路径、HTTPS_PROXY 与 GOPROXY 独立、GOPRIVATE 派生 GONOPROXY、进程覆盖、GOENV=off 和自定义文件。未做真实模块下载；回退条件为静态说明，不推断首跳。首次探针因缺少工具链目录失败，补齐 `pkg/tool`、`VERSION` 并在临时目录关闭遥测后复测通过。
- Go 卡片只识别 `proxy.golang.org` / `goproxy.cn` 两个根路径以及 `off`、`direct`。进程覆盖只标记当前进程。保护私有路径、认证、额外校验配置、复杂回退链及重定向。GOENV=off 与 GOPROXY=off 不是同一操作。
- Maven 识别单镜像 `central` / `*` 映射到 Central 或阿里云公共目录，单个显式本机代理的启用与排除列表。XML 使用已锁定的 quick-xml，拒绝 DTD、实体、重复项和未支持的节点，不回传 ID 或域列表。Gradle 的严格属性子集接受明确的本机代理主机和端口对、HTTP 排除列表及少量无关布尔项；不把 Gradle 项目仓库说成已识别。其他常见复杂文件也可能显示待核对，这是保守限制。
- Maven、Gradle、Java 未在 PATH 找到；两个 JVM 工具只做合成文件、序列化和桌面验证，未验证原生命令、项目、系统层合并和网络路径。界面示例见[隔离桌面截图](images/go-jvm.png)。
