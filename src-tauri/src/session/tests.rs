// Test-only model: exercise the inherited environment seen by doctor.
use crate::{sources::guarded, Result};
use std::{env, fs::File, path::PathBuf, process::Command};
// Do not modify std::env. Validation finishes before setting any child overrides.
fn configure(
    c: &mut Command,
    whole_window: bool,
    request: &str,
    replace: bool,
    inherited: impl Fn(&str) -> Option<OsString>,
) -> Result<()> {
    if !whole_window {
        return Err("scope".into());
    }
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
}

struct Launch {
    exe: PathBuf,
    args: &'static [&'static str],
    _locks: Vec<File>,
}
impl Launch {
    fn command(&self) -> Command {
        let mut c = Command::new(&self.exe);
        c.args(self.args);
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
    // Never resolve an arbitrary PATH entry, wrapper or shell command supplied by the UI.
    fn resolve(self) -> Option<Launch> {
        let base = |key: &str| env::var_os(key).map(PathBuf::from);
        let pf = || base("ProgramFiles");
        let win = || base("SystemRoot");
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
        };
        let mut locks = Vec::new();
        pin_file(&exe, &mut locks)?;
        Some(Launch {
            exe,
            args,
            _locks: locks,
        })
    }
}

use std::{ffi::OsString, os::windows::process::CommandExt};

#[test]
fn conflict_requires_consent_and_merge_is_idempotent() {
    let prior = |key: &str| match key {
        "HTTPS_PROXY" => Some(OsString::from("http://user:marker@private.invalid")),
        "NO_PROXY" => Some(OsString::from(
            ".private.invalid, GITLAB.com,10.0.0.0/8,<local>",
        )),
        _ => None,
    };
    let mut cmd = Command::new("unused");
    assert_eq!(
        configure(&mut cmd, true, "7897|gitlab", false, prior),
        Err("conflict".into())
    );
    assert_eq!(cmd.get_envs().count(), 0);
    configure(&mut cmd, true, "7897|gitlab", true, prior).unwrap();
    let get = |k: &str| {
        cmd.get_envs()
            .find(|(name, _)| *name == k)
            .and_then(|(_, v)| v.map(OsString::from))
    };
    assert!(
        get("NO_PROXY").unwrap()
            == ".private.invalid, GITLAB.com,10.0.0.0/8,<local>,localhost,127.0.0.1,::1"
    );
    let mut again = Command::new("unused");
    configure(&mut again, true, "7897|gitlab", false, get).unwrap();
    assert!(again.get_envs().eq(cmd.get_envs()));
    assert!(
        configure(&mut again, true, "7897", false, |k| (k == "NO_PROXY")
            .then(|| "*".into()))
        .is_err()
    );
    for bad in [
        "0",
        "7897|private.invalid",
        "7897|gitlab,gitlab",
        "7897|abc;bad",
    ] {
        assert!(configure(&mut again, true, bad, true, |_| None).is_err());
    }
}

#[test]
fn fixed_targets_only() {
    for bad in [
        "powershell -File",
        "cmd.exe",
        "codex",
        "gemini",
        "claude",
        "../codex",
        "codex --help",
        "bash",
        "unknown",
    ] {
        assert!(serde_json::from_value::<Target>(serde_json::json!(bad)).is_err());
    }
    for id in ["powershell", "pwsh", "cmd", "gitbash"] {
        assert!(serde_json::from_value::<Target>(serde_json::json!(id)).is_ok());
    }
}

