mod resource;
mod upgrade;

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn packs() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::write(tmp.path().join("a.pack"), [0; 128]).unwrap();
        std::fs::write(tmp.path().join("a.idx"), [0; 20]).unwrap();
        assert_eq!(pack_size(tmp.path()), 128);
    }
    #[test]
    fn reject() {
        assert!(target("file:///temp").is_err());
        assert!(target("github").is_ok());
    }
}
use crate::{cmd, Result};
use serde::Serialize;
use std::{
    env, fs,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::Mutex,
    time::{Duration, Instant},
};
use wait_timeout::ChildExt;
// Get a ticket before queuing the worker. A stop invalidates both queued and
// running work; starting a delayed worker must never clear a previous stop.
#[derive(Default)]
struct Jobs {
    pending: Vec<(String, Option<u16>)>,
    ticket: u32,
    active: Option<u32>,
}
impl Jobs {
    // Validate before queuing any network work. Reverse for ordered, single-use pop().
    fn authorize(&mut self, mut plan: Vec<(String, Option<u16>)>, approved: bool) -> Result<u32> {
        if self.active.is_some() || plan.is_empty() || plan.len() > 12 {
            return Err("实验队列不可用".into());
        }
        let mut stages = plan.len();
        for (id, port) in &plan {
            if *port == Some(0) {
                return Err("端口无效".into());
            }
            let heavy = match id.as_str() {
                "github-refs" | "gitlab-refs" => false,
                "github" | "gitlab" => true,
                _ => match package(id)? {
                    Package::Resource(_) => false,
                    Package::Upgrade(_) => {
                        stages += 1;
                        true
                    }
                    _ => true,
                },
            };
            if (heavy && !approved) || stages > 12 {
                return Err("请核对下载范围和轮数".into());
            }
        }
        self.cancel();
        plan.reverse();
        self.pending = plan;
        Ok(self.ticket)
    }
    fn consume(&mut self, ticket: u32, id: &str, port: Option<u16>) -> Result<()> {
        if !self
            .pending
            .last()
            .is_some_and(|(name, p)| name == id && *p == port)
        {
            return Err("已取消".into());
        }
        self.enter(ticket)?;
        self.pending.pop();
        Ok(())
    }
    fn enter(&mut self, ticket: u32) -> Result<()> {
        if ticket != self.ticket {
            return Err("已取消".into());
        }
        if self.active.is_some() {
            return Err("已有测速任务".into());
        }
        self.active = Some(ticket);
        Ok(())
    }
    fn cancel(&mut self) {
        self.pending.clear();
        self.ticket = self.ticket.wrapping_add(1);
    }
    fn check(&self, elapsed: Duration, limit: Duration) -> Result<()> {
        if self.active.is_some_and(|t| t != self.ticket) {
            return Err("已取消".into());
        }
        if elapsed >= limit {
            return Err("测速超时".into());
        }
        Ok(())
    }
}
static JOBS: Mutex<Jobs> = Mutex::new(Jobs {
    pending: Vec::new(),
    ticket: 0,
    active: None,
});
fn jobs() -> std::sync::MutexGuard<'static, Jobs> {
    JOBS.lock().unwrap_or_else(|err| err.into_inner())
}
pub fn ticket(plan: Vec<(String, Option<u16>)>, approved: bool) -> Result<u32> {
    jobs().authorize(plan, approved)
}
pub fn cancel() {
    jobs().cancel();
}
fn check_cancel() -> Result<()> {
    jobs().check(Duration::ZERO, Duration::MAX)
}
fn pack_size(dir: &Path) -> u64 {
    fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| e.path().extension().is_some_and(|s| s == "pack"))
        .filter_map(|f| f.metadata().ok())
        .map(|m| m.len())
        .sum()
}
fn target(id: &str) -> Result<&'static str> {
    match id {
        "github" | "github-refs" => Ok("https://github.com/cli/cli.git"),
        "gitlab" | "gitlab-refs" => Ok("https://gitlab.com/gitlab-org/gitlab-runner.git"),
        _ => Err("仅支持预设公开仓库".into()),
    }
}
#[derive(Serialize, Debug)]
pub struct Sample {
    #[serde(skip_serializing_if = "Option::is_none")]
    npm: Option<&'static str>,
    ms: u64,
    bytes: u64,
    port: Option<u16>,
    verified: bool,
    commit: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    start: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    setup_ms: Option<u64>,
}
struct Guard;
impl Drop for Guard {
    fn drop(&mut self) {
        jobs().active = None;
    }
}
// The shallow boundary is an artifact identifier, not route evidence.
fn git_identity(raw: &str) -> &str {
    let mut lines = raw.lines();
    let oid = lines.next().unwrap_or_default();
    if matches!(oid.len(), 40 | 64)
        && oid.bytes().all(|c| c.is_ascii_hexdigit())
        && lines.next().is_none()
    {
        oid
    } else {
        ""
    }
}

