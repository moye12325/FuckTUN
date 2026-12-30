use crate::Result;
#[cfg(not(test))]
use std::os::windows::process::CommandExt;
use std::{env, path::PathBuf, process::Command};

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
use crate::sources::guarded;
use std::{ffi::OsString, fs::File};
#[cfg(test)]
mod tests;
#[cfg(test)]
mod user_env_model;

// Do not modify std::env. Validation finishes before setting any child overrides.
fn configure(
    c: &mut Command,
    request: &str,
    replace: bool,
    inherited: impl Fn(&str) -> Option<OsString>,
) -> Result<()> {
    const KEYS: [&str; 3] = ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"];
    let cfg = crate::shell::parse_shell_value(request)?;
    let proxy = OsString::from(format!("http://127.0.0.1:{}", cfg.port));
    let hosts: Vec<_> = cfg.no_proxy.iter().map(String::as_str).collect();
    let additions = crate::shell::normalize_no_proxy(&hosts)?;
    let mut list = inherited("NO_PROXY")
        .unwrap_or_default()
        .into_string()
        .map_err(|_| "protected")?;
    if !replace
        && (KEYS
            .iter()
            .any(|key| inherited(key).is_some_and(|old| old != proxy))
            || list.split(',').any(|v| v.trim() == "*"))
    {
        return Err("conflict".into());
    }
    for host in additions.split(',') {
        if !list
            .split(',')
            .any(|entry| entry.trim().eq_ignore_ascii_case(host))
        {
            if !list.is_empty() && !list.ends_with(',') {
                list.push(',');
            }
            list.push_str(host);
        }
    }
    if list.encode_utf16().count() > 32757 {
        return Err("protected".into());
    }
    for k in KEYS {
        c.env(k, &proxy);
    }
    c.env("NO_PROXY", list);
    Ok(())
}

#[derive(Clone, Copy, Debug, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Target {
    Powershell,
    Pwsh,
    Cmd,
    Gitbash,
    Codex,
    Claude,
    Gemini,
}

struct Launch {
    exe: PathBuf,
    args: &'static [&'static str],
    script: Option<PathBuf>,
    _locks: Vec<File>,
}
impl Launch {
    fn command(&self) -> Command {
        let mut c = Command::new(&self.exe);
        c.args(self.args).args(&self.script);
        c
    }
}
fn pin_file(path: &std::path::Path, locks: &mut Vec<File>) -> Option<()> {
    use std::os::windows::fs::{MetadataExt, OpenOptionsExt};
    locks.extend(guarded::pin(path.parent()?).ok()??);
    let file = File::options()
        .read(true)
        .share_mode(1)
        .custom_flags(0x0020_0000)
        .open(path)
        .ok()?;
    let meta = file.metadata().ok()?;
    if !meta.is_file() || meta.file_attributes() & 0x400 != 0 {
        return None;
    }
    locks.push(file);
    Some(())
}
impl Target {
    fn agent(self) -> bool {
        matches!(self, Self::Codex | Self::Claude | Self::Gemini)
    }
    // Never resolve an arbitrary PATH entry, wrapper or shell command supplied by the UI.
    fn resolve(self) -> Option<Launch> {
        let base = |key: &str| env::var_os(key).map(PathBuf::from);
        let pf = || base("ProgramFiles");
        let win = || base("SystemRoot");
        let mut script = None;
        let (exe, args): (PathBuf, &'static [&'static str]) = match self {
            Self::Powershell => (
                win()?.join(r"System32\WindowsPowerShell\v1.0\powershell.exe"),
                &["-NoLogo", "-NoProfile"],
            ),
            Self::Pwsh => (
                pf()?.join("PowerShell/7/pwsh.exe"),
                &["-NoLogo", "-NoProfile"],
            ),
            Self::Cmd => (win()?.join(r"System32\cmd.exe"), &["/d"]),
            Self::Gitbash => (pf()?.join("Git/bin/bash.exe"), &["--noprofile", "--norc"]),
            agent => {
                let entry = match agent {
                    Self::Codex => "@openai/codex/bin/codex.js",
                    Self::Claude => "@anthropic-ai/claude-code/cli.js",
                    Self::Gemini => "@google/gemini-cli/dist/index.js",
                    _ => return None,
                };
                script = Some(base("APPDATA")?.join("npm/node_modules").join(entry));
                (pf()?.join("nodejs/node.exe"), &[])
            }
        };
        let mut locks = Vec::new();
        pin_file(&exe, &mut locks)?;
        if let Some(path) = &script {
            pin_file(path, &mut locks)?;
        }
        Some(Launch {
            exe,
            args,
            script,
            _locks: locks,
        })
    }
}
pub fn available() -> Vec<Target> {
    use Target::*;
    [Powershell, Pwsh, Cmd, Gitbash, Codex, Claude, Gemini]
        .into_iter()
        .filter(|t| t.resolve().is_some())
        .collect()
}
#[cfg(not(test))]
#[tauri::command]
pub async fn terminal(
    window: tauri::WebviewWindow,
    target: Target,
    request: String,
    replace: bool,
) -> Result<bool> {
    let owner = window.hwnd().map_err(|_| "unavailable")?.0 as usize;
    tauri::async_runtime::spawn_blocking(move || {
        let spec = target.resolve().ok_or("unavailable")?;
        let mut c = spec.command();
        configure(&mut c, &request, replace, |key| env::var_os(key))?;
        let root = if target.agent() {
            let Some(path) =
                crate::project::picker::select(owner, true).map_err(|_| "unavailable")?
            else {
                return Ok(false);
            };
            path
        } else {
            crate::shell::home()?
        };
        let _cwd = guarded::pin(&root).ok().flatten().ok_or("unavailable")?;
        c.current_dir(root)
            .creation_flags(0x00000010)
            .spawn()
            .map_err(|_| "unavailable")?;
        Ok(true)
    })
    .await
    .map_err(|_| "unavailable")?
}
