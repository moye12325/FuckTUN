<h1 align="center">
  <img src="src-tauri/icons/icon.png" alt="" width="48" height="48" align="absmiddle">
  FuckTUN
</h1>

<p align="center">
  <strong>Proxy and registry manager for Windows developer tools</strong><br>
  Set a proxy just for GitHub, or check if your npm mirror is faster without one.<br>
  No TUN required. No changes to the Windows system proxy.
</p>

<p align="center">
  <a href="https://github.com/moye12325/FuckTUN/releases/tag/v0.6.0"><img alt="Release v0.6.0" src="https://img.shields.io/badge/release-v0.6.0-befa65"></a>
  <a href="https://github.com/moye12325/FuckTUN/actions/workflows/windows.yml"><img alt="Windows CI" src="https://github.com/moye12325/FuckTUN/actions/workflows/windows.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <strong>English</strong>
</p>

<p align="center">
  <a href="#installation"><strong>Download &amp; install · Windows x64</strong></a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="https://moye12325.github.io/FuckTUN/en.html">Website</a> ·
  <a href="docs/TERMINAL-QUICKSTART.en.md">User guide</a> ·
  <a href="docs/ROADMAP.md">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <img src="docs/images/home-v0.6.0.png" width="100%" alt="Tool settings on Home">
</p>

v0.6.0 · Synthetic example · [Preview scope](docs/images/preview-v0.6.0.png) · [Check the result](docs/images/result-v0.6.0.png) · [Older v0.4.1 demo](docs/images/demo.gif)

