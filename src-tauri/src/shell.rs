//! Managed proxy blocks for Windows developer shells (pwsh, Windows PowerShell, Git Bash)
//! and unified NO_PROXY normalization. Never touches Windows system proxy or browser settings.
use crate::{
    config::{self, Change, Preview},
    session, Result,
};
use serde::Serialize;
use std::{
    env,
    path::{Path, PathBuf},
};

pub const START_MARKER: &str = "# >>> FuckTUN managed proxy >>>";
pub const END_MARKER: &str = "# <<< FuckTUN managed proxy <<<";
const DEFAULT_NO_PROXY: [&str; 3] = ["localhost", "127.0.0.1", "::1"];
const MAX_NO_PROXY_LEN: usize = 2048;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ShellKind {
    Pwsh,
    WindowsPowerShell,
    GitBash,
}

impl ShellKind {
    pub fn id(self) -> &'static str {
        match self {
            ShellKind::Pwsh => "pwsh",
            ShellKind::WindowsPowerShell => "powershell",
            ShellKind::GitBash => "gitbash",
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            ShellKind::Pwsh => "PowerShell 7 (pwsh)",
            ShellKind::WindowsPowerShell => "Windows PowerShell",
            ShellKind::GitBash => "Git Bash",
        }
    }

    pub fn display_file(self) -> &'static str {
        match self {
            ShellKind::Pwsh => "Documents\\PowerShell\\Microsoft.PowerShell_profile.ps1",
            ShellKind::WindowsPowerShell => {
                "Documents\\WindowsPowerShell\\Microsoft.PowerShell_profile.ps1"
            }
            ShellKind::GitBash => "~/.bashrc",
        }
    }

    fn label(self) -> &'static str {
        match self {
            ShellKind::Pwsh => "pwsh · 代理环境",
            ShellKind::WindowsPowerShell => "Windows PowerShell · 代理环境",
            ShellKind::GitBash => "Git Bash · 代理环境",
        }
    }

    fn default_nl(self) -> &'static str {
        match self {
            ShellKind::GitBash => "\n",
            ShellKind::Pwsh | ShellKind::WindowsPowerShell => "\r\n",
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ShellEntry {
    pub id: &'static str,
    pub name: &'static str,
    pub installed: bool,
    pub profile_file: &'static str,
    pub editable: bool,
    pub status: ManagedStatus,
}

pub fn kind_from_key(key: &str) -> Option<ShellKind> {
    match key {
        "pwsh" => Some(ShellKind::Pwsh),
        "powershell" => Some(ShellKind::WindowsPowerShell),
        "gitbash" => Some(ShellKind::GitBash),
        _ => None,
    }
}

pub fn profile_path(home: &Path, kind: ShellKind) -> PathBuf {
    match kind {
        ShellKind::Pwsh => home.join("Documents/PowerShell/Microsoft.PowerShell_profile.ps1"),
        ShellKind::WindowsPowerShell => {
            home.join("Documents/WindowsPowerShell/Microsoft.PowerShell_profile.ps1")
        }
        ShellKind::GitBash => home.join(".bashrc"),
    }
}

fn shell_installed(id: &str) -> bool {
    match id {
        "pwsh" => session::find("pwsh.exe").is_some(),
        "powershell" => {
            session::find("powershell.exe").is_some()
                || env::var_os("SystemRoot").is_some_and(|root| {
                    PathBuf::from(root)
                        .join("System32/WindowsPowerShell/v1.0/powershell.exe")
                        .is_file()
                })
        }
        "gitbash" => {
            session::find("bash.exe").is_some()
                || Path::new(r"C:\Program Files\Git\bin\bash.exe").is_file()
                || Path::new(r"C:\Program Files\Git\usr\bin\bash.exe").is_file()
        }
        "cmd" => {
            session::find("cmd.exe").is_some()
                || env::var_os("SystemRoot")
                    .is_some_and(|root| PathBuf::from(root).join("System32/cmd.exe").is_file())
        }
        _ => false,
    }
}

pub fn scan_in(home: Option<&Path>) -> Vec<ShellEntry> {
    let mut entries = Vec::with_capacity(4);
    for kind in [
        ShellKind::Pwsh,
        ShellKind::WindowsPowerShell,
        ShellKind::GitBash,
    ] {
        let installed = shell_installed(kind.id());
        let (editable, status) = match home {
            Some(h) => match config::read(&profile_path(h, kind)) {
                Ok(content) => {
                    let st = inspect_profile(content.as_deref());
                    (!st.corrupted, st)
                }
                Err(_) => (
                    false,
                    ManagedStatus {
                        corrupted: true,
                        ..ManagedStatus::default()
                    },
                ),
            },
            None => (false, ManagedStatus::default()),
        };
        entries.push(ShellEntry {
            id: kind.id(),
            name: kind.name(),
            installed,
            profile_file: kind.display_file(),
            editable,
            status,
        });
    }
    entries.push(ShellEntry {
        id: "cmd",
        name: "Command Prompt (cmd)",
        installed: shell_installed("cmd"),
        profile_file: "按会话 / 环境变量",
        editable: false,
        status: ManagedStatus::default(),
    });
    entries
}

pub fn scan() -> Vec<ShellEntry> {
    let home = env::var_os("USERPROFILE")
        .or_else(|| env::var_os("HOME"))
        .map(PathBuf::from);
    scan_in(home.as_deref())
}

fn parse_shell_value(raw: &str) -> Result<ShellProxyConfig> {
    let (port_str, bypass_str) = match raw.split_once('|') {
        Some((p, b)) => (p.trim(), b),
        None => (raw.trim(), ""),
    };
    let port = port_str
        .parse::<u16>()
        .ok()
        .filter(|&p| p > 0)
        .ok_or("端口必须在 1 到 65535 之间")?;
    let no_proxy: Vec<String> = bypass_str
        .split(',')
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .map(String::from)
        .collect();
    let refs: Vec<&str> = no_proxy.iter().map(String::as_str).collect();
    normalize_no_proxy(&refs)?;
    Ok(ShellProxyConfig { port, no_proxy })
}

fn status_summary(status: &ManagedStatus) -> Option<String> {
    if !status.managed {
        return None;
    }
    Some(match status.port {
        Some(port) => format!(
            "http://127.0.0.1:{port} · 直连 {} 项",
            status.no_proxy_count
        ),
        None => format!("已托管 · 直连 {} 项", status.no_proxy_count),
    })
}

pub fn preview_shell(home: &Path, key: &str, value: Option<&str>) -> Result<(Change, Preview)> {
    let kind = kind_from_key(key).ok_or("不支持的终端类型")?;
    let path = profile_path(home, kind);
    if matches!(kind, ShellKind::Pwsh | ShellKind::WindowsPowerShell) {
        let docs = home.join("Documents");
        let meta = std::fs::symlink_metadata(&docs).map_err(|_| "未找到用户 Documents 目录")?;
        if !meta.is_dir() {
            return Err("用户 Documents 目录不可安全写入".into());
        }
    }
    let cfg = match value {
        Some(v) if !v.trim().is_empty() => Some(parse_shell_value(v)?),
        _ => None,
    };
    let change = preview_change(path, kind, cfg.as_ref())?;
    let before_status = inspect_profile(change.before.as_deref());
    let after_status = inspect_profile(Some(&change.after));
    let preview = Preview {
        label: change.label.clone(),
        from: status_summary(&before_status),
        to: status_summary(&after_status),
        file: kind.display_file().into(),
    };
    Ok((change, preview))
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ShellProxyConfig {
    pub port: u16,
    pub no_proxy: Vec<String>,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ManagedStatus {
    pub managed: bool,
    pub port: Option<u16>,
    pub no_proxy_count: usize,
    pub corrupted: bool,
}

fn valid_no_proxy_entry(entry: &str) -> bool {
    !entry.is_empty()
        && entry.len() <= 253
        && !entry.contains("://")
        && entry
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b".-:*_".contains(&b))
}

pub fn normalize_no_proxy(entries: &[&str]) -> Result<String> {
    let mut out: Vec<String> = Vec::new();
    let mut push_unique = |raw: &str| -> Result<()> {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return Ok(());
        }
        if !valid_no_proxy_entry(trimmed) {
            return Err("NO_PROXY 包含不受支持的字符或格式".into());
        }
        let lower = trimmed.to_ascii_lowercase();
        if !out.iter().any(|existing| existing == &lower) {
            out.push(lower);
        }
        Ok(())
    };
    for default in DEFAULT_NO_PROXY {
        push_unique(default)?;
    }
    for entry in entries {
        push_unique(entry)?;
    }
    let joined = out.join(",");
    if joined.len() > MAX_NO_PROXY_LEN {
        return Err("NO_PROXY 列表超出长度限制".into());
    }
    Ok(joined)
}

pub fn render_block(kind: ShellKind, cfg: &ShellProxyConfig, nl: &str) -> Result<String> {
    if cfg.port == 0 {
        return Err("端口必须在 1 到 65535 之间".into());
    }
    let refs: Vec<&str> = cfg.no_proxy.iter().map(String::as_str).collect();
    let no_proxy = normalize_no_proxy(&refs)?;
    let proxy = format!("http://127.0.0.1:{}", cfg.port);
    let lines = match kind {
        ShellKind::Pwsh | ShellKind::WindowsPowerShell => [
            START_MARKER.to_string(),
            format!("$env:HTTP_PROXY = '{proxy}'"),
            format!("$env:HTTPS_PROXY = '{proxy}'"),
            format!("$env:ALL_PROXY = '{proxy}'"),
            format!("$env:NO_PROXY = '{no_proxy}'"),
            END_MARKER.to_string(),
        ],
        ShellKind::GitBash => [
            START_MARKER.to_string(),
            format!("export HTTP_PROXY='{proxy}'"),
            format!("export HTTPS_PROXY='{proxy}'"),
            format!("export ALL_PROXY='{proxy}'"),
            format!("export NO_PROXY='{no_proxy}'"),
            END_MARKER.to_string(),
        ],
    };
    Ok(lines.join(nl))
}

#[derive(Debug, PartialEq, Eq)]
enum MarkerScan {
    Absent,
    Valid { start: usize, end: usize },
    Corrupted,
}

fn find_markers(text: &str) -> MarkerScan {
    let mut starts = Vec::new();
    let mut ends = Vec::new();
    let mut offset = 0;
    for chunk in text.split_inclusive('\n') {
        let stripped = chunk.trim_end_matches(['\r', '\n']);
        if stripped == START_MARKER {
            starts.push(offset);
        } else if stripped == END_MARKER {
            ends.push(offset + chunk.len());
        }
        offset += chunk.len();
    }
    if starts.is_empty() && ends.is_empty() {
        return MarkerScan::Absent;
    }
    if starts.len() == 1 && ends.len() == 1 && starts[0] < ends[0] {
        return MarkerScan::Valid {
            start: starts[0],
            end: ends[0],
        };
    }
    MarkerScan::Corrupted
}

fn detect_nl(existing: Option<&str>, kind: ShellKind) -> &'static str {
    match existing {
        Some(text) if text.contains("\r\n") => "\r\n",
        Some(text) if text.contains('\n') => "\n",
        _ => kind.default_nl(),
    }
}

