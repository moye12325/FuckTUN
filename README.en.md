<p align="center">
  <img src="src-tauri/icons/icon.png" width="72" height="72" alt="FuckTUN">
</p>
<h1 align="center">FuckTUN</h1>
<p align="center"><strong>Proxy your tools, not your entire machine.</strong></p>
<p align="center">
  <a href="https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1"><strong>Download v0.4.1 · Windows x64 preview</strong></a> ·
  <a href="README.md">简体中文</a> ·
  <a href="https://github.com/moye12325/FuckTUN/actions/workflows/windows.yml">Windows CI</a> ·
  <a href="LICENSE">MIT</a>
</p>

Want to use a local proxy for GitHub, keep GitLab off that proxy, and find out whether your npm mirror is faster without it?

FuckTUN is a portable Windows app for inspecting and editing developer tools’ own proxy settings. It does not require TUN, change the Windows system proxy, or run a background proxy. **The desktop UI is currently in Simplified Chinese.**

![Git HTTPS settings: GitHub uses the local proxy, GitLab disables the Git proxy, and Gitee inherits the default](docs/images/git-routing.png)

*Example from an earlier build, not a set of default rules. Disabling the Git proxy does not prove which route a connection took.*

## Quick start

1. Download the ZIP and `.sha256` file from the [v0.4.1 release](https://github.com/moye12325/FuckTUN/releases/tag/v0.4.1). The preview is unsigned. In PowerShell, compare `Get-FileHash .\FuckTUN-v0.4.1-windows-x64.zip` with the published SHA-256.
2. Extract the whole archive and launch `FuckTUN.exe` alongside `WebView2Loader.dll`. You need the WebView2 Runtime, but no administrator privileges. For Git features, install Git for Windows on `PATH`. Use an existing local HTTP proxy or the mixed port detected from Clash Verge Rev.
3. Start with **配置检查** (configuration check). Under **代理规则 → Git HTTPS**, select `github.com` and **使用本地代理** (use local proxy). Inspect the proposed change, then cancel or confirm. These rules do not affect SSH remotes.

**Closing the app does not revert edits.** You can undo the last 20 writes in reverse order under **变更记录** during the same session only. Back up important files first. If you're on v0.4.0, upgrade to v0.4.1 before running an npm cold install experiment due to isolation and redirect limitations in the older build.

## What can I change or measure?

| Tool | User configuration | Network Lab |
| --- | --- | --- |
| Git | Proxy per HTTPS host | Shallow clone from GitHub or GitLab |
| npm | Proxies, exclusions and public default registry | Cold installs of Claude Code, Codex or Gemini CLI; isolated Claude Code upgrade simulation |
| pip | Proxy and a single global index | NumPy wheel download |
| Conda | Proxies and a single `pkgs/main` channel | Index download, not a dependency solve |
| Cargo, Yarn 2+ | Proxy only | — |
| pnpm, Bun, uv, PDM, Poetry, Go, Maven, Gradle, NuGet, .NET CLI, Mamba, Micromamba | Read-only hints, varying by tool | — |

For a one-off command, **临时终端** opens a new PowerShell session with proxy environment variables. This only affects the new process and its children, and only if the tool honors those variables.

### Test a route without changing the registry

Under **软件源中心 → npm**, choose **保持当前源测速** to compare direct and local proxy settings against the same supported public registry. For npmmirror, you can separately preview adding the mirror to `noproxy` without switching registries or deleting existing exclusions.

- npm experiments require Node.js `22.22.3` with npm `10.9.8`. Private, authenticated or ambiguous registries are not eligible. Downloads are opt-in and may use hundreds of MB. The upgrade simulation never updates your installed CLI.
- A timeout is not a completion time. [One public trial](docs/LAB-V041.md) produced no winner. Configuration, timing and actual Clash egress are different kinds of evidence. Project settings, environment variables or CLI flags may override user settings.

## What's next?

The [v0.4.2 candidate](docs/overnight/2026-12-28/MORNING-REPORT.md) is on `main`, **not in the v0.4.1 download**. It adds limited offline Git/npm configuration checks, npm registry impact hints for pnpm/Bun, uv index hints and opt-in local benchmark history. Next up: read-only project comparisons, then a manual health check.

[User guide](docs/USAGE.md) · [Roadmap](docs/ROADMAP.md) · [Contributing](CONTRIBUTING.md) (in Chinese) · [Report a bug](https://github.com/moye12325/FuckTUN/issues/new?template=bug.md)

Use synthetic examples. Never post full configuration files, tokens, subscription URLs or internal hostnames.