// ls-remote must return exactly one HEAD, never pass through arbitrary stdout.
fn parse_head(raw: &str) -> Option<&str> {
    let mut lines = raw.lines();
    let oid = lines.next()?.strip_suffix("\tHEAD")?;
    (lines.next().is_none() && !git_identity(oid).is_empty() && oid.bytes().any(|b| b != b'0'))
        .then_some(oid)
}

// A non-loopback address cannot prove a negative (no proxy in the path).
fn proxy_peer(peer: &str, port: Option<u16>) -> bool {
    port.is_some_and(|n| n != 0 && peer == format!("127.0.0.1:{n}"))
}

fn measure(id: &str, port: Option<u16>, limit: Duration) -> Result<Sample> {
    if port == Some(0) {
        return Err("请先选择有效端口".into());
    }
    let tmp = tempfile::tempdir().map_err(|_| "临时目录创建失败")?;
    let path = tmp.path();
    let proxy = port
        .map(|n| format!("http://127.0.0.1:{n}"))
        .unwrap_or_default();
    let Ok(url) = target(id) else {
        return download(package(id)?, port, &proxy, path, limit);
    };
    let log = path.join("git.log");
    let mut c = cmd("git.exe");
    isolate(&mut c, path);
    c.env("GIT_CONFIG_NOSYSTEM", "1")
        .env("GIT_CONFIG_GLOBAL", "NUL")
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_CEILING_DIRECTORIES", path.parent().unwrap_or(path))
        .args([
            "-c",
            "credential.helper=",
            "-c",
            "http.sslBackend=schannel",
            "-c",
            "http.followRedirects=false",
            "-c",
            &format!("http.proxy={proxy}"),
        ])
        .stderr(fs::File::create(&log).map_err(|_| "临时文件不可用")?);
    if id.ends_with("-refs") {
        let head = path.join("head");
        c.args(["ls-remote", "--exit-code", url, "HEAD"])
            .stdout(fs::File::create(&head).map_err(|_| "临时文件不可用")?);
        let ms = execute(c, &log, limit.min(Duration::from_secs(15)), "Git")?;
        let output = fs::read_to_string(head).map_err(|_| "无法确认远端 HEAD")?;
        let commit = parse_head(&output).ok_or("无法确认远端 HEAD")?.to_owned();
        return Ok(Sample {
            npm: None,
            start: None,
            setup_ms: None,
            ms,
            port,
            bytes: 0,
            verified: false,
            commit,
        });
    }
    c.args([
        "clone",
        "--depth=1",
        "--no-checkout",
        "--no-tags",
        "--quiet",
        "--",
        url,
        "repo",
    ]);
    let ms = execute(c, &log, limit, "Git")?;
    let bytes = pack_size(&path.join("repo/.git/objects/pack"));
    if bytes == 0 {
        return Err("未生成可测量的 pack".into());
    }
    let boundary = fs::read_to_string(path.join("repo/.git/shallow")).unwrap_or_default();
    let commit = git_identity(&boundary).to_owned();
    // A successful clone can span multiple requests. Never infer a route from an attempt.
    let verified = false;
    Ok(Sample {
        npm: None,
        start: None,
        setup_ms: None,
        bytes,
        ms,
        port,
        verified,
        commit,
    })
}
pub fn run(id: &str, port: Option<u16>, ticket: u32) -> Result<Sample> {
    jobs().consume(ticket, id, port)?;
    let _guard = Guard;
    let sample = measure(id, port, Duration::from_secs(120))?;
    check_cancel()?;
    Ok(sample)
}
#[test]
#[ignore = "downloads public sources"]
fn network() {
    for id in ["github", "gitlab"] {
        for port in [None, Some(7897)] {
            println!(
                "{id} {port:?} {:?}",
                run(id, port, ticket(vec![(id.into(), port)], true).unwrap())
            );
        }
    }
}
#[test]
#[ignore = "starts git"]
fn timeout() {
    assert_eq!(
        measure("github", None, Duration::ZERO).unwrap_err(),
        "测速超时"
    )
}
#[test]
fn package_targets_are_fixed() {
    assert!(package("claude").is_ok());
    assert!(package("npm --prefix=.").is_err());
    assert!(package("https://example.org").is_err());
}