pub fn apply_profile(
    existing: Option<&str>,
    kind: ShellKind,
    cfg: Option<&ShellProxyConfig>,
) -> Result<String> {
    if let Some(text) = existing {
        if text.contains('\0') || text.starts_with('\u{feff}') {
            return Err("文件编码不受支持".into());
        }
    }
    let nl = detect_nl(existing, kind);
    let current = existing.unwrap_or("");
    let scan = find_markers(current);
    if scan == MarkerScan::Corrupted {
        return Err("检测到残缺或重复的 FuckTUN 托管标记，已阻止写入".into());
    }
    match (cfg, scan) {
        (Some(c), MarkerScan::Valid { start, end }) => {
            let block = render_block(kind, c, nl)?;
            let mut next = String::with_capacity(current.len() + block.len());
            next.push_str(&current[..start]);
            next.push_str(&block);
            if current[..end].ends_with('\n') {
                next.push_str(nl);
            }
            next.push_str(&current[end..]);
            Ok(next)
        }
        (Some(c), MarkerScan::Absent) => {
            let block = render_block(kind, c, nl)?;
            if current.is_empty() {
                return Ok(format!("{block}{nl}"));
            }
            let mut next = String::with_capacity(current.len() + block.len() + 4);
            next.push_str(current);
            if !current.ends_with('\n') {
                next.push_str(nl);
            }
            next.push_str(&block);
            next.push_str(nl);
            Ok(next)
        }
        (None, MarkerScan::Valid { start, end }) => {
            let mut next = String::with_capacity(current.len());
            next.push_str(&current[..start]);
            next.push_str(&current[end..]);
            Ok(next)
        }
        (None, MarkerScan::Absent) => Ok(current.to_string()),
        (_, MarkerScan::Corrupted) => unreachable!(),
    }
}

