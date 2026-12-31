#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn domains_only() {
        for s in ["github.com", "git.lab.internal"] {
            assert!(domain(s))
        }
        for s in [
            "evil.com/path",
            "foo..com",
            "-a.com",
            "*.com",
            "a.com\n",
            "localhost",
        ] {
            assert!(!domain(s))
        }
    }
    #[test]
    fn proxy_read_boundary() {
        for v in [
            "",
            "http://127.0.0.1:1",
            "https://localhost:65535/",
            "socks5://localhost:1080",
            "socks5h://127.0.0.1:1080",
        ] {
            assert!(row("git.lab.internal", v, true).editable);
        }
        assert!(!row("noproxy", "localhost,*.lab.internal", true).editable);
        assert!(
            row(
                "noproxy",
                "localhost,127.0.0.1,registry.npmmirror.com",
                true
            )
            .editable
        );
        for v in [
            "http://proxy.internal:8080",
            "https://192.168.1.2:443",
            "socks5://localhost.example:1080",
            "http://localhost:0",
            "http://localhost:65536",
        ] {
            let r = row("proxy", v, true);
            assert!(!r.editable && !r.value.contains(v));
            assert!(npm_edit(&format!("proxy={v}"), "proxy", None).is_err());
        }
    }
    #[test]
    fn active_env_scan() {
        let dirs = [
            "HOME",
            "USERPROFILE",
            "APPDATA",
            "LOCALAPPDATA",
            "TMP",
            "TEMP",
        ];
        if let Some(root) = env::var_os("FT_TEST_HOME") {
            assert!(dirs.iter().all(|k| env::var_os(k).as_ref() == Some(&root)));
            let scan = Scan::get(0, vec![]);
            let conda = env::var_os("CONDA_PREFIX").is_some();
            let pip = conda || env::var_os("VIRTUAL_ENV").is_some();
            for (tool, src, blocked) in [("pip", &scan.pip, pip), ("conda", &scan.conda, conda)] {
                assert_eq!(!src.error.is_empty(), blocked, "{tool}");
                assert_eq!(
                    tools::guard_sources(tool, &src.path).is_err(),
                    blocked,
                    "{tool}"
                );
            }
            assert!(!scan.conda.rows[0].editable);
            let json = serde_json::to_string(&scan).unwrap();
            assert!(!json.contains("private-prefix") && !json.contains("proxy.internal"));
            assert!(!json.contains("private.example.invalid"));
            assert!(json.contains("github.com"));
            let request = |tool: &str, key: &str, value: Option<&str>| Request {
                tool: tool.into(),
                key: key.into(),
                value: value.map(String::from),
                rev: 0,
            };
            assert!(scan.preview(request("npm", "noproxy", None)).is_err());
            assert!(scan
                .preview(request("pnpm", "public-source", None))
                .is_err());
            assert!(scan.preview(request("uv", "registry", None)).is_err());
            assert!(scan
                .preview(request("uv", "public-source", Some("x")))
                .is_err());
            let toggle = || scan.preview(request("uv", "public-source", None));
            if pip {
                assert!(toggle().is_err());
            } else {
                let file = Path::new(&root).join("uv/uv.toml");
                let original = fs::read(&file).unwrap();
                let (c, view) = toggle().unwrap();
                assert!(c.needs_guard());
                assert_eq!(view.file, "uv.toml");
                assert_eq!(view.to.as_deref(), Some(crate::sources::TUNA));
                assert!(!serde_json::to_string(&view)
                    .unwrap()
                    .contains("private.example.invalid"));
                let modified = [original.clone(), b" # external".to_vec()].concat();
                fs::write(&file, &modified).unwrap();
                assert_eq!(toggle().err().as_deref(), Some("来源已变化，请重新扫描"));
                assert!(c.write(false).is_err());
                assert!(fs::read(&file).unwrap() == modified);
                fs::write(&file, &original).unwrap();
                c.write(false).unwrap();
                assert!(c.matches(false) && toggle().is_err());
                let written = fs::read(&file).unwrap();
                fs::write(&file, &modified).unwrap();
                assert!(c.write(true).is_err() && fs::read(&file).unwrap() == modified);
                fs::write(&file, &written).unwrap();
                let alias = Path::new(&root).join("same-content");
                fs::hard_link(&file, &alias).unwrap();
                assert!(c.write(true).is_err());
                fs::remove_file(alias).unwrap();
                c.write(true).unwrap();
                assert!(c.matches(true) && fs::read(&file).unwrap() == original);
            }
            if !pip {
                let mut isolated = Scan::get(0, vec![]);
                isolated.direct = crate::routes::Book::read(
                    Some(Path::new(&root)),
                    Some(vec![
                        "one.example.invalid".into(),
                        "private.example.invalid".into(),
                    ]),
                );
                for target in ["gitbash", "powershell", "pwsh"] {
                    assert!(isolated
                        .preview(request("routes", target, Some("1")))
                        .is_err());
                    assert!(isolated
                        .preview(request("shell", target, Some("1234")))
                        .is_err());
                    let (change, view) = isolated.preview(request("shell", target, None)).unwrap();
                    assert!(view.to.is_none());
                    let original = fs::read(&change.file).unwrap();
                    change.write(false).unwrap();
                    assert!(change.matches(false));
                    assert!(!fs::read_to_string(&change.file).unwrap().contains("PROXY"));
                    change.write(true).unwrap();
                    assert_eq!(original, fs::read(&change.file).unwrap());
                }
                {
                    let target = "git";
                    let r = request("routes", target, Some("1"));
                    let (change, view) = isolated.preview(r).unwrap();
                    assert!(!serde_json::to_string(&view)
                        .unwrap()
                        .contains("example.invalid"));
                    assert!(!change.label.contains("example.invalid"));
                    assert!(change.after.contains("one.example.invalid"));
                    assert!(change.after.contains("private.example.invalid"));
                    let before = fs::read(&change.file).unwrap();
                    change.write(false).unwrap();
                    assert!(change.matches(false));
                    assert!(isolated
                        .preview(request("routes", target, Some("1")))
                        .is_err());
                    {
                        let entries = git_list(&change.file).unwrap();
                        assert!(entries
                            .iter()
                            .any(|(key, value)| proxy_domain(key).as_deref()
                                == Some("one.example.invalid")
                                && value.is_empty()));
                    }
                    change.write(true).unwrap();
                    assert_eq!(before, fs::read(&change.file).unwrap());
                }
                for (target, value) in [
                    ("cmd", "1"),
                    ("git", "2"),
                    ("git", "3"),
                    ("git", "one.example.invalid"),
                    ("clash", "1"),
                    ("save", "1"),
                ] {
                    assert!(isolated
                        .preview(request("routes", target, Some(value)))
                        .is_err());
                }
                let mut manager = crate::Manager::default();
                manager.snapshot = Some(isolated);
                let r = request("routes", "git", Some("1"));
                let (c, _) = manager
                    .snapshot
                    .as_ref()
                    .unwrap()
                    .preview(r.clone())
                    .unwrap();
                let token = manager.stage(c, r).unwrap();
                manager.replace_draft(0, None).unwrap();
                assert!(manager.take_confirmed(0, token).is_err());
                assert!(manager.replace_draft(0, None).is_err());
            }
            assert!(request("git", "private.example.invalid", Some(""))
                .check_public_target()
                .is_err());
            assert!(
                request("clash", "github.com", Some("private.example.invalid"))
                    .check_public_target()
                    .is_err()
            );
            assert!(request("npm", "noproxy", Some("private.example.invalid"))
                .check_public_target()
                .is_err());
            assert!(!json.contains("PrivateConfig"));
            let extension = Path::new(&root)
                .join("io.github.clash-verge-rev.clash-verge-rev/profiles/PrivateConfig.yaml");
            let original = fs::read(&extension).unwrap();
            let revision = crate::scan().unwrap()["rev"].as_u64().unwrap();
            for policy in [Some("#1"), Some("DIRECT"), None] {
                let r = request("clash", "github.com", policy);
                assert!(r.check_public_target().is_err());
                assert!(scan.preview(r.clone()).is_err());
                assert!(crate::preview(Request { rev: revision, ..r }).is_err());
                assert!(crate::STATE.lock().unwrap().pending.is_none());
                assert_eq!(original, fs::read(&extension).unwrap());
            }
            assert!(serde_json::to_value(&scan).unwrap().get("clash").is_none());
            for r in [
                request("npm", "mirror-bypass", None),
                request("git", "private.example.invalid", Some("")),
            ] {
                let (c, v) = scan.preview(r).unwrap();
                assert!(!serde_json::to_string(&v)
                    .unwrap()
                    .contains("private.example.invalid"));
                assert!(!c.label.contains("private.example.invalid"));
                assert!(c.after.contains("private.example.invalid"));
            }
            if !pip {
                test_tool_scope(Path::new(&root));
            }
            return;
        }
        let tmp = tempfile::tempdir().unwrap();
        fs::create_dir(tmp.path().join("system")).unwrap();
        fs::create_dir(tmp.path().join("uv")).unwrap();
        fs::write(tmp.path().join("uv/uv.toml"), "# private.example.invalid\r\n[[index]]\r\nurl=\"https://pypi.org/simple/\"\r\ndefault=true").unwrap();
        fs::write(
            tmp.path().join(".condarc"),
            "proxy_servers:\n  https: http://proxy.internal:8080\n",
        )
        .unwrap();
        fs::write(tmp.path().join(".gitconfig"), "[http \"https://private.example.invalid/\"]\n proxy = http://127.0.0.1:23\n[http \"https://github.com/\"]\n proxy =\n").unwrap();
        fs::write(tmp.path().join(".npmrc"), "registry=https://registry.npmmirror.com/\nproxy=http://127.0.0.1:23\nnoproxy=private.example.invalid,localhost\n").unwrap();
        use crate::shell::{apply_profile, parse_shell_value, profile_path, ShellKind};
        let cfg = parse_shell_value("7897|gitlab").unwrap();
        for kind in [
            ShellKind::GitBash,
            ShellKind::Pwsh,
            ShellKind::WindowsPowerShell,
        ] {
            let path = profile_path(tmp.path(), kind);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(
                path,
                apply_profile(Some("# untouched\n"), kind, Some(&cfg)).unwrap(),
            )
            .unwrap();
        }
        let dir = tmp.path().join("io.github.clash-verge-rev.clash-verge-rev");
        fs::create_dir_all(dir.join("profiles")).unwrap();
        fs::write(dir.join("profiles.yaml"), "current: A\nitems:\n- {uid: A, option: {rules: X}}\n- {uid: X, type: rules, file: PrivateConfig.yaml}\n").unwrap();
        fs::write(dir.join("profiles/PrivateConfig.yaml"), "prepend: []\n").unwrap();
        fs::write(
            dir.join("clash-verge.yaml"),
            "mode: private.example.invalid\nproxy-groups:\n- name: private.example.invalid\n",
        )
        .unwrap();
        let exe = env::current_exe().unwrap();
        let git_dir = env::split_paths(&env::var_os("PATH").unwrap())
            .find(|path| path.join("git.exe").is_file())
            .unwrap();
        for key in [None, Some("CONDA_PREFIX"), Some("VIRTUAL_ENV")] {
            let mut child = crate::cmd(exe.to_str().unwrap());
            child
                .args(["--exact", std::thread::current().name().unwrap()])
                .current_dir(tmp.path())
                .env_clear()
                .env(
                    "PATH",
                    env::join_paths([
                        tmp.path(),
                        exe.ancestors().nth(2).unwrap(),
                        git_dir.as_path(),
                    ])
                    .unwrap(),
                ) // WebView2Loader.dll
                .env("SystemRoot", env::var_os("SystemRoot").unwrap())
                .env("GIT_CONFIG_NOSYSTEM", "1")
                .env("PROGRAMDATA", tmp.path().join("system"))
                .env("FT_TEST_HOME", tmp.path())
                .envs(dirs.map(|name| (name, tmp.path())));
            if let Some(key) = key {
                child.env(key, tmp.path().join("private-prefix"));
            }
            assert!(child.status().unwrap().success(), "{key:?}");
        }
    }
    fn test_tool_scope(root: &Path) {
        let npm = root.join(".npmrc");
        let gitfile = root.join(".gitconfig");
        let before = [fs::read(&npm).unwrap(), fs::read(&gitfile).unwrap()];
        let make = |rev, tool: &str, key: &str| Request {
            tool: tool.into(),
            key: key.into(),
            value: Some("http://127.0.0.1:7897".into()),
            rev,
        };
        let rescan = || crate::scan().unwrap()["rev"].as_u64().unwrap();
        let rev = rescan();
        let npm_request = || make(rev, "npm", "https-proxy");
        let preview = || crate::preview(npm_request()).unwrap();
        let first = preview();
        assert!(crate::apply(rev, first.token, None).is_err());
        let describe = |v: &crate::Confirmation| serde_json::to_value(v).unwrap()["scope"].clone();
        let git_scope = describe(&crate::preview(make(rev, "git", "github.com")).unwrap());
        assert_eq!(git_scope["kind"], "git_https");
        let second = preview();
        assert!(crate::apply(
            rev,
            second.token,
            Some(serde_json::from_value(git_scope).unwrap())
        )
        .is_err());
        let third = preview();
        let scope = describe(&third);
        assert_eq!(scope["kind"], "npm_proxy");
        assert!(!scope.to_string().contains("invalid"));
        assert!(!scope["detected"]
            .as_array()
            .unwrap()
            .contains(&serde_json::json!("pnpm")));
        // No change to .npmrc, but its set of known possible readers changed.
        fs::write(root.join("pnpm.cmd"), "@exit /b 91").unwrap();
        assert!(crate::apply(
            rev,
            third.token,
            Some(serde_json::from_value(scope).unwrap())
        )
        .is_err());
        assert_eq!(fs::read(&npm).unwrap(), before[0]);
        let affected = [
            "HTTP_PROXY",
            "HTTPS_PROXY",
            "ALL_PROXY",
            "NO_PROXY",
            "NPM_CONFIG_PROXY",
            "GIT_CONFIG_GLOBAL",
        ];
        let env_before = affected.map(env::var_os);
        let unrelated = [
            "system/proxy",
            "system/store",
            "system/service",
            "game.ini",
            "browser.ini",
            "runtime.env",
            "project/.npmrc",
            ".bashrc",
            "io.github.clash-verge-rev.clash-verge-rev/profiles/PrivateConfig.yaml",
        ];
        fs::create_dir(root.join("project")).unwrap();
        for file in &unrelated[..7] {
            fs::write(root.join(file), b"# unchanged").unwrap();
        }
        let fixtures = unrelated.map(|f| fs::read(root.join(f)).unwrap());
        for (idx, (tool, key, kind)) in [
            ("npm", "https-proxy", "npm_proxy"),
            ("git", "github.com", "git_https"),
        ]
        .into_iter()
        .enumerate()
        {
            let revision = rescan();
            let v = crate::preview(make(revision, tool, key)).unwrap();
            let scoped = describe(&v);
            assert_eq!(scoped["kind"], kind);
            if idx == 0 {
                assert!(scoped["detected"]
                    .as_array()
                    .unwrap()
                    .contains(&serde_json::json!("pnpm")));
            }
            assert!(crate::apply(
                revision,
                v.token,
                Some(serde_json::from_value(scoped).unwrap())
            )
            .unwrap());
            let files = [fs::read(&npm).unwrap(), fs::read(&gitfile).unwrap()];
            assert_ne!(before[idx], files[idx]);
            assert_eq!(before[1 - idx], files[1 - idx]);
            if tool == "git" {
                for (url, matched) in [
                    ("https://github.com/project", true),
                    ("ssh://github.com/project", false),
                    ("https://gitlab.com/project", false),
                ] {
                    let out = git()
                        .args(["config", "--file"])
                        .arg(&gitfile)
                        .args(["--get-urlmatch", "http.proxy", url])
                        .output()
                        .unwrap();
                    assert_eq!(out.status.success(), matched);
                    if matched {
                        assert_eq!(
                            String::from_utf8_lossy(&out.stdout).trim(),
                            "http://127.0.0.1:7897"
                        );
                    }
                }
            }
            assert_eq!(env_before, affected.map(env::var_os));
            assert!(unrelated
                .iter()
                .zip(&fixtures)
                .all(|(f, b)| fs::read(root.join(f)).unwrap() == *b));
            let mut child = crate::cmd(env::current_exe().unwrap().to_str().unwrap());
            assert!(child
                .args(["--exact", "config::tests::unrelated_process"])
                .env("FT_DEPTH", "1")
                .output()
                .unwrap()
                .status
                .success());
            assert!(crate::undo(rescan()).unwrap());
            assert_eq!(
                before,
                [fs::read(&npm).unwrap(), fs::read(&gitfile).unwrap()]
            );
        }
        let link = root.join("shared.ini");
        fs::hard_link(&npm, &link).unwrap();
        assert!(crate::preview(make(rescan(), "npm", "https-proxy")).is_err());
        fs::remove_file(link).unwrap();
    }
    #[test]
    fn unrelated_process() {
        if env::var_os("FT_TEST_HOME").is_none() {
            return;
        }
        for k in [
            "HTTP_PROXY",
            "HTTPS_PROXY",
            "ALL_PROXY",
            "NO_PROXY",
            "NPM_CONFIG_PROXY",
            "GIT_CONFIG_GLOBAL",
        ] {
            assert!(env::var_os(k).is_none());
        }
        if env::var("FT_DEPTH").as_deref() == Ok("1") {
            assert!(crate::cmd(env::current_exe().unwrap().to_str().unwrap())
                .args(["--exact", "config::tests::unrelated_process"])
                .env("FT_DEPTH", "2")
                .output()
                .unwrap()
                .status
                .success());
        }
    }
    #[test]
    fn git_round_trip() {
        let s = "[user]\n name = Example\n[http \"https://gitlab.com/\"]\n proxy =\n";
        let key = "http.https://github.com/.proxy";
        let p = "http://127.0.0.1:7897";
        let new = git_edit(s, key, Some(p)).unwrap();
        assert!(new.contains(p));
        assert!(git_edit(&new.replace(p, "http://proxy.internal:8080"), key, None).is_err());
        assert!(new.contains("Example"));
        assert!(new.contains("gitlab.com"));
        let empty = git_edit(&new, key, Some("")).unwrap();
        assert!(!empty.contains(p));
        assert!(git_edit(&empty, key, None).unwrap().contains("Example"));
    }
    #[test]
    fn npm_preserve() {
        let n = "; hello\r\nregistry=https://example.org/\r\nhttps-proxy=http://localhost:7890\r\n";
        assert_eq!(
            npm_edit(n, "https-proxy", None).unwrap(),
            "; hello\r\nregistry=https://example.org/\r\n"
        );
        assert!(npm_edit("proxy=a\nproxy=b", "proxy", None).is_err());
        assert!(npm_edit("proxy=http://user:pass@localhost:8080", "proxy", None).is_err());
    }
    #[test]
    fn write_guard() {
        let t = tempfile::tempdir().unwrap();
        let p = t.path().join("config");
        let change = Change {
            file: p.clone(),
            before: None,
            after: "example".into(),
            label: "fixture".into(),
        };
        change.write(false).unwrap();
        assert!(change.write(false).is_err());
        change.write(true).unwrap();
        assert!(!p.exists());
        change.write(false).unwrap();
        std::fs::write(&p, "external").unwrap();
        assert!(change.write(true).is_err());
        assert_eq!(std::fs::read_to_string(p).unwrap(), "external");
    }
}
use crate::{clash, cmd, tools, Result};
use serde::{Deserialize, Serialize};
use std::{
    env, fs,
    io::Write,
    path::{Path, PathBuf},
    process::Command,
};

