// Offline subset replay only. A match is not transport or provenance evidence.
use std::{
    fs::{self, File},
    io::Read,
    path::Path,
    process::{Command, Stdio},
    sync::mpsc::{self, Receiver},
    time::{Duration, Instant},
};
use wait_timeout::ChildExt;

const GIT: &str = r"C:\Program Files\Git\mingw64\bin\git.exe";
const NODE: &str = r"C:\Program Files\nodejs\node.exe";
const NPM_CLI: &str = r"C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js";
const NPM_RC: &str = r"C:\Program Files\nodejs\node_modules\npm\npmrc";
const DEFAULT: &str = "https://registry.npmjs.org/";
const KEYS: [&str; 4] = ["registry", "proxy", "https-proxy", "noproxy"];
const LIMIT: Duration = Duration::from_secs(10);

type Check<T> = Result<T, ()>;

pub(super) fn proxy_ok(s: &str) -> bool {
    s.strip_prefix("http://127.0.0.1:").is_some_and(|port| {
        port.len() <= 5
            && port.bytes().all(|c| c.is_ascii_digit())
            && port.parse::<u16>().is_ok_and(|n| n != 0)
    })
}

pub(super) fn npm_valid([reg, http, https, skip]: [Option<&str>; 4]) -> bool {
    matches!(
        reg,
        None | Some(DEFAULT | "https://registry.npmmirror.com/")
    ) && http.is_none_or(proxy_ok)
        && https.is_none_or(proxy_ok)
        && skip.is_none_or(|s| {
            s.len() <= 4096
                && s.split(',')
                    .all(|v| matches!(v, "registry.npmjs.org" | "registry.npmmirror.com"))
        })
}

fn git_matches(code: i32, out: &str, expected: Option<&str>) -> Check<bool> {
    match code {
        1 if out.is_empty() => Ok(expected.is_none()),
        0 => {
            let s = out.strip_suffix('\0').ok_or(())?;
            if !s.is_empty() && !proxy_ok(s) {
                return Err(());
            }
            Ok(expected == Some(s))
        }
        _ => Err(()),
    }
}

fn npm_matches(out: &str, mut expected: [Option<&str>; 4]) -> Check<bool> {
    let mut lines = out.lines();
    let mut actual = [None; 4];
    for (i, key) in KEYS.iter().enumerate() {
        let value = lines
            .next()
            .and_then(|l| l.strip_prefix(key))
            .and_then(|s| s.strip_prefix('='))
            .ok_or(())?;
        actual[i] = match (i, value) {
            (1 | 2, "null") | (3, "") => None,
            _ => Some(value),
        };
    }
    if !out.ends_with('\n') || lines.next().is_some() || !npm_valid(actual) {
        return Err(());
    }
    expected[0].get_or_insert(DEFAULT);
    Ok(actual == expected)
}

fn bounded(input: impl Read, max: u64) -> Check<String> {
    let mut data = String::new();
    input
        .take(max + 1)
        .read_to_string(&mut data)
        .map_err(|_| ())?;
    if data.len() as u64 > max {
        return Err(());
    }
    Ok(data)
}

// Drain concurrently. No unbounded wait on a pipe, even if held open after exit.
fn capture(pipe: impl Read + Send + 'static, max: u64) -> Check<Receiver<Check<String>>> {
    let (tx, rx) = mpsc::channel();
    std::thread::Builder::new()
        .spawn(move || {
            let _ = tx.send(bounded(pipe, max));
        })
        .map_err(|_| ())?;
    Ok(rx)
}