fn isolate(c: &mut Command, path: &Path) {
    c.env_clear();
    for key in [
        "PATH",
        "SYSTEMROOT",
        "WINDIR",
        "TEMP",
        "TMP",
        "COMSPEC",
        "PATHEXT",
        "SystemDrive",
    ] {
        if let Some(v) = env::var_os(key) {
            c.env(key, v);
        }
    }
    c.current_dir(path)
        .env("HOME", path)
        .env("USERPROFILE", path)
        .env("APPDATA", path)
        .env("LOCALAPPDATA", path)
        .env("TEMP", path)
        .env("TMP", path)
        .stdin(Stdio::null())
        .stdout(Stdio::null());
}
fn execute(mut c: Command, log: &Path, limit: Duration, name: &str) -> Result<u64> {
    check_cancel()?;
    let now = Instant::now();
    let mut child = c
        .spawn()
        .map_err(|_| format!("无法启动 {name}，请检查 PATH"))?;
    let status = loop {
        let status = jobs().check(now.elapsed(), limit);
        if let Err(reason) = status {
            let _ = cmd("taskkill.exe")
                .args(["/PID", &child.id().to_string(), "/T", "/F"])
                .output();
            let _ = child.kill();
            let _ = child.wait();
            return Err(reason);
        }
        match child.wait_timeout(Duration::from_millis(150)) {
            Ok(Some(s)) => break s,
            Ok(None) => (),
            Err(_) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("无法等待测速进程".into());
            }
        }
    };
    let elapsed = now.elapsed();
    jobs().check(elapsed, limit)?;
    let ms = (elapsed.as_millis() as u64).max(1);
    if name == "Node.js / npm" && status.code() == Some(86) {
        return Err("已阻止非预设请求或子进程".into());
    }
    if name == "Node.js / npm" && status.code() == Some(87) {
        return Err(UNSUPPORTED_NPM.into());
    }
    if !status.success() {
        let raw = fs::read_to_string(log).unwrap_or_default().to_lowercase();
        return Err(if raw.contains("resolve") {
            "域名解析失败"
        } else if raw.contains("certificate") || raw.contains("schannel") {
            "TLS 连接失败"
        } else if raw.contains("connect") {
            "连接失败，请检查网络或端口"
        } else if raw.contains("403") {
            "服务器拒绝访问"
        } else {
            "请求失败，请检查工具版本和网络"
        }
        .into());
    }
    Ok(ms)
}
#[derive(Clone, Copy)]
enum Package {
    Npm(&'static str, &'static str),
    Upgrade(&'static str),
    Pip,
    Conda,
    Resource(resource::Resource),
}
fn package(id: &str) -> Result<Package> {
    match id {
        "claude" => Ok(Package::Npm(CLAUDE, crate::sources::NPM)),
        "claude-mirror" => Ok(Package::Npm(CLAUDE, crate::sources::MIRROR)),
        "claude-upgrade" => Ok(Package::Upgrade(crate::sources::NPM)),
        "claude-upgrade-mirror" => Ok(Package::Upgrade(crate::sources::MIRROR)),
        "codex" => Ok(Package::Npm("@openai/codex", crate::sources::NPM)),
        "codex-mirror" => Ok(Package::Npm("@openai/codex", crate::sources::MIRROR)),
        "gemini" => Ok(Package::Npm("@google/gemini-cli", crate::sources::NPM)),
        "gemini-mirror" => Ok(Package::Npm("@google/gemini-cli", crate::sources::MIRROR)),
        "pip" => Ok(Package::Pip),
        "conda" => Ok(Package::Conda),
        "pnpm-meta" => Ok(Package::Resource(resource::Resource::Pnpm)),
        "uv-meta" => Ok(Package::Resource(resource::Resource::Uv)),
        "cargo-index" => Ok(Package::Resource(resource::Resource::Cargo)),
        _ => Err("仅支持预设公开目标".into()),
    }
}
// Mirrors rewrite tarball URLs. Compare installed paths, versions and npm integrity
// metadata in deterministic order, never including a URL in the result.
fn npm_identity(lock: &[u8], package: &str, version: &str) -> Result<String> {
    installed_identity(lock, &[(package, version)])
}
fn installed_identity(lock: &[u8], required: &[(&str, &str)]) -> Result<String> {
    use sha2::{Digest, Sha256};
    let lock: serde_json::Value = serde_json::from_slice(lock).map_err(|_| "安装清单无效")?;
    let packages = lock["packages"].as_object().ok_or("安装清单不完整")?;
    let mut installed = std::collections::BTreeMap::new();
    for (path, meta) in packages {
        if path.is_empty() {
            continue;
        }
        let v = meta["version"]
            .as_str()
            .filter(|s| !s.is_empty())
            .ok_or("缺少依赖版本")?;
        let integrity = meta["integrity"]
            .as_str()
            .filter(|s| !s.trim().is_empty())
            .ok_or("缺少依赖完整性信息")?;
        installed.insert(path, (v, integrity));
    }
    for &(package, version) in required {
        if installed
            .get(&format!("node_modules/{package}"))
            .map(|i| i.0)
            != Some(version)
        {
            return Err("目标包与安装清单不一致".into());
        }
    }
    let canonical = serde_json::to_vec(&installed).map_err(|_| "无法核对安装清单")?;
    Ok(Sha256::digest(canonical)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect())
}
fn fingerprint(data: &[u8]) -> String {
    use std::hash::{DefaultHasher, Hasher};
    let mut h = DefaultHasher::new();
    h.write(data);
    format!("{:016x}", h.finish())
}
fn request_command(program: &Path, path: &Path, proxy: &str, log: &Path) -> Result<Command> {
    let mut c = cmd(program.to_str().ok_or("无效路径")?);
    isolate(&mut c, path);
    c.stderr(fs::File::create(log).map_err(|_| "无法创建日志")?);
    if !proxy.is_empty() {
        c.env("HTTP_PROXY", proxy).env("HTTPS_PROXY", proxy);
    } else {
        c.env("NO_PROXY", "*");
    }
    Ok(c)
}

const CLAUDE: &str = "@anthropic-ai/claude-code";
const UNSUPPORTED_NPM: &str = "Node 与随附 npm 版本组合未经验证，暂不运行";
struct Npm<'a> {
    version: &'static str,
    node: PathBuf,
    path: PathBuf,
    registry: &'a str,
    proxy: &'a str,
}
impl<'a> Npm<'a> {
    fn new(path: &Path, registry: &'a str, proxy: &'a str) -> Result<Self> {
        let node = crate::session::find("node.exe").ok_or("未在 PATH 找到 Node.js / npm")?;
        let manifest = node
            .parent()
            .ok_or(UNSUPPORTED_NPM)?
            .join("node_modules/npm/package.json");
        let info: serde_json::Value =
            serde_json::from_slice(&fs::read(manifest).map_err(|_| UNSUPPORTED_NPM)?)
                .map_err(|_| UNSUPPORTED_NPM)?;
        // The preload rechecks this version against both the running Node and the actual npm.
        let version = match info["version"].as_str() {
            Some("10.9.8") => "10.9.8",
            Some("10.9.9") => "10.9.9",
            _ => return Err(UNSUPPORTED_NPM.into()),
        };
        Ok(Self {
            node,
            version,
            path: path.to_owned(),
            registry,
            proxy,
        })
    }
    fn init(&self) -> Result<()> {
        let path = &self.path;
        fs::write(
            path.join("package.json"),
            r#"{"name":"ft-lab","private":true}"#,
        )
        .map_err(|_| "无法初始化隔离项目".into())
    }
    fn command(&self, log: &Path, cache: &Path) -> Result<Command> {
        let path = &self.path;
        let proxy = self.proxy;
        let mut c = request_command(&self.node, path, proxy, log)?;
        let cli = self
            .node
            .parent()
            .ok_or("Node 路径无效")?
            .join("node_modules/npm/bin/npm-cli.js");
        if !cli.is_file() {
            return Err("未找到 Node 随附的 npm-cli.js".into());
        }
        let guard = path.join("registry-guard.cjs");
        fs::write(&guard, include_bytes!("bench/registry-guard.cjs"))
            .map_err(|_| "无法初始化请求限制")?;
        c.args(["--no-global-search-paths", "--require"])
            .arg(guard)
            .arg(cli)
            .env("FT_NPM_VERSION", self.version)
            .env("FT_REGISTRY", self.registry)
            .env("FT_PROXY", proxy)
            .env("npm_config_userconfig", path.join("user.rc"))
            .env("npm_config_globalconfig", path.join("global.rc"))
            .env("npm_config_cache", cache)
            .env("npm_config_prefix", path.join("prefix"))
            .args([
                "install",
                "--ignore-scripts",
                "--include=optional",
                "--no-fund",
                "--no-audit",
                "--fetch-retries=0",
                &format!("--registry={}", self.registry),
                "--package-lock=true",
                "--bin-links=false",
                "--no-update-notifier",
                "--workspaces=false",
                "--global=false",
                "--prefix",
            ])
            .arg(path);
        if !proxy.is_empty() {
            c.env("npm_config_https_proxy", proxy)
                .env("npm_config_proxy", proxy);
        }
        Ok(c)
    }
    fn peer(&self, cache: &Path, port: Option<u16>) -> bool {
        port.is_some_and(|p| p != 0 && self.proxy == format!("http://127.0.0.1:{p}"))
            && fs::read(cache.join("ft-peer")).is_ok_and(|v| v == b"1")
    }
    fn cold(
        &self,
        package: &str,
        port: Option<u16>,
        limit: Duration,
        execute: impl FnOnce(Command, &Path, Duration, &str) -> Result<u64>,
    ) -> Result<Sample> {
        let path = &self.path;
        let log = path.join("request.log");
        let mut c = self.command(&log, &path.join("cache"))?;
        self.init()?;
        c.arg(package);
        let ms = execute(c, &log, limit, "Node.js / npm")?;
        let root = path.join("node_modules");
        let meta = fs::read(root.join(package).join("package.json")).map_err(|_| "未安装目标包")?;
        let info: serde_json::Value = serde_json::from_slice(&meta).map_err(|_| "包信息无效")?;
        let version = info["version"].as_str().ok_or("版本未知")?;
        if !version.bytes().all(|b| b.is_ascii_digit() || b == b'.') {
            return Err("非稳定版本".into());
        }
        // npm may report success even if the large native optional package failed.
        let platform = if cfg!(target_arch = "aarch64") {
            "win32-arm64"
        } else {
            "win32-x64"
        };
        let dependency = match package {
            "@google/gemini-cli" => "@lydell/node-pty",
            "@openai/codex" => "@openai/codex",
            CLAUDE => CLAUDE,
            _ => return Err("未知平台包".into()),
        };
        let native = format!("{dependency}-{platform}");
        if package == CLAUDE {
            upgrade::check_claude(path, version, &native)?;
        }
        if info["optionalDependencies"].get(&native).is_some()
            && !root.join(&native).join("package.json").is_file()
        {
            return Err("平台包下载不完整，不纳入对比".into());
        }
        // Use npm's installed tree, not the project lock with uninstalled optional packages.
        let lock = fs::read(root.join(".package-lock.json")).map_err(|_| "缺少实际安装清单")?;
        let digest = if package == CLAUDE {
            installed_identity(&lock, &[(package, version), (&native, version)])?
        } else {
            npm_identity(&lock, package, version)?
        };
        Ok(Sample {
            npm: Some(self.version),
            ms,
            port,
            bytes: 0,
            verified: self.peer(&path.join("cache"), port),
            commit: format!("{version} · {digest}"),
            start: None,
            setup_ms: None,
        })
    }
}