> **Testing feat/terminal-hub?** See the [v0.7 preview quick start](docs/PREVIEW-07.md#english) and [offline acceptance report](docs/PREVIEW-07-ACCEPTANCE.md). This branch removes whole-terminal proxy launches and adds port checks, an optional single recovery point, one-site checks and download confirmation. Screenshots, release downloads and features below refer to v0.6.0.

## Features

- **Guided per-host Git rules.** Use the home-page guide to set a proxy for `github.com` without changing GitLab, other HTTPS hosts, or SSH remotes.
- **Read-only project diagnostics (first slice).** Manually select a trusted local folder to compare local vs. global npm declarations and ordinary Git working-tree proxy settings without running project commands or writing project files.
- **Independent registry and proxy settings.** Edit npm’s `noproxy` without switching registries, or change the registry without touching proxy settings, with shared pnpm/Bun impact hints.
- **Verification & safe undo.** Byte-for-byte readback after writes and undo, optional offline Git/npm replay, preview-before-write conflict guards, and close confirmation while session undo backups are active.
- **Real workloads & opt-in history.** Compare direct and proxied runs against the same repository or package, with optional local 3-round summary history (off by default). Simulate a Claude Code upgrade in a temporary directory without updating your CLI.
- **Tool scope, not the whole machine.** Preview shared readers. No Clash rule writes or Agent injection. In v0.6.0, a temporary terminal requires explicit permission for the window and its children.

## Installation

**Windows x64** · Portable · Requires WebView2 Runtime · No administrator privileges needed

[Download v0.6.0 ZIP][zip] · [SHA-256 checksum][checksum] · [Release notes][release] · [All releases][releases]

The portable build is unsigned. Save both files in the same directory, then open PowerShell there:

```powershell
$zip = 'FuckTUN-v0.6.0-windows-x64.zip'
$expected = ((Get-Content "$zip.sha256" -Raw).Trim() -split '\s+')[0]
(Get-FileHash $zip -Algorithm SHA256).Hash -eq $expected
```

Continue only if the result is `True`. Extract the entire ZIP. In the `v0.6.0` folder, launch `FuckTUN.exe` with `WebView2Loader.dll` beside it.

> [!WARNING]
> Upgrade from v0.4.0 to v0.6.0 (or v0.4.1+) before running npm cold installs. The older version has insufficient safeguards for temporary workspaces and cross-site downloads.

## Quick start

**v0.6.0** includes a sidebar language selector for Simplified Chinese and English navigation and core workflows. Some native diagnostics and results are still in Chinese.

FuckTUN does not provide a proxy server. To use a proxy, start a local HTTP proxy or use the mixed port in Clash Verge Rev.

### Set a Git proxy for GitHub only

1. Make sure Git for Windows is on `PATH`. Open **Home** to inspect current user-level GitHub/GitLab declarations and start the GitHub proxy guide (or edit individual hosts under **Proxy rules → Git HTTPS**).
2. Choose **Use local proxy**, verify the local port, and click **Preview changes** to compare old and new lines.
3. Review the diff and choose **Allow this scope → Apply and check** (or cancel). After saving, optionally replay Git settings offline or open **Project diagnostics**.

Leave other hosts untouched to preserve their settings. **继承** (inherit) removes the host override, so a default proxy may still apply. **直连** (direct) sets an empty Git proxy for that host.

> [!IMPORTANT]
> **变更记录** (change history) lets you undo the last 20 writes in reverse order during the current session. Closing the app clears undo history but keeps your edits. Back up important files first.

### Compare routes without switching npm registries

Under **软件源中心 → npm**, choose **保持当前源测速** (test the current registry). In **网络实验室** (Network Lab), select a task and click **开始对照测速** (start comparison). This shortcut requires an explicitly configured, supported public registry with no authentication or conflicting overrides.

If npmmirror is faster without the proxy, preview adding `registry.npmmirror.com` to `noproxy` while keeping your existing exclusions and `registry`.

> [Development branch lab guide](docs/LAB-GUIDE.md#english-quick-start) · The preview adds Git HEAD checks, another Node/npm pair, pnpm / uv / Cargo metadata checks, read-only retry suggestions, SVG export and manually labeled trends. Metadata checks do not measure installation. The table below describes the published release.

v0.6.0 npm experiments require Node.js `22.22.3` and npm `10.9.8` and may download hundreds of MB. A single run is indicative only. Timeouts or mismatched artifacts preclude ranking. Neither settings nor timings prove which outbound route Clash used. [Methodology](docs/BENCHMARK.md) · [Limitations](docs/LAB-V041.md)

### Does a proxy always help?

In run B, the official npm registry took **41.567 s direct vs. 10.817 s with a local proxy**. On npmmirror the proxy added 1.119 s. In run A the official registry timed out through the proxy.

![Claude Code cold installs: two independent rounds, including the 120-second timeout](docs/images/npm-en.svg)

A and B are separate single rounds, B from v0.3.0 release testing. These are cold installs, not upgrades or a comparison of FuckTUN on vs. off. The labels describe requested settings, not verified routing. [Measurements and limitations](docs/BENCHMARK.md)

## Supported tools

v0.6.0 inspects user-level configuration for **18** tools, edits user settings for **7**, and offers built-in experiments for **4**, plus read-only project diagnostics for standalone npm projects and ordinary Git working trees.

| Tool | Editable user settings | Network Lab |
| --- | --- | --- |
| Git | Per-host HTTPS proxy | GitHub / GitLab shallow clone |
| npm | Proxies, exclusions and public default registry | Claude Code, Codex and Gemini CLI cold installs; simulated Claude Code upgrade |
| pip | Proxy and a single global index | NumPy wheel download |
| Conda | Proxies and a single `pkgs/main` channel | Index download, no dependency solving |
| uv | Existing single public default index | — |
| Cargo | HTTP proxy | — |
| Yarn 2+ | HTTP / HTTPS proxies | — |

**Read-only:** pnpm, Bun, PDM, Poetry, Go, Maven, Gradle, NuGet, .NET CLI, Mamba and Micromamba. The settings detected vary by tool.

Project settings, environment variables and flags can override these declarations. [Troubleshooting](docs/TERMINAL-QUICKSTART.en.md) · [Wiki](https://github.com/moye12325/FuckTUN/wiki)

## Build and development

FuckTUN uses Tauri 2, Rust, React and TypeScript. In addition to the runtime requirements, install Git for Windows, Node.js (CI uses `22.22.3`), npm, stable Rust and the Windows C++ build tools.

Build the release tag rather than the default branch.

```powershell
git clone --branch v0.6.0 https://github.com/moye12325/FuckTUN.git
cd FuckTUN
npm.cmd ci
npm.cmd run tauri dev
```

To build the portable executable:

```powershell
npm.cmd run build
cargo build --locked --release --manifest-path src-tauri/Cargo.toml
```

Look in `src-tauri/target/release/` for the output. Development builds can read your real settings. Test writes in an isolated environment.

## Contributing

[Report a bug][bug], [suggest a feature][issues] or open a pull request. See the [contributing guide](CONTRIBUTING.md) for setup, tests and submission guidelines.

Use minimal, synthetic examples. Never post full configurations, tokens, subscription URLs, internal hostnames or personal paths.

[Good first issues][first] · [Contributors][people] · [Changelog](CHANGELOG.md) · [Report a security issue privately](SECURITY.md)

## License

Released under the [MIT License](LICENSE).

## Author’s Statement

I explicitly oppose the use of this project’s code by Anthropic (the company behind Claude), its affiliates, suppliers, downstream businesses, partners, and research institutions. I welcome Google, OpenAI, and other developers to use this project.

**The inability to prevent something does not imply endorsement.**

This is my personal position. It does not add any conditions to the MIT License. [Read the full statement →](AUTHOR-STATEMENT.md#english)

[first]: https://github.com/moye12325/FuckTUN/issues?q=is%3Aopen+is%3Aissue+label%3A%22good+first+issue%22
[people]: https://github.com/moye12325/FuckTUN/graphs/contributors
[zip]: https://github.com/moye12325/FuckTUN/releases/download/v0.6.0/FuckTUN-v0.6.0-windows-x64.zip
[checksum]: https://github.com/moye12325/FuckTUN/releases/download/v0.6.0/FuckTUN-v0.6.0-windows-x64.zip.sha256
[release]: https://github.com/moye12325/FuckTUN/releases/tag/v0.6.0
[releases]: https://github.com/moye12325/FuckTUN/releases
[bug]: https://github.com/moye12325/FuckTUN/issues/new?template=bug.md
[issues]: https://github.com/moye12325/FuckTUN/issues