#[test]
fn fake_agent() {
    if env::var_os("FT_TEST_AGENT_CHILD").as_deref() != Some(std::ffi::OsStr::new("yes")) {
        return;
    }
    let result = crate::cmd(env::current_exe().unwrap().to_str().unwrap())
        .args(["--exact", "session::tests::doctor_grandchild"])
        .output()
        .unwrap();
    assert!(
        result.status.success() && String::from_utf8_lossy(&result.stdout).contains("1 passed")
    );
}
#[test]
fn doctor_grandchild() {
    if env::var_os("FT_TEST_AGENT_CHILD").as_deref() != Some(std::ffi::OsStr::new("yes")) {
        return;
    }
    let (_, json) = crate::doctor::command(
        ["doctor", "--json"].into_iter().map(OsString::from),
        |key| env::var_os(key),
    )
    .unwrap();
    let report: serde_json::Value = serde_json::from_str(&json).unwrap();
    for key in ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"] {
        assert_eq!(report["proxies"][key]["port"], 7897);
    }
    assert_eq!(
        report["no_proxy"]["listed"],
        serde_json::json!(["gitlab.com"])
    );
    assert!(!json.contains("fixture.invalid"));
    assert!(env::var("NO_PROXY").unwrap().contains("fixture.invalid"));
}
#[test]
fn hidden_shell_to_fake_agent_to_doctor() {
    let before = ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY"].map(env::var_os);
    let dir = tempfile::tempdir().unwrap();
    let exe = env::current_exe().unwrap();
    let build = exe.parent().unwrap().parent().unwrap();
    #[cfg(target_env = "gnu")]
    assert!(build.join("WebView2Loader.dll").is_file());
    for target in [
        Target::Powershell,
        Target::Cmd,
        Target::Pwsh,
        Target::Gitbash,
    ] {
        let Some(spec) = target.resolve() else {
            eprintln!("absent {target:?}");
            continue;
        };
        let mut cmd = spec.command();
        cmd.env_clear()
            .env("SystemRoot", env::var_os("SystemRoot").unwrap())
            .env(
                "PATH",
                env::join_paths([
                    PathBuf::from(env::var_os("SystemRoot").unwrap()).join("System32"),
                    build.to_owned(),
                    exe.parent().unwrap().to_owned(),
                ])
                .unwrap(),
            )
            .env("PATHEXT", ".COM;.EXE;.BAT;.CMD")
            .env(
                "COMSPEC",
                PathBuf::from(env::var_os("SystemRoot").unwrap()).join(r"System32\cmd.exe"),
            )
            .env("FT_TEST_AGENT_CHILD", "yes")
            .env("FT_CHILD", env::current_exe().unwrap())
            .env("POWERSHELL_TELEMETRY_OPTOUT", "1")
            .env("POWERSHELL_UPDATECHECK", "Off")
            .current_dir(dir.path())
            .creation_flags(0x08000000);
        for key in [
            "HOME",
            "USERPROFILE",
            "LOCALAPPDATA",
            "APPDATA",
            "TEMP",
            "TMP",
        ] {
            cmd.env(key, dir.path());
        }
        configure(&mut cmd, true, "7897|gitlab", false, |k| {
            (k == "NO_PROXY").then(|| "fixture.invalid".into())
        })
        .unwrap();
        match target {
            Target::Cmd => cmd.arg("/c").arg(exe.file_name().unwrap()).args(["--exact", "session::tests::fake_agent"]),
            Target::Gitbash => {
                cmd.env("FT_CHILD",env::current_exe().unwrap().to_string_lossy().replace('\\',"/")).args(["-c", r#""$FT_CHILD" --exact session::tests::fake_agent"#])
            }
            _ => cmd.args([
                "-NonInteractive",
                "-Command",
                "& $env:FT_CHILD --exact 'session::tests::fake_agent' | Out-String; exit $LASTEXITCODE",
            ]),
        };
        let out = cmd.output().unwrap();
        assert!(
            out.status.success() && String::from_utf8_lossy(&out.stdout).contains("1 passed"),
            "{target:?} failed code={:?} ran={} stderr={} stdout={} zero={} ",
            out.status.code(),
            String::from_utf8_lossy(&out.stdout).contains("fake_agent"),
            out.stderr.len(),
            out.stdout.len(),
            String::from_utf8_lossy(&out.stdout).contains("0 tests")
        );
        eprintln!("ok {target:?}");
    }
    assert!(before == ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY"].map(env::var_os));
}

#[test]
fn no_window_scope_no_overrides_even_without_conflicts() {
    for replace in [true, false] {
        let mut cmd = Command::new("unused");
        assert!(configure(&mut cmd, false, "7897", replace, |_| None).is_err());
        assert_eq!(cmd.get_envs().count(), 0);
    }
}
