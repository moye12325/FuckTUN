//! Managed proxy blocks for Windows developer shells (pwsh, Windows PowerShell, Git Bash)
//! and unified NO_PROXY normalization. Never touches Windows system proxy or browser settings.
use crate::{
    config::{Change, Preview},
    session,
    sources::guarded,
    Result,
};
use serde::Serialize;
use sha2::{Digest, Sha256};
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
    #[serde(skip)]
    fingerprint: Option<[u8; 32]>,
    #[serde(skip)]
    path: Option<PathBuf>,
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
        let mut fingerprint = None;
        let (editable, status) = match home {
            Some(h) => match read_profile(h, kind) {
                Ok(content) => {
                    fingerprint = content
                        .as_ref()
                        .map(|s| Sha256::digest(s.as_bytes()).into());
                    let st = inspect_profile(content.as_deref(), kind);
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
            fingerprint,
            path: home.map(|h| profile_path(h, kind)),
            status,
        });
    }
    entries.push(ShellEntry {
        id: "cmd",
        name: "Command Prompt (cmd)",
        installed: shell_installed("cmd"),
        profile_file: "按会话 / 环境变量",
        editable: false,
        fingerprint: None,
        path: None,
        status: ManagedStatus::default(),
    });
    entries
}

pub fn home() -> Result<PathBuf> {
    env::var_os("USERPROFILE")
        .or_else(|| env::var_os("HOME"))
        .map(PathBuf::from)
        .ok_or_else(|| "无法确定用户目录".into())
}

pub fn scan() -> Vec<ShellEntry> {
    scan_in(home().ok().as_deref())
}

fn read_profile(home: &Path, kind: ShellKind) -> Result<Option<String>> {
    let base = if kind == ShellKind::GitBash {
        home.to_owned()
    } else {
        home.join("Documents")
    };
    let _base = guarded::pin(&base)
        .ok()
        .flatten()
        .ok_or("用户目录不可安全写入")?;
    guarded::read(&profile_path(home, kind)).map_err(|_| "原配置受保护或规则重叠".into())
}

pub(crate) fn parse_shell_value(raw: &str) -> Result<ShellProxyConfig> {
    let (port_str, ids) = raw
        .split_once('|')
        .map_or((raw, None), |(p, ids)| (p, Some(ids)));
    let port = port_str
        .parse::<u16>()
        .ok()
        .filter(|&p| p > 0 && p.to_string() == port_str)
        .ok_or("端口必须在 1 到 65535 之间")?;
    let mut no_proxy = Vec::new();
    if let Some(ids) = ids {
        for id in ids.split(',') {
            let host = match id {
                "gitlab" => "gitlab.com",
                "gitee" => "gitee.com",
                "npmmirror" => "registry.npmmirror.com",
                "tuna" => "mirrors.tuna.tsinghua.edu.cn",
                _ => return Err("未知直连预设".into()),
            };
            if no_proxy.iter().any(|item| item == host) {
                return Err("重复直连预设".into());
            }
            no_proxy.push(host.to_owned());
        }
    }
    Ok(ShellProxyConfig { port, no_proxy })
}

pub fn preview_scanned_shell(
    home: &Path,
    entries: &[ShellEntry],
    key: &str,
    value: Option<&str>,
) -> Result<(Change, Preview)> {
    let cfg = value.map(parse_shell_value).transpose()?;
    checked_profile(home, entries, key, cfg.as_ref())
}

pub fn append_direct(
    home: &Path,
    entries: &[ShellEntry],
    key: &str,
    host: &str,
) -> Result<(Change, Preview)> {
    let port = entries
        .iter()
        .find(|e| e.id == key && e.status.managed)
        .and_then(|e| e.status.port)
        .ok_or("原配置受保护或规则重叠")?;
    let cfg = ShellProxyConfig {
        port,
        no_proxy: vec![host.to_owned()],
    };
    checked_profile(home, entries, key, Some(&cfg))
}