fn download(
    pkg: Package,
    port: Option<u16>,
    proxy: &str,
    path: &Path,
    limit: Duration,
) -> Result<Sample> {
    let (exe, name) = match pkg {
        Package::Npm(package, registry) => {
            return Npm::new(path, registry, proxy)?.cold(package, port, limit, execute)
        }
        Package::Upgrade(registry) => {
            let npm = Npm::new(path, registry, proxy).map_err(|e| format!("准备阶段：{e}"))?;
            return upgrade::run(&npm, port, limit, execute);
        }
        Package::Resource(task) => return task.run(port, proxy, path, limit),
        Package::Pip => ("python.exe", "Python / pip"),
        Package::Conda => ("curl.exe", "Windows curl"),
    };
    let program = crate::session::find(exe).ok_or_else(|| format!("未在 PATH 找到 {name}"))?;
    let log = path.join("request.log");
    let mut c = request_command(&program, path, proxy, &log)?;
    let pip = matches!(pkg, Package::Pip);
    if pip {
        c.env("PIP_CONFIG_FILE", "nul").args([
            "-I",
            "-m",
            "pip",
            "download",
            "--disable-pip-version-check",
            "--no-input",
            "--no-cache-dir",
            "--only-binary=:all:",
            "--no-deps",
            "--retries=0",
            "--timeout=45",
            "--index-url=https://pypi.org/simple",
            "numpy",
        ]);
        if port.is_some() {
            c.args(["--proxy", proxy]);
        }
    } else {
        c.args([
            "-q",
            "--silent",
            "--show-error",
            "--fail",
            "--proxy",
            proxy,
            "--output",
            "index.bz2",
            "--write-out",
            "%{remote_ip}:%{remote_port}",
            "https://repo.anaconda.com/pkgs/main/win-64/current_repodata.json.bz2",
        ])
        .stdout(fs::File::create(path.join("peer")).map_err(|_| "无法记录首跳")?);
    }
    let ms = execute(c, &log, limit, name)?;
    let mut verified = false;
    let f = if pip {
        fs::read_dir(path)
            .map_err(|_| "下载目录不可用")?
            .flatten()
            .map(|e| e.path())
            .find(|p| p.extension().is_some_and(|e| e == "whl"))
            .ok_or("未下载到 wheel")?
    } else {
        let peer = fs::read_to_string(path.join("peer")).unwrap_or_default();
        verified = proxy_peer(&peer, port);
        path.join("index.bz2")
    };
    let data = fs::read(f).map_err(|_| "下载产物不可读")?;
    if !data.starts_with(if pip {
        b"PK".as_slice()
    } else {
        b"BZh".as_slice()
    }) {
        return Err("下载产物格式错误".into());
    }
    let (commit, bytes) = (fingerprint(&data), data.len() as u64);
    Ok(Sample {
        npm: None,
        start: None,
        setup_ms: None,
        ms,
        bytes,
        commit,
        verified,
        port,
    })
}
#[test]
#[ignore = "downloads public packages"]
fn lab_network() {
    let mut failed = false;
    for id in env::var("FT_TARGETS")
        .unwrap_or_else(|_| "pip,conda,claude".into())
        .split(',')
    {
        for port in [Some(7897), None] {
            let result = run(id, port, ticket(vec![(id.into(), port)], true).unwrap());
            println!("{id} {port:?} {result:?}");
            failed |= result.is_err();
        }
    }
    assert!(!failed);
}