pub fn domain(s: &str) -> bool {
    s.len() <= 253
        && s.contains('.')
        && s.split('.').all(|a| {
            !a.is_empty()
                && a.len() <= 63
                && !a.starts_with('-')
                && !a.ends_with('-')
                && a.bytes()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
        })
}
pub fn git() -> Command {
    let mut c = cmd("git.exe");
    c.env("GIT_TERMINAL_PROMPT", "0");
    c
}
fn home() -> Result<PathBuf> {
    env::var_os("HOME")
        .or_else(|| env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .ok_or("无法确定用户目录".into())
}
fn xdg_file(home: &Path) -> PathBuf {
    env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .unwrap_or_else(|| home.join(".config"))
        .join("git/config")
}
// Count only matching key names. Never send values from includes to the WebView.
fn guard_git(path: &Path, xdg: &Path, host: &str) -> Result<()> {
    let count = |file: &Path, includes: &str| -> Result<usize> {
        if !file.try_exists().map_err(|_| "无法核对 Git 文件")? {
            return Ok(0);
        }
        let out = git()
            .args(["config", "--file"])
            .arg(file)
            .args([includes, "--name-only", "--null", "--list"])
            .output()
            .map_err(|_| "无法启动 Git")?;
        if !out.status.success() {
            return Err("无法解析 Git 引用，请检查后重试".into());
        }
        let names = String::from_utf8_lossy(&out.stdout);
        let keys = names.split_terminator('\0');
        if keys
            .clone()
            .any(|k| k.starts_with("includeif.") && k.ends_with(".path"))
        {
            return Err("Git 含条件引用，无法排除其他仓库的冲突。请在 Git 中核对。".into());
        }
        Ok(keys
            .filter(|k| proxy_domain(k).as_deref() == Some(host))
            .count())
    };
    if count(path, "--includes")? != count(path, "--no-includes")? || count(xdg, "--includes")? > 0
    {
        return Err("引用文件或 XDG 已有该域名的代理，已阻止覆盖".into());
    }
    Ok(())
}
fn file_for(tool: &str) -> Result<PathBuf> {
    let h = home()?;
    match tool {
        "git" => {
            if env::var_os("GIT_CONFIG_GLOBAL").is_some() {
                return Err("GIT_CONFIG_GLOBAL 自定义路径仅支持外部管理".into());
            }
            let path = h.join(".gitconfig");
            let xdg = xdg_file(&h);
            if !path.exists() && xdg.exists() {
                return Err("检测到 XDG Git 配置，暂不自动修改".into());
            }
            Ok(path)
        }
        "npm" => {
            if env::var_os("NPM_CONFIG_USERCONFIG").is_some() {
                return Err("npm 自定义文件请外部管理".into());
            }
            Ok(h.join(".npmrc"))
        }
        "pip" | "conda" | "cargo" | "yarn" => tools::path(tool),
        _ => Err("未知工具".into()),
    }
}
pub fn read(path: &Path) -> Result<Option<String>> {
    if path.ends_with(".npmrc") || path.ends_with(".gitconfig") {
        return crate::sources::guarded::read(path).map_err(|_| "原配置受保护或规则重叠".into());
    }
    match fs::symlink_metadata(path) {
        Ok(m) if !m.is_file() || m.len() > 4_194_304 => {
            return Err("配置不是常规文件或超过 4 MiB".into())
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err("文件状态不可读".into()),
        _ => (),
    }
    let text = fs::read_to_string(path).map_err(|_| "无法读取 UTF-8 文件")?;
    if text.contains('\0') || text.starts_with('\u{feff}') {
        return Err("文件编码不受支持".into());
    }
    Ok(Some(text))
}
fn safe_proxy(s: &str) -> bool {
    if s.is_empty() {
        return true;
    }
    ["http://", "https://", "socks5://", "socks5h://"]
        .iter()
        .any(|prefix| {
            s.strip_prefix(prefix)
                .and_then(|s| s.trim_end_matches('/').rsplit_once(':'))
                .is_some_and(|(host, port)| {
                    matches!(host, "127.0.0.1" | "localhost")
                        && port.parse::<u16>().is_ok_and(|p| p > 0)
                })
        })
}
fn safe_list(s: &str) -> bool {
    s.len() <= 1024
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b".*,:- ".contains(&b))
}
fn safe(key: &str, s: &str) -> bool {
    if key == "noproxy" {
        safe_list(s)
            && s.split(',')
                .all(|host| PUBLIC_ROUTES.npm.contains(&host.trim()))
    } else {
        safe_proxy(s)
    }
}
fn git_list(path: &Path) -> Result<Vec<(String, String)>> {
    let out = git()
        .args(["config", "--file"])
        .arg(path)
        .args(["--no-includes", "--null", "--list"])
        .output()
        .map_err(|_| "未找到 Git")?;
    if !out.status.success() {
        return Err("Git 配置解析失败".into());
    }
    String::from_utf8(out.stdout)
        .map_err(|_| "Git 配置非 UTF-8")?
        .split_terminator('\0')
        .map(|s| {
            let (k, v) = s.split_once('\n').unwrap_or((s, ""));
            if k.ends_with(".proxy") && !s.contains('\n') {
                return Err("Git 代理裸键含义不明确，请先在原工具核对".into());
            }
            Ok((k.to_owned(), v.to_owned()))
        })
        .collect()
}
fn proxy_domain(k: &str) -> Option<String> {
    let lower = k.to_ascii_lowercase();
    let h = lower
        .strip_prefix("http.https://")?
        .strip_suffix(".proxy")?;
    let h = h.strip_suffix('/').unwrap_or(h);
    let h = h.strip_suffix(":443").unwrap_or(h);
    domain(h).then(|| h.to_owned())
}
// Only append new entries. No private host on the Git process command line.
fn append_direct_git(old: &str, host: &str) -> Result<String> {
    let nl = if old.contains("\r\n") { "\r\n" } else { "\n" };
    let mut next = old.to_owned();
    if !next.is_empty() && !next.ends_with('\n') {
        next.push_str(nl);
    }
    next.push_str(&format!("[http \"https://{host}/\"]{nl}\tproxy ={nl}"));
    let dir = tempfile::tempdir().map_err(|_| "无法建立临时目录")?;
    let path = dir.path().join("config");
    let list = |text: &str| {
        fs::write(&path, text).map_err(|_| "无法写入副本")?;
        git_list(&path)
    };
    let mut expected = list(old)?;
    expected.push((format!("http.https://{host}/.proxy"), String::new()));
    if list(&next)? != expected {
        return Err("原配置受保护或规则重叠".into());
    }
    Ok(next)
}
fn git_edit(s: &str, key: &str, val: Option<&str>) -> Result<String> {
    let dir = tempfile::tempdir().map_err(|_| "无法建立临时目录")?;
    let path = dir.path().join("config");
    fs::write(&path, s).map_err(|_| "无法写入副本")?;
    let orig = git_list(&path)?;
    let host = proxy_domain(key).ok_or("域名格式无效")?;
    let matches: Vec<_> = orig
        .iter()
        .filter(|(k, _)| proxy_domain(k).as_ref() == Some(&host))
        .collect();
    let matched = matches.first().map(|(k, _)| k.clone());
    let key = matched.as_deref().unwrap_or(key);
    if matches.len() > 1 || matches.iter().any(|(_, v)| !safe_proxy(v)) {
        return Err("重复配置或代理值受保护，请手工处理".into());
    }
    let mut c = git();
    c.args(["config", "--file"]).arg(&path).arg("--no-includes");
    if let Some(v) = val {
        c.args(["--replace-all", key, v]);
    } else {
        c.args(["--unset-all", key]);
    }
    if !c.output().is_ok_and(|o| o.status.success()) {
        return Err("Git 未能生成修改，请检查是否已为继承状态".into());
    }
    let after = git_list(&path)?;
    let other = |list: Vec<(String, String)>| {
        list.into_iter()
            .filter(|(k, _)| k != key)
            .collect::<Vec<_>>()
    };
    if after
        .iter()
        .find(|(k, _)| k == key)
        .map(|(_, v)| v.as_str())
        != val
        || other(after) != other(orig)
    {
        return Err("Git 验证未通过，已放弃写入".into());
    }
    read(&path)?.ok_or("副本丢失".into())
}
const NPM: [&str; 3] = ["proxy", "https-proxy", "noproxy"];
fn npm_pair(line: &str) -> Option<(&str, &str)> {
    let (k, v) = line.split_once('=')?;
    let key = NPM.iter().find(|key| k.trim().eq_ignore_ascii_case(key))?;
    Some((*key, v.trim()))
}
#[test]
fn lone_cr_in_npmrc_prevents_edit() {
    assert!(npm_edit(
        "# comment\rproxy=other",
        "proxy",
        Some("http://127.0.0.1:7897")
    )
    .is_err());
}
fn npm_edit(s: &str, key: &str, val: Option<&str>) -> Result<String> {
    if s.lines().any(|line| line.contains('\r')) {
        return Err("复杂 npmrc 仅供查看".into());
    }
    let mut result = String::new();
    let mut seen = false;
    let nl = if s.contains("\r\n") { "\r\n" } else { "\n" };
    for line in s.split_inclusive('\n') {
        if line.trim_start().starts_with('[') || line.trim_end().ends_with('\\') {
            return Err("复杂 npmrc 仅供查看".into());
        }
        if let Some((k, v)) = npm_pair(line).filter(|(k, _)| *k == key) {
            if seen || !safe(k, v) {
                return Err("配置重复或值受保护，请检查原文件".into());
            }
            seen = true;
            if let Some(v) = val {
                result.push_str(&format!("{k}={v}{nl}"));
            }
        } else {
            let lhs = line
                .split('=')
                .next()
                .unwrap_or("")
                .trim()
                .to_ascii_lowercase()
                .replace('_', "-");
            if lhs.trim_end_matches("[]") == key {
                return Err("存在非标准或数组写法，请先检查 npmrc".into());
            }
            result.push_str(line)
        }
    }
    if !seen {
        if let Some(v) = val {
            if !s.is_empty() && !s.ends_with('\n') {
                result.push_str(nl)
            }
            result.push_str(&format!("{key}={v}{nl}"))
        }
    }
    Ok(result)
}

pub struct Change {
    pub file: PathBuf,
    pub before: Option<String>,
    pub after: String,
    pub label: String,
}
const SOURCE_CHANGED: &str = "来源已变化，请重新扫描";

impl Change {
    fn needs_guard(&self) -> bool {
        matches!(
            self.file.file_name().and_then(|n| n.to_str()),
            Some(
                "uv.toml"
                    | ".bashrc"
                    | "Microsoft.PowerShell_profile.ps1"
                    | ".gitconfig"
                    | ".npmrc"
                    | crate::routes::STORE
            )
        )
    }
    fn read_current(&self) -> Result<Option<String>> {
        if self.file.ends_with("uv.toml") {
            // Re-check single-link status, directory and overrides even for undo.
            let (file, text, _) = crate::sources::preview_uv()?;
            if file != self.file {
                return Err(SOURCE_CHANGED.into());
            }
            Ok(Some(text))
        } else if self.needs_guard() {
            crate::sources::guarded::read(&self.file).map_err(|_| "原配置受保护或规则重叠".into())
        } else {
            read(&self.file)
        }
    }
    pub fn validate(&self) -> Result<()> {
        if self.after.len() > 4_194_304
            || self.after.contains('\0')
            || self.after.starts_with('\u{feff}')
        {
            return Err("变更结果超过 4 MiB 或编码不受支持，无法安全回读。".into());
        }
        Ok(())
    }
    pub fn matches(&self, undo: bool) -> bool {
        let target = if undo {
            self.before.as_ref()
        } else {
            Some(&self.after)
        };
        self.read_current().is_ok_and(|s| s.as_ref() == target)
    }
    pub fn write(&self, undo: bool) -> Result<()> {
        self.validate()?;
        let (expected, next) = if undo {
            (Some(&self.after), self.before.as_ref())
        } else {
            (self.before.as_ref(), Some(&self.after))
        };
        let verify = || -> Result<()> {
            if self.read_current()?.as_ref() != expected {
                Err("配置已在外部变更，已阻止覆盖。请重新扫描。".into())
            } else {
                Ok(())
            }
        };
        let dir = self.file.parent().ok_or("无目录")?;
        // Hold handles without FILE_SHARE_DELETE across both writes and undo.
        // A first PowerShell profile may need one new directory under Documents.
        let mut parents = Vec::new();
        if self.needs_guard() {
            let pin = |p: &Path| {
                crate::sources::guarded::pin(p)
                    .ok()
                    .flatten()
                    .ok_or("用户目录不可安全写入")
            };
            if self.file.ends_with("Microsoft.PowerShell_profile.ps1") && expected.is_none() {
                parents.extend(pin(dir.parent().ok_or("无目录")?)?);
                if !dir.exists() {
                    fs::create_dir(dir).map_err(|_| "无法创建用户配置目录")?;
                }
            }
            parents.extend(pin(dir)?);
        }
        verify()?;
        if let Some(data) = next {
            if expected.is_none() && !dir.exists() {
                fs::create_dir(dir).map_err(|_| "无法创建用户配置目录")?;
            }
            let mut tmp = tempfile::NamedTempFile::new_in(dir).map_err(|_| "无法创建临时文件")?;
            tmp.write_all(data.as_bytes())
                .and_then(|_| tmp.as_file().sync_all())
                .map_err(|_| "临时写入失败")?;
            verify()?;
            if expected.is_none() {
                tmp.persist_noclobber(&self.file)
            } else {
                tmp.persist(&self.file)
            }
            .map_err(|_| "文件被锁定或无权限")?;
        } else {
            fs::remove_file(&self.file).map_err(|_| "无法撤销新文件")?;
        }
        Ok(())
    }
}
#[derive(Serialize, Clone)]
pub struct Row {
    pub key: String,
    pub value: String,
    pub editable: bool,
}
#[derive(Serialize)]
pub struct Source {
    pub rows: Vec<Row>,
    pub error: String,
    #[serde(skip)]
    pub path: PathBuf,
    #[serde(skip)]
    pub base: Option<String>,
}
fn source(tool: &str) -> Result<Source> {
    let path = file_for(tool)?;
    let base = read(&path)?;
    let mut rows = vec![];
    if let Some(s) = &base {
        match tool {
            "git" => {
                let entries = git_list(&path)?;
                if read(&path)? != base {
                    return Err("扫描时 Git 文件发生变化，请重新扫描。".into());
                }
                for (k, v) in entries {
                    if let Some(h) = proxy_domain(&k) {
                        rows.push(row(&h, &v, true))
                    } else if k == "http.proxy" {
                        rows.push(row("*", &v, false))
                    } else if k.ends_with(".proxy")
                        || k.starts_with("remote.")
                        || k.starts_with("url.")
                        || k.starts_with("http.")
                            && (k.ends_with(".extraheader") || k.ends_with(".proxyauthmethod"))
                        || k.ends_with(".path") && k.starts_with("include")
                    {
                        rows.push(row("其他作用域 / 引用或重写", "受保护", false))
                    }
                }
            }
            "npm" => {
                if s.lines().any(|line| line.contains('\r')) {
                    return Err("npmrc 有独立回车，无法安全解析".into());
                }
                for (k, v) in s.lines().filter_map(npm_pair) {
                    rows.push(row(k, v, true))
                }
            }
            "pip" | "conda" | "cargo" | "yarn" => rows = tools::rows(tool, s)?,
            _ => (),
        }
    }
    let mut count = std::collections::HashMap::new();
    for r in &rows {
        *count.entry(r.key.clone()).or_insert(0usize) += 1;
    }
    for r in &mut rows {
        if count[&r.key] > 1 {
            r.editable = false;
            r.value = format!("重复项 · {}", r.value);
        }
    }
    Ok(Source {
        rows,
        error: tools::guard(tool, &path).err().unwrap_or_default(),
        path,
        base,
    })
}
pub(crate) fn row(key: &str, v: &str, editable: bool) -> Row {
    let ok = safe(key, v);
    Row {
        key: key.into(),
        value: if ok {
            v.into()
        } else {
            "已隐藏 / 非标准值".into()
        },
        editable: editable && ok,
    }
}
fn load(tool: &str) -> Source {
    source(tool).unwrap_or_else(|error| Source {
        error,
        path: PathBuf::new(),
        base: None,
        rows: vec![],
    })
}
fn version_label(output: &str) -> &str {
    let raw = output.trim_end_matches(['\r', '\n']);
    let Some(version) = raw.strip_prefix("git version ") else {
        return "";
    };
    let (base, build) = version.split_once(".windows.").unwrap_or((version, "0"));
    let numeric = |s: &str| !s.is_empty() && s.len() <= 5 && s.bytes().all(|b| b.is_ascii_digit());
    if base.split('.').count() == 3 && base.split('.').all(numeric) && numeric(build) {
        raw
    } else {
        ""
    }
}
#[derive(Deserialize)]
struct PublicRoutes<'a> {
    #[serde(borrow)]
    git: Vec<&'a str>,
    sources: Vec<&'a str>,
    npm: Vec<&'a str>,
}
static PUBLIC_ROUTES: std::sync::LazyLock<PublicRoutes<'static>> = std::sync::LazyLock::new(|| {
    serde_json::from_str(include_str!("../../src/publicRoutes.json"))
        .expect("bundled public routes")
});
fn preset_domain(key: &str) -> bool {
    PUBLIC_ROUTES.git.contains(&key)
}
pub fn public_route(key: &str) -> bool {
    preset_domain(key) || PUBLIC_ROUTES.sources.contains(&key)
}
// Keep exact user keys in memory for collision checks, not in scan IPC.
fn public_git<S: serde::Serializer>(
    source: &Source,
    serializer: S,
) -> std::result::Result<S::Ok, S::Error> {
    let mut rows = Vec::new();
    let mut hidden = 0;
    for row in &source.rows {
        if domain(&row.key) && !preset_domain(&row.key) {
            hidden += 1;
        } else {
            rows.push(row.clone());
        }
    }
    if hidden > 0 {
        rows.push(Row {
            key: "自定义域名（已隐藏）".into(),
            value: format!("{hidden} 项 · 请在原文件中核对"),
            editable: false,
        });
    }
    Source {
        rows,
        error: source.error.clone(),
        path: PathBuf::new(),
        base: None,
    }
    .serialize(serializer)
}
#[derive(Serialize)]
pub struct Scan {
    #[serde(skip)]
    uv: Option<(PathBuf, String)>,
    direct: crate::routes::Book,
    lab_routes: [&'static str; 3],
    evidence: evidence::Plan,
    sources: Vec<crate::sources::Entry>,
    shells: Vec<crate::shell::ShellEntry>,
    #[serde(serialize_with = "public_git")]
    git: Source,
    npm: Source,
    pip: Source,
    conda: Source,
    cargo: Source,
    yarn: Source,
    pub info: clash::Info,
    env: Vec<String>,
    installed: Vec<&'static str>,
    launchers: Vec<crate::session::Target>,
    git_version: String,
    git_context: String,
    pub history: Vec<String>,
    pub rev: u64,
}
impl Scan {
    #[cfg(test)]
    pub fn get(rev: u64, history: Vec<String>) -> Self {
        Self::get_with_draft(None, rev, history)
    }
    pub fn get_with_draft(draft: Option<Vec<String>>, rev: u64, history: Vec<String>) -> Self {
        let git_version = git()
            .arg("--version")
            .output()
            .ok()
            .filter(|o| o.status.success())
            .map(|o| version_label(&String::from_utf8_lossy(&o.stdout)).to_owned())
            .unwrap_or_default();
        let git_context = git()
            .args([
                "config",
                "--global",
                "--includes",
                "--show-origin",
                "--name-only",
                "--get-regexp",
                r"^(http(\..*)?\.proxy|remote\..*\.proxy|url\..*\.insteadof)$",
            ])
            .output()
            .map(|o| {
                if o.status.success() || o.status.code() == Some(1) {
                    format!(
                        "含引用文件的用户级代理或重写项：{}",
                        String::from_utf8_lossy(&o.stdout).lines().count()
                    )
                } else {
                    "用户级配置未能完整解析".into()
                }
            })
            .unwrap_or_else(|_| "请安装 Git for Windows".into());
        let git = load("git");
        let npm = load("npm");
        let pip = load("pip");
        let conda = load("conda");
        let cargo = load("cargo");
        let yarn = load("yarn");
        let mut sources = crate::sources::scan(&npm, &pip, &conda, &cargo, &yarn);
        let info = clash::info();
        let evidence = evidence::Plan::new(&git, &npm, evidence::layers());
        Self {
            lab_routes: evidence.lab_routes(info.port),
            uv: crate::sources::uv_snapshot(&mut sources),
            sources,
            shells: crate::shell::scan(),
            direct: crate::routes::Book::read(crate::shell::home().ok().as_deref(), draft),
            installed: crate::session::installed(),
            launchers: crate::session::available(),
            evidence,
            git,
            npm,
            pip,
            conda,
            cargo,
            yarn,
            info,
            env: [
                "HTTP_PROXY",
                "HTTPS_PROXY",
                "ALL_PROXY",
                "NO_PROXY",
                "PIP_PROXY",
                "PIP_CONFIG_FILE",
                "PIP_INDEX_URL",
                "VIRTUAL_ENV",
                "CONDA_PREFIX",
                "CONDARC",
                "CONDA_PROXY_SERVERS",
                "CARGO_HOME",
                "CARGO_HTTP_PROXY",
                "YARN_RC_FILENAME",
                "YARN_HTTP_PROXY",
                "YARN_HTTPS_PROXY",
                "NPM_CONFIG_PROXY",
                "NPM_CONFIG_HTTPS_PROXY",
                "NPM_CONFIG_NOPROXY",
                "GIT_CONFIG_GLOBAL",
                "NPM_CONFIG_USERCONFIG",
            ]
            .into_iter()
            .filter(|k| env::var_os(k).is_some())
            .map(String::from)
            .collect(),
            git_version,
            git_context,
            history,
            rev,
        }
    }
    pub fn preview(&self, r: Request) -> Result<(Change, Preview)> {
        if r.rev != self.rev {
            return Err("视图已过期".into());
        }
        if r.tool == "uv" {
            if r.key != "public-source" || r.value.is_some() {
                return Err("不接受自定义源地址".into());
            }
            let (file, before, plan) = crate::sources::preview_uv()?;
            if !self
                .uv
                .as_ref()
                .is_some_and(|(path, text)| path == &file && text == &before)
            {
                return Err(SOURCE_CHANGED.into());
            }
            let label = "uv · index.url".to_string();
            return Ok((
                Change {
                    file,
                    before: Some(before),
                    after: plan.after,
                    label: label.clone(),
                },
                Preview {
                    label,
                    from: plan.from,
                    to: Some(plan.to),
                    file: "uv.toml".into(),
                },
            ));
        }
        if r.tool == "routes" {
            if r.value.is_none() {
                return self.direct.storage(&r.key);
            }
            let id = r.value.as_deref().ok_or("直连清单格式无效")?;
            let host = self.direct.host(id)?;
            let (mut change, mut view) = if r.key == "git" {
                if self.git.rows.iter().any(|row| row.key == host) {
                    return Err("原配置受保护或规则重叠".into());
                }
                self.preview(Request {
                    tool: "git".into(),
                    key: host.into(),
                    value: Some(String::new()),
                    rev: r.rev,
                })?
            } else {
                return Err("仅支持 Git HTTPS 直连规则".into());
            };
            change.label = format!("{} · #{}", change.label, id);
            view.label = change.label.clone();
            return Ok((change, view));
        }
        if r.tool == "shell" {
            return crate::shell::preview_scanned_shell(
                &crate::shell::home()?,
                &self.shells,
                &r.key,
                r.value.as_deref(),
            );
        }
        let key = &r.key;
        let val = r.value.as_deref();
        let src = match r.tool.as_str() {
            "git" if domain(key) => &self.git,
            "npm"
                if NPM.contains(&key.as_str())
                    || matches!(key.as_str(), "mirror-bypass" | "registry") =>
            {
                &self.npm
            }
            "pip" if key == "public-source" || tools::allowed("pip", key) => &self.pip,
            "conda" if key == "public-source" || tools::allowed("conda", key) => &self.conda,
            "yarn" if tools::allowed("yarn", key) => &self.yarn,
            "cargo" if tools::allowed("cargo", key) => &self.cargo,
            _ => return Err("目标须为小写精确域名或有效配置项".into()),
        };
        if !src.error.is_empty() {
            return Err(src.error.clone());
        }
        if file_for(&r.tool)? != src.path || read(&src.path)? != src.base {
            return Err(SOURCE_CHANGED.into());
        }
        tools::guard(&r.tool, &src.path)?;
        if (r.tool == "npm" && !NPM.contains(&key.as_str()))
            || (matches!(r.tool.as_str(), "conda" | "pip") && key == "public-source")
        {
            if val.is_some() {
                return Err("不接受自定义源地址".into());
            }
            let mut p = crate::sources::change(&r.tool, src, key)?;
            if p.key == "noproxy" && !safe("noproxy", &p.to) {
                p.from = Some("已有排除项（已隐藏）".into());
                p.to = "保留原列表，追加 registry.npmmirror.com".into();
            }
            let label = format!("{} · {}", r.tool, p.key);
            return Ok((
                Change {
                    file: src.path.clone(),
                    before: src.base.clone(),
                    after: p.after,
                    label: label.clone(),
                },
                Preview {
                    label,
                    from: p.from,
                    to: Some(p.to),
                    file: match r.tool.as_str() {
                        "pip" => "pip.ini",
                        "conda" => ".condarc",
                        _ => ".npmrc",
                    }
                    .into(),
                },
            ));
        }
        if let Some(v) = val {
            if key == "noproxy" {
                if !safe(key, v) || v.trim().is_empty() {
                    return Err("原配置受保护或规则重叠".into());
                }
            } else if !(v.is_empty() && r.tool == "git"
                || v.strip_prefix("http://127.0.0.1:")
                    .is_some_and(|p| p.parse::<u16>().is_ok_and(|n| n > 0)))
            {
                return Err("仅支持本机 HTTP 代理端口 1–65535".into());
            }
        }
        if r.tool == "git" {
            guard_git(&src.path, &xdg_file(&home()?), key)?;
        }
        let before = src.rows.iter().find(|x| x.key == *key);
        if before.is_some_and(|x| !x.editable) {
            return Err("原配置受保护或规则重叠".into());
        }
        let old = src.base.as_deref().unwrap_or("");
        let after = match r.tool.as_str() {
            "git" if !preset_domain(key) && before.is_none() && val == Some("") => {
                append_direct_git(old, key)?
            }
            "git" => git_edit(old, &format!("http.https://{key}/.proxy"), val)?,
            "npm" => npm_edit(old, key, val)?,
            "pip" | "conda" | "cargo" | "yarn" => tools::edit(&r.tool, old, key, val)?,
            _ => return Err("不支持的工具".into()),
        };
        if old == after || before.map(|x| x.value.as_str()) == val {
            return Err("规则已一致，无需写入".into());
        }
        let label = if r.tool == "git" && !preset_domain(key) {
            "git · 自定义域名（已隐藏）".to_owned()
        } else {
            format!("{} · {}", r.tool, key)
        };
        let preview = Preview {
            label: label.clone(),
            from: before.map(|x| x.value.clone()),
            to: r.value,
            file: src
                .path
                .file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned(),
        };
        Ok((
            Change {
                label,
                before: src.base.clone(),
                after,
                file: src.path.clone(),
            },
            preview,
        ))
    }
}
#[derive(Deserialize, Clone)]
pub struct Request {
    pub tool: String,
    key: String,
    value: Option<String>,
    rev: u64,
}
impl Request {
    pub fn scope(&self) -> Result<crate::scope::Scope> {
        crate::scope::Scope::current(&self.tool, &self.key)
    }