fn execute(cmd: &mut Command, timeout: Duration) -> Check<(i32, String)> {
    let start = Instant::now();
    let remaining = || timeout.saturating_sub(start.elapsed());
    let mut child = cmd
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|_| ())?;
    let result = (|| {
        let stdout = capture(child.stdout.take().ok_or(())?, 8192)?;
        let stderr = capture(child.stderr.take().ok_or(())?, 0)?;
        stderr.recv_timeout(remaining()).map_err(|_| ())??;
        let text = stdout.recv_timeout(remaining()).map_err(|_| ())??;
        let status = child.wait_timeout(remaining()).map_err(|_| ())?.ok_or(())?;
        Ok((status.code().ok_or(())?, text))
    })();
    if result.is_err() {
        let _ = child.kill();
        let _ = child.wait_timeout(Duration::from_secs(1));
    }
    result
}

fn version(cmd: &mut Command, wanted: &str) -> Check<()> {
    let (code, text) = execute(cmd.arg("--version"), LIMIT)?;
    if code != 0 || !matches!(text.strip_prefix(wanted), Some("\n" | "\r\n")) {
        return Err(());
    }
    Ok(())
}

// Don't use inherited TEMP, cwd, PATH, user settings or redirected installation paths.
fn local(path: &Path) -> Check<()> {
    let name = path.to_str().ok_or(())?;
    if !path.starts_with(r"C:\")
        || fs::canonicalize(path).map_err(|_| ())? != Path::new(&format!(r"\\?\{name}"))
    {
        return Err(());
    }
    Ok(())
}

fn isolated<T>(run: impl FnOnce(&Path) -> Check<T>) -> Check<T> {
    if !cfg!(all(windows, target_arch = "x86_64")) {
        return Err(());
    }
    let exe = std::env::current_exe().map_err(|_| ())?;
    let base = exe.parent().ok_or(())?;
    local(base)?;
    let temp = tempfile::Builder::new()
        .prefix("replay-")
        .tempdir_in(base)
        .map_err(|_| ())?;
    let root = temp.path();
    local(root)?;
    for dir in ["work", "home", "tmp", "roaming", "local", "xdg", "cache"] {
        fs::create_dir(root.join(dir)).map_err(|_| ())?;
    }
    fs::write(root.join("empty.rc"), b"").map_err(|_| ())?;
    let result = run(root);
    temp.close().map_err(|_| ())?;
    result
}

fn command(root: &Path, exe: &str) -> Command {
    let mut c = Command::new(exe);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    c.current_dir(root.join("work"))
        .stdin(Stdio::null())
        .env_clear()
        .env("SystemRoot", r"C:\Windows")
        .env("WINDIR", r"C:\Windows")
        .env("PATH", r"C:\Windows\System32");
    for (key, dir) in [
        ("HOME", "home"),
        ("USERPROFILE", "home"),
        ("TEMP", "tmp"),
        ("TMP", "tmp"),
        ("APPDATA", "roaming"),
        ("LOCALAPPDATA", "local"),
        ("XDG_CONFIG_HOME", "xdg"),
    ] {
        c.env(key, root.join(dir));
    }
    c
}

fn git_fixture(root: &Path) -> Check<()> {
    local(Path::new(GIT))?;
    let repo = root.join("fixture.git");
    fs::create_dir(&repo).map_err(|_| ())?;
    fs::create_dir(repo.join("objects")).map_err(|_| ())?;
    fs::create_dir(repo.join("refs")).map_err(|_| ())?;
    fs::write(repo.join("HEAD"), b"ref: refs/heads/probe\n").map_err(|_| ())?;
    fs::write(repo.join("config"), b"").map_err(|_| ())
}

fn git_command(root: &Path) -> Command {
    let mut c = command(root, GIT);
    c.env("GIT_CONFIG_NOSYSTEM", "1")
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_CONFIG_GLOBAL", root.join("empty.rc"))
        .env("GIT_DIR", root.join("fixture.git"))
        .env("GIT_WORK_TREE", root.join("work"))
        .env("GIT_CEILING_DIRECTORIES", root);
    c
}

/// [GitHub, GitLab]; None = absent, Some("") = explicit empty.
pub fn git(
    global: Option<&str>,
    github: Option<&str>,
    gitlab: Option<&str>,
) -> Result<[Option<bool>; 2], ()> {
    let mut snapshot = String::new();
    for (section, value) in [
        ("[http]", global),
        (r#"[http "https://github.com"]"#, github),
        (r#"[http "https://gitlab.com"]"#, gitlab),
    ] {
        if let Some(s) = value {
            if !s.is_empty() && !proxy_ok(s) {
                return Err(());
            }
            snapshot.push_str(&format!("{section}\nproxy = {s}\n"));
        }
    }
    isolated(|root| {
        git_fixture(root)?;
        let input = root.join("snapshot.cfg");
        fs::write(&input, snapshot).map_err(|_| ())?;

        version(&mut git_command(root), "git version 2.55.0.windows.3")?;
        let query = |url: &str, expected| {
            let mut cmd = git_command(root);
            cmd.stdin(File::open(&input).map_err(|_| ())?).args([
                "config",
                "--file",
                "-",
                "--no-includes",
                "--null",
                "--get-urlmatch",
                "http.proxy",
                url,
            ]);
            let (code, text) = execute(&mut cmd, LIMIT)?;
            git_matches(code, &text, expected)
        };
        Ok([
            query("https://github.com/cli/cli.git", github.or(global)).ok(),
            query(
                "https://gitlab.com/gitlab-org/gitlab-runner.git",
                gitlab.or(global),
            )
            .ok(),
        ])
    })
}

/// Compare all four keys; absence of registry expects npm's own default.
pub fn npm(
    registry: Option<&str>,
    proxy: Option<&str>,
    https_proxy: Option<&str>,
    noproxy: Option<&str>,
) -> Result<bool, ()> {
    let values = [registry, proxy, https_proxy, noproxy];
    if !npm_valid(values) {
        return Err(());
    }
    isolated(|root| {
        for path in [NODE, NPM_CLI, NPM_RC] {
            local(Path::new(path))?;
        }
        let builtin = bounded(File::open(NPM_RC).map_err(|_| ())?, 128)?;
        if !matches!(
            builtin.trim_end(),
            r"prefix=${APPDATA}\npm" | "prefix=${APPDATA}/npm"
        ) {
            return Err(());
        }
        version(
            command(root, NODE).arg("--no-global-search-paths"),
            "v22.22.3",
        )?;
        let user = root.join("user.rc");
        let mut snapshot = String::new();
        for (key, value) in KEYS.into_iter().zip(values) {
            if let Some(s) = value {
                snapshot.push_str(&format!("{key}={s}\n"));
            }
        }
        fs::write(&user, snapshot).map_err(|_| ())?;
        let npm_cmd = || {
            let mut c = command(root, NODE);
            c.env("NO_COLOR", "1")
                .env("NPM_CONFIG_CACHE", root.join("cache"))
                .env("NPM_CONFIG_LOGS_MAX", "0")
                .env("NPM_CONFIG_OFFLINE", "true")
                .env("NPM_CONFIG_IGNORE_SCRIPTS", "true")
                .env("NPM_CONFIG_UPDATE_NOTIFIER", "false")
                .env("NPM_CONFIG_AUDIT", "false")
                .env("NPM_CONFIG_FUND", "false")
                .args([
                    "--no-global-search-paths",
                    NPM_CLI,
                    "--global",
                    "--workspaces=false",
                    "--prefix",
                ])
                .arg(root.join("work"))
                .arg("--userconfig")
                .arg(&user)
                .arg("--globalconfig")
                .arg(root.join("empty.rc"));
            c
        };
        version(&mut npm_cmd(), "10.9.8")?;
        let (code, text) = execute(npm_cmd().args(["config", "get"]).args(KEYS), LIMIT)?;
        if code != 0 {
            return Err(());
        }
        npm_matches(&text, values)
    })
}

#[cfg(test)]
mod tests;