#[test]
fn npm_identity_is_independent_of_registry_but_not_payload() {
    let lock = br#"{"packages":{"node_modules/a":{"version":"1.2.3","resolved":"https://registry.npmjs.org/a.tgz","integrity":"sha512-example"},"node_modules/a-win32":{"version":"1.2.3","integrity":"sha512-platform"}}}"#;
    let raw = std::str::from_utf8(lock).unwrap();
    let sig = npm_identity(lock, "a", "1.2.3").unwrap();
    assert_eq!(
        sig,
        npm_identity(
            raw.replace("npmjs.org", "npmmirror.com").as_bytes(),
            "a",
            "1.2.3"
        )
        .unwrap()
    );
    for change in [
        raw.replace("platform", "other"),
        raw.replace("a-win32", "a-linux"),
        raw.replace("1.2.3\",\"integrity", "1.2.2\",\"integrity"),
    ] {
        assert_ne!(sig, npm_identity(change.as_bytes(), "a", "1.2.3").unwrap());
    }
    assert!(npm_identity(lock, "b", "1.2.3").is_err());
    assert!(npm_identity(lock, "a", "1.2.4").is_err());
    assert!(npm_identity(raw.replace("sha512-platform", "").as_bytes(), "a", "1.2.3").is_err());
}
#[test]
fn only_fixed_mirrors_are_selectable() {
    for id in ["codex", "claude", "gemini"] {
        assert!(package(&format!("{id}-mirror")).is_ok());
    }
    for id in [
        "pip-mirror",
        "claude-mirror-mirror",
        "claude-https://example.org",
    ] {
        assert!(package(id).is_err());
    }
}