    pub fn check_public_target(&self) -> Result<()> {
        match self.tool.as_str() {
            "git" if !preset_domain(&self.key) => Err("域名格式无效".into()),
            "shell" if self.value.is_some() => Err("仅支持移除已有托管区块".into()),
            "clash" => Err("不支持修改公共规则".into()),
            "npm"
                if self.key == "noproxy"
                    && self.value.as_deref().is_some_and(|v| !safe("noproxy", v)) =>
            {
                Err("原配置受保护或规则重叠".into())
            }
            _ => Ok(()),
        }
    }
}
#[derive(Serialize)]
pub struct Preview {
    pub label: String,
    pub from: Option<String>,
    pub to: Option<String>,
    pub file: String,
}
#[test]
fn alias_guard() {
    let s = "[http \"https://GitHub.com\"]\n proxy = http://localhost:8080\n";
    let key = "http.https://github.com/.proxy";
    let changed = git_edit(s, key, Some("")).unwrap();
    assert!(!changed.contains("localhost"));
    assert!(changed.contains("GitHub.com"));
    let dup = format!("{s}[http \"https://github.com/\"]\n proxy =\n");
    assert!(git_edit(&dup, key, Some("")).is_err());
}
#[test]
fn external_alias_is_not_overridden() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join(".gitconfig");
    let xdg = dir.path().join("xdgconfig");
    let key = "[http \"https://GitHub.com:443\"]\n proxy =\n";
    fs::write(&file, "[include]\n path = extra\n").unwrap();
    fs::write(dir.path().join("extra"), key).unwrap();
    assert!(guard_git(&file, &xdg, "github.com").is_err());
    assert!(guard_git(&file, &xdg, "gitlab.com").is_ok());
    fs::write(&file, key).unwrap();
    assert!(guard_git(&file, &xdg, "github.com").is_ok());
    fs::write(&xdg, key).unwrap();
    assert!(guard_git(&file, &xdg, "github.com").is_err());
}

