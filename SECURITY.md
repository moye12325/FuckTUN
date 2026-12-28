# 安全反馈（Security）

如果发现凭据或订阅信息泄露、未经确认改写配置、撤销覆盖外部修改，或实验向未授权目标发出请求，请按安全问题处理。**不要公开复现细节**，也不要为了取证再次触发写入或联网。

**[私密提交 / Report privately](https://github.com/moye12325/FuckTUN/security/advisories/new)**

**English:** If “Report a vulnerability” is unavailable, ask only for a private contact channel. Never post security details in a public issue or PR.

## 如何私下报告

1. 登录 GitHub，打开仓库的 [Security 页面](https://github.com/moye12325/FuckTUN/security)。如果能看到 **Report a vulnerability**，请通过该入口私下报告。提交前确认页面是私密报告表单，而非公开 Issue。
2. **看不到入口或无法提交时**，可在[公开 Issues](https://github.com/moye12325/FuckTUN/issues) 仅留言「请维护者提供私密安全反馈渠道」。标题和正文都不要写问题类型、受影响版本、复现步骤或联系方式，不附文件。也可以等待私密入口开放。
3. 等维护者在本仓库确认私密渠道后，再发送最少必要信息。不要把详情补到公开评论、PR、提交记录或外部粘贴站。未确认收件人和可见性时，先保留在本地。

**即使私下报告，也不需要真实配置或脚本。** 请用文字说明应用版本（源码构建请注明提交）、Windows 与相关工具版本、触发功能、预期保护、实际影响和最少的合成复现步骤。用虚构名称代替用户名、路径、内部域名和私有源。不要发送令牌、口令、订阅地址、原始日志、流量记录或未脱敏截图。

若凭据已暴露，请先在签发服务撤销或轮换，再处理公开副本。删除帖子不能使凭据失效。

## 版本与已知注意事项

- 公开的 Windows x64 预览版为 [v0.4.1](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1)。便携包未签名，运行前按[安装说明](README.md#安装)核对 SHA-256；不一致时不要运行。
- **不要在 v0.4.0 上运行 npm 冷安装实验。** 请先升级至 v0.4.1，参见[工作区与跨站请求限制](docs/LAB-V041.md)。无需使用旧版复现问题。
- v0.4.2 为[未发布的源码候选](CHANGELOG.md)，不是公开更新包。报告其他版本的问题时，请注明实际使用的版本，不必附带程序或配置备份。

不涉及安全风险的使用问题请参阅[使用手册](docs/USAGE.md)或[贡献指南](CONTRIBUTING.md)。