#[test]
fn upgrade_targets_are_fixed() {
    for (id, registry) in [
        ("claude-upgrade", crate::sources::NPM),
        ("claude-upgrade-mirror", crate::sources::MIRROR),
    ] {
        assert!(
            matches!(package(id), Ok(Package::Upgrade(r)) if r == registry),
            "{id}"
        );
    }
    for id in [
        "claude-mirror-upgrade",
        "claude-upgrade-mirror-mirror",
        "codex-upgrade",
        "claude-upgrade@latest",
        "claude-upgrade --registry=https://example.org",
    ] {
        assert!(package(id).is_err(), "{id}");
    }
}

#[test]
fn cancelled_queue_and_late_completion_do_not_qualify() {
    let mut state = Jobs::default();
    let ticket = state.ticket;
    state.cancel();
    assert_eq!(state.enter(ticket).unwrap_err(), "已取消");
    state.enter(state.ticket).unwrap();
    assert!(state.enter(state.ticket).is_err());
    let limit = Duration::from_secs(120);
    assert!(state.check(Duration::ZERO, limit).is_ok());
    assert_eq!(
        state
            .check(limit + Duration::from_millis(1), limit)
            .unwrap_err(),
        "测速超时"
    );
    state.cancel();
    assert_eq!(state.check(Duration::ZERO, limit).unwrap_err(), "已取消");
}