fn single_quoted_value(line: &str) -> Option<&str> {
    let (_, rhs) = line.split_once('=')?;
    let trimmed = rhs.trim();
    trimmed.strip_prefix('\'')?.strip_suffix('\'')
}

fn loopback_port(url: &str) -> Option<u16> {
    url.strip_prefix("http://127.0.0.1:")?
        .parse::<u16>()
        .ok()
        .filter(|&p| p > 0)
}

pub fn inspect_profile(content: Option<&str>) -> ManagedStatus {
    let Some(text) = content else {
        return ManagedStatus::default();
    };
    let MarkerScan::Valid { start, end } = find_markers(text) else {
        return ManagedStatus {
            corrupted: find_markers(text) == MarkerScan::Corrupted,
            ..ManagedStatus::default()
        };
    };
    let block = &text[start..end];
    let mut port = None;
    let mut no_proxy_count = 0;
    for raw in block.lines() {
        let line = raw.trim();
        if line.contains("HTTPS_PROXY") || line.contains("HTTP_PROXY") {
            if port.is_none() {
                port = single_quoted_value(line).and_then(loopback_port);
            }
        } else if line.contains("NO_PROXY") {
            if let Some(val) = single_quoted_value(line) {
                no_proxy_count = val.split(',').filter(|s| !s.trim().is_empty()).count();
            }
        }
    }
    ManagedStatus {
        managed: true,
        port,
        no_proxy_count,
        corrupted: false,
    }
}

