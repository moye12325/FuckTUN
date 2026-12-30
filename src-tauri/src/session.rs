use crate::Result;
use std::{env, os::windows::process::CommandExt, path::PathBuf, process::Command};

// Discovery is read-only: never execute tool shims merely to populate the grid.
pub fn find(name: &str) -> Option<PathBuf> {
    env::split_paths(&env::var_os("PATH")?)
        .filter(|p| p.is_absolute())
        .map(|dir| dir.join(name))
        .find(|p| {
            p.is_file()
                && !p
                    .to_string_lossy()
                    .to_ascii_lowercase()
                    .contains("\\microsoft\\windowsapps\\")
        })
}
pub fn installed() -> Vec<&'static str> {
    [
        "git",
        "npm",
        "node",
        "python",
        "pip",
        "conda",
        "cargo",
        "uv",
        "poetry",
        "pdm",
        "pipx",
        "mamba",
        "micromamba",
        "pnpm",
        "yarn",
        "bun",
        "deno",
        "go",
        "mvn",
        "gradle",
        "dotnet",
        "nuget",
        "composer",
        "curl",
        "wget",
        "gh",
        "rustup",
        "flutter",
        "dart",
        "gem",
        "bundle",
        "claude",
        "codex",
        "gemini",
    ]
    .into_iter()
    .filter(|name| {
        ["exe", "cmd", "bat", "ps1"]
            .iter()
            .any(|ext| find(&format!("{name}.{ext}")).is_some())
    })
    .collect()
}
fn configure(c: &mut Command, request: &str) -> Result<()> {
    let cfg = crate::shell::parse_shell_value(request)?;
    let port = cfg.port;
    let hosts: Vec<_> = cfg.no_proxy.iter().map(String::as_str).collect();
    let additions = crate::shell::normalize_no_proxy(&hosts)?;
    let p = format!("http://127.0.0.1:{port}");
    for k in ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"] {
        c.env(k, &p);
    }
    // Preserve native-only inherited entries verbatim, including tool-specific syntax.
    let mut list = env::var_os("NO_PROXY").unwrap_or_default();
    if !list.is_empty() {
        list.push(",");
    }
    list.push(additions);
    c.env("NO_PROXY", list);
    Ok(())
}
#[tauri::command]
pub fn terminal(request: String) -> Result<()> {
    let exe = PathBuf::from(env::var_os("SystemRoot").ok_or("未找到系统目录")?)
        .join("System32/WindowsPowerShell/v1.0/powershell.exe");
    let mut c = Command::new(exe);
    configure(&mut c, &request)?;
    c.creation_flags(0x00000010).current_dir(env::var_os("USERPROFILE").ok_or("用户目录不可用")?).args(["-NoLogo","-NoProfile","-NoExit","-Command","$Host.UI.RawUI.WindowTitle='FuckTUN | Proxy session'; Write-Host 'FuckTUN  /  HTTP(S) proxy:' $env:HTTPS_PROXY -ForegroundColor Green"]).spawn().map_err(|_|"无法启动 Windows PowerShell")?;
    Ok(())
}
#[test]
fn scoped() {
    let mut c = Command::new("unused");
    let old = env::var_os("HTTPS_PROXY");
    assert!(configure(&mut c, "0").is_err());
    assert!(configure(&mut c, "7897|abc;bad").is_err());
    assert!(configure(&mut c, "7897|private.invalid").is_err());
    configure(&mut c, "7897|gitlab").unwrap();
    assert_eq!(env::var_os("HTTPS_PROXY"), old);
    assert_eq!(c.get_envs().count(), 4);
}
#[test]
fn child_proxy_reaches_process() {
    let mut c = crate::cmd("powershell.exe");
    assert!(configure(&mut c, "7897|private.invalid").is_err());
    configure(&mut c, "7897|gitlab").unwrap();
    let o=c.args(["-NoProfile","-NonInteractive","-Command", "if ($env:HTTPS_PROXY -eq 'http://127.0.0.1:7897' -and $env:HTTP_PROXY -eq $env:HTTPS_PROXY -and $env:ALL_PROXY -eq $env:HTTPS_PROXY -and $env:NO_PROXY.EndsWith('localhost,127.0.0.1,::1,gitlab.com')) { exit 0 } else { exit 1 }"]).output().unwrap();
    assert!(o.status.success());
}