fn checked_profile(
    home: &Path,
    entries: &[ShellEntry],
    key: &str,
    cfg: Option<&ShellProxyConfig>,
) -> Result<(Change, Preview)> {
    let scanned = entries
        .iter()
        .find(|entry| entry.id == key && entry.editable)
        .ok_or("原配置受保护或规则重叠")?;
    let kind = kind_from_key(key).ok_or("不支持的终端类型")?;
    if scanned.path.as_ref() != Some(&profile_path(home, kind)) {
        return Err("来源已变化，请重新扫描".into());
    }
    let (change, view) = preview_config(home, key, cfg)?;
    let fingerprint = change
        .before
        .as_ref()
        .map(|s| Sha256::digest(s.as_bytes()).into());
    if scanned.fingerprint != fingerprint {
        return Err("来源已变化，请重新扫描".into());
    }
    Ok((change, view))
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

#[cfg(test)]
fn preview_shell(home: &Path, key: &str, value: Option<&str>) -> Result<(Change, Preview)> {
    let cfg = value.map(parse_shell_value).transpose()?;
    preview_config(home, key, cfg.as_ref())
}
fn preview_config(
    home: &Path,
    key: &str,
    cfg: Option<&ShellProxyConfig>,
) -> Result<(Change, Preview)> {
    let kind = kind_from_key(key).ok_or("不支持的终端类型")?;
    let path = profile_path(home, kind);
    let change = preview_change(path, kind, cfg, read_profile(home, kind)?)?;
    let before_status = inspect_profile(change.before.as_deref(), kind);
    let after_status = inspect_profile(Some(&change.after), kind);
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
        } else if stripped.contains("FuckTUN managed proxy") {
            return MarkerScan::Corrupted;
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
    let (scan, previous) = managed_block(current, kind)?;
    match (cfg, scan) {
        (Some(c), MarkerScan::Valid { start, end }) => {
            // Port edits and explicit additions never replace existing private exceptions.
            let mut merged = previous.ok_or("原配置受保护或规则重叠")?;
            merged.port = c.port;
            merged.no_proxy.extend_from_slice(&c.no_proxy);
            let block = render_block(kind, &merged, nl)?;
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

// Only blocks that round-trip through our own renderer belong to us. Never
// infer ownership from marker pairs alone, even for an explicit removal.
fn managed_block(text: &str, kind: ShellKind) -> Result<(MarkerScan, Option<ShellProxyConfig>)> {
    const PROTECTED: &str = "原配置受保护或规则重叠";
    let markers = find_markers(text);
    let (start, end) = match markers {
        MarkerScan::Absent => return Ok((markers, None)),
        MarkerScan::Corrupted => return Err(PROTECTED.into()),
        MarkerScan::Valid { start, end } => (start, end),
    };
    let block = &text[start..end];
    let nl = detect_nl(Some(block), kind);
    let block = block.strip_suffix(nl).unwrap_or(block);
    let mut lines = block.lines().skip(1);
    let port = lines
        .next()
        .and_then(single_quoted_value)
        .and_then(loopback_port)
        .ok_or(PROTECTED)?;
    let direct = lines
        .nth(2)
        .and_then(single_quoted_value)
        .ok_or(PROTECTED)?;
    if direct.len() > MAX_NO_PROXY_LEN {
        return Err(PROTECTED.into());
    }
    let cfg = ShellProxyConfig {
        port,
        no_proxy: direct.split(',').map(String::from).collect(),
    };
    if render_block(kind, &cfg, nl)? != block {
        return Err(PROTECTED.into());
    }
    Ok((markers, Some(cfg)))
}

fn inspect_profile(content: Option<&str>, kind: ShellKind) -> ManagedStatus {
    match managed_block(content.unwrap_or_default(), kind) {
        Ok((_, Some(cfg))) => ManagedStatus {
            managed: true,
            port: Some(cfg.port),
            no_proxy_count: cfg.no_proxy.len(),
            corrupted: false,
        },
        Ok((_, None)) => ManagedStatus::default(),
        Err(_) => ManagedStatus {
            corrupted: true,
            ..ManagedStatus::default()
        },
    }
}

fn preview_change(
    path: PathBuf,
    kind: ShellKind,
    cfg: Option<&ShellProxyConfig>,
    before: Option<String>,
) -> Result<Change> {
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
        assert!(inspect_profile(Some(&unpaired), ShellKind::Pwsh).corrupted);

        let reversed = format!("{END_MARKER}\n{START_MARKER}\n");
        assert!(apply_profile(Some(&reversed), ShellKind::Pwsh, Some(&cfg)).is_err());
        assert!(inspect_profile(Some(&reversed), ShellKind::Pwsh).corrupted);

        let duplicate = format!("{START_MARKER}\n{END_MARKER}\n{START_MARKER}\n{END_MARKER}\n");
        assert!(apply_profile(Some(&duplicate), ShellKind::Pwsh, Some(&cfg)).is_err());
        assert!(inspect_profile(Some(&duplicate), ShellKind::Pwsh).corrupted);
    }

    #[test]
    fn inspect_redacts_private_hosts_and_reports_port_and_count() {
        let cfg = ShellProxyConfig {
            port: 7897,
            no_proxy: vec!["secret.corp.internal".into(), "gitlab.com".into()],
        };
        let content = apply_profile(None, ShellKind::GitBash, Some(&cfg)).unwrap();
        let status = inspect_profile(Some(&content), ShellKind::GitBash);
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
        let change = preview_change(
            profile.clone(),
            ShellKind::Pwsh,
            Some(&cfg),
            guarded::read(&profile).unwrap(),
        )
        .unwrap();
        change.write(false).unwrap();
        assert!(change.matches(false));

        // No-op preview is rejected once already matching
        assert!(preview_change(
            profile.clone(),
            ShellKind::Pwsh,
            Some(&cfg),
            guarded::read(&profile).unwrap()
        )
        .is_err());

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
        let (change, view) = preview_shell(tmp.path(), "pwsh", Some("7897|gitlab,gitee")).unwrap();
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

    #[test]
    fn shell_requests_reject_raw_domains_and_ambiguous_deletion() {
        let tmp = tempfile::tempdir().unwrap();
        let (initial, _) = preview_shell(tmp.path(), "gitbash", Some("7897")).unwrap();
        initial.write(false).unwrap();
        for bad in [
            "",
            " ",
            "7898|private.invalid",
            "7898|gitlab.com",
            "7898|*",
            "7898|gitlab,",
            "7898|gitlab|gitee",
            "7898|unknown",
        ] {
            assert!(preview_shell(tmp.path(), "gitbash", Some(bad)).is_err());
        }
        assert!(initial.matches(false));
    }

    #[test]
    fn updates_merge_presets_without_exporting_or_replacing_existing_exceptions() {
        let tmp = tempfile::tempdir().unwrap();
        for kind in [
            ShellKind::GitBash,
            ShellKind::Pwsh,
            ShellKind::WindowsPowerShell,
        ] {
            let path = profile_path(tmp.path(), kind);
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            let cfg = ShellProxyConfig {
                port: 7897,
                no_proxy: vec![".private.invalid".into(), "gitlab.com".into()],
            };
            let original = apply_profile(Some("# keep me\n"), kind, Some(&cfg)).unwrap();
            std::fs::write(&path, &original).unwrap();
            let (change, view) = preview_shell(tmp.path(), kind.id(), Some("7898")).unwrap();
            assert_eq!(change.after, original.replace("7897", "7898"));
            assert!(!serde_json::to_string(&view)
                .unwrap()
                .contains("private.invalid"));
            let (add, _) =
                preview_shell(tmp.path(), kind.id(), Some("7898|gitlab,npmmirror")).unwrap();
            assert!(add
                .after
                .contains(".private.invalid,gitlab.com,registry.npmmirror.com'"));
            std::fs::write(&path, "# changed").unwrap();
            assert!(add.write(false).is_err());
            std::fs::write(&path, &original).unwrap();
            add.write(false).unwrap();
            assert!(add.matches(false));
            add.write(true).unwrap();
            assert_eq!(std::fs::read(&path).unwrap(), original.as_bytes());
        }
    }

    #[test]
    fn never_replace_or_delete_noncanonical_blocks() {
        let kind = ShellKind::GitBash;
        let cfg = ShellProxyConfig {
            port: 7777,
            no_proxy: vec![],
        };
        let clean = render_block(kind, &cfg, "\n").unwrap();
        for modified in [
            clean.replacen("7777", "7778", 1),
            clean.replace(END_MARKER, &format!("# custom\n{END_MARKER}")),
            clean.replace("NO_PROXY", "OTHER"),
            clean.replace("# ", " # "),
            render_block(ShellKind::Pwsh, &cfg, "\n").unwrap(),
        ] {
            assert!(apply_profile(Some(&modified), kind, Some(&cfg)).is_err());
            assert!(apply_profile(Some(&modified), kind, None).is_err());
        }
    }

    #[test]
    fn preview_checks_the_scanned_bytes_including_absence() {
        let tmp = tempfile::tempdir().unwrap();
        let path = tmp.path().join(".bashrc");
        // Both files can be absent; the target must still be the scanned profile.
        let other = tempfile::tempdir().unwrap();
        let scanned = scan_in(Some(tmp.path()));
        assert!(preview_scanned_shell(other.path(), &scanned, "gitbash", Some("7897")).is_err());
        assert!(!scanned.iter().find(|e| e.id == "pwsh").unwrap().editable);
        for text in ["", "# user", "# external"] {
            let entries = scan_in(Some(tmp.path()));
            assert!(preview_scanned_shell(tmp.path(), &entries, "gitbash", Some("7897")).is_ok());
            std::fs::write(&path, text).unwrap();
            assert!(preview_scanned_shell(tmp.path(), &entries, "gitbash", Some("7897")).is_err());
            let json = serde_json::to_string(&entries).unwrap();
            assert!(!json.contains("fingerprint") && !json.contains("# user"));
        }
    }

    #[test]
    fn a_redirected_parent_blocks_profile_apply_and_undo_even_if_bytes_match() {
        let tmp = tempfile::tempdir().unwrap();
        let home = tmp.path().join("home");
        let other = tmp.path().join("other");
        std::fs::create_dir(&home).unwrap();
        std::fs::create_dir(&other).unwrap();
        let (change, _) = preview_shell(&home, "gitbash", Some("7897")).unwrap();
        change.write(false).unwrap();
        std::fs::rename(&home, tmp.path().join("original")).unwrap();
        let status = crate::cmd("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-Command", "New-Item -ItemType Junction -Path $env:LINK -Target $env:TARGET -ErrorAction Stop | Out-Null"])
            .env("LINK", &home).env("TARGET", &other).output().unwrap();
        assert!(status.status.success());
        let redirected = other.join(".bashrc");
        std::fs::write(&redirected, &change.after).unwrap();
        assert!(preview_shell(&home, "gitbash", Some("7898")).is_err());
        assert!(!change.matches(false));
        assert!(change.write(true).is_err());
        assert!(redirected.is_file());
        std::fs::remove_file(&redirected).unwrap();
        assert!(change.write(false).is_err());
        assert!(!redirected.exists());
    }
}