pub fn preview_change(
    path: PathBuf,
    kind: ShellKind,
    cfg: Option<&ShellProxyConfig>,
) -> Result<Change> {
    let before = config::read(&path)?;
    let after = apply_profile(before.as_deref(), kind, cfg)?;
    if before.as_deref().unwrap_or("") == after {
        return Err("规则已一致，无需写入".into());
    }
    Ok(Change {
        file: path,
        before,
        after,
        label: kind.label().into(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_proxy_merges_defaults_deduplicates_and_rejects_injection() {
        let list = normalize_no_proxy(&[
            "GitLab.com",
            "localhost",
            ".corp.internal",
            "gitlab.com",
            "registry.npmmirror.com",
        ])
        .unwrap();
        assert_eq!(
            list,
            "localhost,127.0.0.1,::1,gitlab.com,.corp.internal,registry.npmmirror.com"
        );
        for bad in [
            "gitlab.com;whoami",
            "a.com\nb.com",
            "a.com'$(calc)",
            "a.com | dir",
            "a.com b.com",
            "http://gitlab.com",
        ] {
            assert!(normalize_no_proxy(&[bad]).is_err(), "should reject {bad}");
        }
    }

    #[test]
    fn pwsh_and_git_bash_render_expected_syntax_and_reject_zero_port() {
        let bad = ShellProxyConfig {
            port: 0,
            no_proxy: vec![],
        };
        assert!(render_block(ShellKind::Pwsh, &bad, "\r\n").is_err());

        let cfg = ShellProxyConfig {
            port: 7897,
            no_proxy: vec!["gitlab.com".into()],
        };
        let ps = render_block(ShellKind::Pwsh, &cfg, "\r\n").unwrap();
        assert!(ps.starts_with(START_MARKER));
        assert!(ps.ends_with(END_MARKER));
        assert!(ps.contains("$env:HTTPS_PROXY = 'http://127.0.0.1:7897'"));
        assert!(ps.contains("$env:NO_PROXY = 'localhost,127.0.0.1,::1,gitlab.com'"));

        let win_ps = render_block(ShellKind::WindowsPowerShell, &cfg, "\r\n").unwrap();
        assert_eq!(win_ps, ps);

        let sh = render_block(ShellKind::GitBash, &cfg, "\n").unwrap();
        assert!(sh.contains("export HTTPS_PROXY='http://127.0.0.1:7897'"));
        assert!(sh.contains("export NO_PROXY='localhost,127.0.0.1,::1,gitlab.com'"));
    }

    #[test]
    fn profile_preserves_user_lines_is_idempotent_and_restores_on_remove() {
        let original = "# User prompt config\r\nSet-PSReadLineOption -EditMode Windows\r\n";
        let cfg1 = ShellProxyConfig {
            port: 7897,
            no_proxy: vec!["gitlab.com".into()],
        };
        let applied = apply_profile(Some(original), ShellKind::Pwsh, Some(&cfg1)).unwrap();
        assert!(applied.starts_with(original));
        assert!(applied.contains("$env:HTTP_PROXY = 'http://127.0.0.1:7897'"));

        let cfg2 = ShellProxyConfig {
            port: 7890,
            no_proxy: vec!["gitlab.com".into(), "gitee.com".into()],
        };
        let updated = apply_profile(Some(&applied), ShellKind::Pwsh, Some(&cfg2)).unwrap();
        assert_eq!(updated.matches(START_MARKER).count(), 1);
        assert!(updated.contains("http://127.0.0.1:7890"));
        assert!(!updated.contains("http://127.0.0.1:7897"));
        assert!(updated.starts_with(original));

        let removed = apply_profile(Some(&updated), ShellKind::Pwsh, None).unwrap();
        assert_eq!(removed, original);
    }

    #[test]
    fn corrupted_or_duplicate_markers_fail_closed() {
        let cfg = ShellProxyConfig {
            port: 7897,
            no_proxy: vec![],
        };
        let unpaired = format!("# hi\n{START_MARKER}\n$env:HTTP_PROXY='http://127.0.0.1:7897'\n");
        assert!(apply_profile(Some(&unpaired), ShellKind::Pwsh, Some(&cfg)).is_err());
        assert!(inspect_profile(Some(&unpaired)).corrupted);

        let reversed = format!("{END_MARKER}\n{START_MARKER}\n");
        assert!(apply_profile(Some(&reversed), ShellKind::Pwsh, Some(&cfg)).is_err());
        assert!(inspect_profile(Some(&reversed)).corrupted);

        let duplicate = format!("{START_MARKER}\n{END_MARKER}\n{START_MARKER}\n{END_MARKER}\n");
        assert!(apply_profile(Some(&duplicate), ShellKind::Pwsh, Some(&cfg)).is_err());
        assert!(inspect_profile(Some(&duplicate)).corrupted);
    }

    #[test]
    fn inspect_redacts_private_hosts_and_reports_port_and_count() {
        let cfg = ShellProxyConfig {
            port: 7897,
            no_proxy: vec!["secret.corp.internal".into(), "gitlab.com".into()],
        };
        let content = apply_profile(None, ShellKind::GitBash, Some(&cfg)).unwrap();
        let status = inspect_profile(Some(&content));
        assert!(status.managed);
        assert!(!status.corrupted);
        assert_eq!(status.port, Some(7897));
        assert_eq!(status.no_proxy_count, 5);
        let serialized = serde_json::to_string(&status).unwrap();
        assert!(!serialized.contains("secret.corp.internal"));
    }

    #[test]
    fn isolated_change_writes_guards_external_edits_and_undoes_bytes() {
        let tmp = tempfile::tempdir().unwrap();
        let profile = tmp.path().join("Microsoft.PowerShell_profile.ps1");
        let user_text = "# keep me\r\nWrite-Host 'hi'\r\n";
        std::fs::write(&profile, user_text).unwrap();

        let cfg = ShellProxyConfig {
            port: 7897,
            no_proxy: vec!["gitlab.com".into()],
        };
        let change = preview_change(profile.clone(), ShellKind::Pwsh, Some(&cfg)).unwrap();
        change.write(false).unwrap();
        assert!(change.matches(false));

        // No-op preview is rejected once already matching
        assert!(preview_change(profile.clone(), ShellKind::Pwsh, Some(&cfg)).is_err());

        // External edit blocks undo overwrite
        let written = std::fs::read_to_string(&profile).unwrap();
        std::fs::write(&profile, format!("{written}# external edit\r\n")).unwrap();
        assert!(change.write(true).is_err());

        // Restore exact written bytes and verify lossless undo
        std::fs::write(&profile, &written).unwrap();
        change.write(true).unwrap();
        assert!(change.matches(true));
        assert_eq!(std::fs::read_to_string(&profile).unwrap(), user_text);
    }

    #[test]
    fn scan_and_preview_shell_redact_paths_and_round_trip() {
        let tmp = tempfile::tempdir().unwrap();
        assert!(preview_shell(tmp.path(), "pwsh", Some("7897")).is_err());
        std::fs::create_dir(tmp.path().join("Documents")).unwrap();
        let (change, view) = preview_shell(
            tmp.path(),
            "pwsh",
            Some("7897|gitlab.com,secret.corp.internal"),
        )
        .unwrap();
        let view_json = serde_json::to_string(&view).unwrap();
        assert!(!view_json.contains("secret.corp.internal"));
        assert!(view_json.contains("127.0.0.1:7897"));
        change.write(false).unwrap();

        let entries = scan_in(Some(tmp.path()));
        assert_eq!(entries.len(), 4);
        let pwsh = entries.iter().find(|e| e.id == "pwsh").unwrap();
        assert!(pwsh.editable && pwsh.status.managed && pwsh.status.port == Some(7897));
        assert_eq!(pwsh.status.no_proxy_count, 5);
        let scan_json = serde_json::to_string(&entries).unwrap();
        assert!(!scan_json.contains(&tmp.path().to_string_lossy().to_string()));
        assert!(!scan_json.contains("secret.corp.internal"));

        // Disable removes managed block cleanly
        let (remove, remove_view) = preview_shell(tmp.path(), "pwsh", None).unwrap();
        assert!(remove_view.to.is_none());
        remove.write(false).unwrap();
        assert!(!scan_in(Some(tmp.path()))[0].status.managed);
    }
}