pub mod evidence;

#[test]
fn inactive_conditions_are_not_proof_of_absence() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("config");
    let xdg = dir.path().join("xdg");
    let extra = dir.path().join("extra");
    let condition = "[includeIf \"gitdir:Z:/fixture-never-active/\"]\n path = other\n";
    fs::write(
        dir.path().join("other"),
        "[http \"https://github.com/\"]\nproxy =\n",
    )
    .unwrap();
    fs::write(&file, "[include]\npath=extra\n").unwrap();
    fs::write(&extra, "[user]\nname=Test\n").unwrap();
    assert!(guard_git(&file, &xdg, "github.com").is_ok());
    fs::write(&xdg, condition).unwrap();
    assert!(guard_git(&file, &xdg, "github.com").is_err());
    fs::write(&xdg, "").unwrap();
    fs::write(&extra, condition).unwrap();
    assert!(guard_git(&file, &xdg, "github.com").is_err());
    fs::write(&file, condition).unwrap();
    assert!(guard_git(&file, &xdg, "github.com").is_err());
}

#[test]
fn unreadable_change_never_replaces_a_valid_file() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("fixture");
    let base = "x".repeat(4_194_304);
    fs::write(&file, &base).unwrap();
    for after in [
        format!("{base}x"),
        "abc\0def".into(),
        "\u{feff}invalid".into(),
    ] {
        let c = Change {
            file: file.clone(),
            before: Some(base.clone()),
            after,
            label: "fixture".into(),
        };
        assert!(c.write(false).is_err());
        assert_eq!(read(&file).unwrap().as_ref(), Some(&base));
    }
}

#[test]
fn never_echo_arbitrary_version_output() {
    let valid = "git version 2.55.0.windows.3";
    assert_eq!(version_label(valid), valid);
    for invalid in [
        "git version secret",
        "git version 1.2.3-private",
        "git version 1.2.3\nprivate",
        "git version 12",
    ] {
        assert!(version_label(invalid).is_empty());
    }
}