#[test]
fn git_identity_requires_one_unambiguous_full_object_id() {
    let a = "a".repeat(40);
    let b = "b".repeat(64);
    assert_eq!(git_identity(&format!("{a}\n")), a);
    assert_eq!(git_identity(&format!("{b}\r\n")), b);
    for input in [
        "",
        "abc12345",
        &format!("{a}\n{a}\n"),
        &format!("{b}:"),
        &format!(" {a}"),
        &"g".repeat(40),
    ] {
        assert_eq!(git_identity(input), "");
    }
}
#[test]
fn only_an_exact_proxy_peer_is_an_observation_not_a_direct_route() {
    for peer in [
        "remote:443",
        "203.0.113.9:443",
        "[::1]:443",
        "127.0.0.1:7897\n",
        "127.0.0.1:78970",
    ] {
        assert!(!proxy_peer(peer, None));
        assert!(!proxy_peer(peer, Some(7897)));
    }
    assert!(!proxy_peer("127.0.0.1:7897", None));
    assert!(proxy_peer("127.0.0.1:7897", Some(7897)));
}

#[test]
fn ref_checks_only_accept_one_public_head() {
    for name in ["github", "gitlab"] {
        let id = format!("{name}-refs");
        assert_eq!(target(&id).unwrap(), target(name).unwrap());
    }
    for id in ["other-refs", "github-refs-refs", "file:///repo-refs"] {
        assert!(target(id).is_err());
    }
    for n in [40, 64] {
        let oid = "f".repeat(n);
        let line = format!("{oid}\tHEAD\r\n");
        assert_eq!(parse_head(&line), Some(oid.as_str()));
        for bad in [
            format!("{line}{line}"),
            format!("{oid}\trefs/heads/main"),
            format!("bad\n{line}"),
            format!("{}\tHEAD", "0".repeat(n)),
            format!("{oid}\tHEAD\tsecret"),
            "foo\tHEAD".into(),
        ] {
            assert_eq!(parse_head(&bad), None);
        }
    }
}
#[test]
fn resource_presets_require_exact_content_and_success() {
    for (id, data) in [
        ("pnpm-meta", r#"{"name":"pnpm","version":"1.2.3"}"#),
        ("uv-meta", r#"{"info":{"name":"idna","version":"1.2.3"}}"#),
        (
            "cargo-index",
            r#"{"name":"serde","vers":"1.2.3","cksum":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}"#,
        ),
    ] {
        let Package::Resource(task) = package(id).unwrap() else {
            panic!()
        };
        assert!(task.accepts(data.as_bytes(), "200"));
        assert!(!task.accepts(data.as_bytes(), "302"));
        assert!(!task.accepts(data.replace("1.2.3", "").as_bytes(), "200"));
        assert!(!task.accepts(b"<html>", "200"));
        assert!(!task.accepts(br#"{"name":"other","version":"1"}"#, "200"));
        assert!(!task.accepts(&vec![0; 4194305], "200"));
        let tmp = tempfile::tempdir().unwrap();
        let cmd = task
            .command(tmp.path(), "", &tmp.path().join("log"))
            .unwrap();
        let args = cmd
            .get_args()
            .map(|s| s.to_str().unwrap())
            .collect::<Vec<_>>();
        assert_eq!(args[0], "-q");
        assert!(!args.contains(&"--location"));
        assert!(args.windows(2).any(|v| v == ["--proxy", ""]));
        assert_eq!(args.iter().filter(|s| s.starts_with("https://")).count(), 1);
        assert_eq!(cmd.get_current_dir(), Some(tmp.path()));
    }
    for id in [
        "cargo",
        "pnpm",
        "cmd",
        "browser",
        "uv-meta-mirror",
        "https://private.invalid/",
    ] {
        assert!(package(id).is_err());
    }
}
#[test]
fn batch_budget_binds_the_exact_sequence_and_expires() {
    let mut state = Jobs::default();
    let item = |id: &str| (id.to_owned(), Some(7897));
    for id in [
        "github",
        "gitlab",
        "claude",
        "gemini-mirror",
        "pip",
        "conda",
        "claude-upgrade",
    ] {
        assert!(state.authorize(vec![item(id)], false).is_err());
    }
    for id in ["private.invalid", "github-refs-extra"] {
        assert!(state.authorize(vec![item(id)], true).is_err());
    }
    assert!(state.authorize(vec![], true).is_err());
    assert!(state
        .authorize(vec![item("github-refs"); 13], false)
        .is_err());
    assert!(state
        .authorize(vec![item("claude-upgrade-mirror"); 7], true)
        .is_err());
    assert!(state
        .authorize(vec![("github".into(), Some(0))], true)
        .is_err());
    let a = state.authorize(vec![item("github-refs")], false).unwrap();
    let b = state
        .authorize(vec![item("claude-upgrade"); 6], true)
        .unwrap();
    assert!(state.consume(a, "github-refs", Some(7897)).is_err());
    assert!(state.consume(b, "pip", Some(7897)).is_err());
    assert!(state.consume(b, "claude-upgrade", None).is_err());
    for _ in 0..6 {
        state.consume(b, "claude-upgrade", Some(7897)).unwrap();
        assert!(state.authorize(vec![item("uv-meta")], false).is_err());
        state.active = None;
    }
    assert!(state.consume(b, "claude-upgrade", Some(7897)).is_err());
    let c = state.authorize(vec![item("uv-meta")], false).unwrap();
    state.cancel();
    assert!(state.consume(c, "uv-meta", Some(7897)).is_err());
}
