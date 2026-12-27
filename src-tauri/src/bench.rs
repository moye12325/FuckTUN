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
    path::Path,
    process::{Command, Stdio},
    sync::atomic::{AtomicBool, Ordering},
    time::{Duration, Instant},
};
use wait_timeout::ChildExt;
pub static STOP: AtomicBool = AtomicBool::new(false);
static RUNNING: AtomicBool = AtomicBool::new(false);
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
        "github" => Ok("https://github.com/cli/cli.git"),
        "gitlab" => Ok("https://gitlab.com/gitlab-org/gitlab-runner.git"),
        _ => Err("仅支持预设公开仓库".into()),
    }
}
#[derive(Serialize, Debug)]
pub struct Sample {
    ms: u64,
    bytes: u64,
    port: Option<u16>,
    verified: bool,
    commit: String,
}
struct Guard;
impl Drop for Guard {
    fn drop(&mut self) {
        RUNNING.store(false, Ordering::SeqCst)
    }
}
fn measure(id: &str, port: Option<u16>, limit: Duration) -> Result<Sample> {
    if port == Some(0) {
        return Err("请先选择有效端口".into());
    }
    if RUNNING.swap(true, Ordering::SeqCst) {
        return Err("已有测速任务".into());
    }
    let _guard = Guard;
    STOP.store(false, Ordering::SeqCst);
    let tmp = tempfile::tempdir().map_err(|_| "临时目录创建失败")?;
    let path = tmp.path();
    let proxy = port
        .map(|n| format!("http://127.0.0.1:{n}"))
        .unwrap_or_default();
    if !matches!(id, "github" | "gitlab") {
        return download(package(id)?, port, &proxy, path, limit);
    }
    let url = target(id)?;
    let trace = path.join("trace.txt");
    let log = path.join("git.log");
    let mut c = cmd("git.exe");
    isolate(&mut c, path);
    c.env("GIT_CONFIG_NOSYSTEM", "1")
        .env("GIT_CONFIG_GLOBAL", "NUL")
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_TRACE_CURL", &trace)
        .env("GIT_TRACE_CURL_NO_DATA", "1")
        .env("GIT_CEILING_DIRECTORIES", path.parent().unwrap_or(path))
        .args([
            "-c",
            "credential.helper=",
            "-c",
            "http.sslBackend=schannel",
            "-c",
            &format!("http.proxy={proxy}"),
            "clone",
            "--depth=1",
            "--no-checkout",
            "--no-tags",
            "--quiet",
            "--",
            url,
            "repo",
        ])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(fs::File::create(&log).map_err(|_| "临时文件不可用")?);
    let ms = execute(c, &log, limit, "Git")?;
    let bytes = pack_size(&path.join("repo/.git/objects/pack"));
    if bytes == 0 {
        return Err("未生成可测量的 pack".into());
    }
    let raw = fs::read_to_string(trace).unwrap_or_default();
    let verified = raw
        .lines()
        .find_map(|l| l.split_once("Trying "))
        .is_some_and(|(_, s)| match port {
            Some(n) => s.starts_with(&format!("127.0.0.1:{n}...")),
            None => s.contains(":443...") && !s.starts_with("127."),
        });
    let commit = fs::read_to_string(path.join("repo/.git/shallow"))
        .unwrap_or_default()
        .chars()
        .take(8)
        .filter(|c| c.is_ascii_hexdigit())
        .collect();
    Ok(Sample {
        bytes,
        ms,
        port,
        verified,
        commit,
    })
}
pub fn run(id: &str, port: Option<u16>) -> Result<Sample> {
    measure(id, port, Duration::from_secs(120))
}
#[test]
#[ignore = "downloads public sources"]
fn network() {
    for id in ["github", "gitlab"] {
        for port in [None, Some(7897)] {
            println!("{id} {port:?} {:?}", run(id, port));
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
    let now = Instant::now();
    let mut child = c
        .spawn()
        .map_err(|_| format!("无法启动 {name}，请检查 PATH"))?;
    let status = loop {
        let cancel = STOP.load(Ordering::SeqCst);
        if cancel || now.elapsed() >= limit {
            let _ = cmd("taskkill.exe")
                .args(["/PID", &child.id().to_string(), "/T", "/F"])
                .output();
            let _ = child.kill();
            let _ = child.wait();
            return Err(if cancel { "已取消" } else { "测速超时" }.into());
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
    let ms = (now.elapsed().as_millis() as u64).max(1);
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
    Pip,
    Conda,
}
fn package(id: &str) -> Result<Package> {
    match id {
        "claude" => Ok(Package::Npm(
            "@anthropic-ai/claude-code",
            crate::sources::NPM,
        )),
        "claude-mirror" => Ok(Package::Npm(
            "@anthropic-ai/claude-code",
            crate::sources::MIRROR,
        )),
        "codex" => Ok(Package::Npm("@openai/codex", crate::sources::NPM)),
        "codex-mirror" => Ok(Package::Npm("@openai/codex", crate::sources::MIRROR)),
        "gemini" => Ok(Package::Npm("@google/gemini-cli", crate::sources::NPM)),
        "gemini-mirror" => Ok(Package::Npm("@google/gemini-cli", crate::sources::MIRROR)),
        "pip" => Ok(Package::Pip),
        "conda" => Ok(Package::Conda),
        _ => Err("仅支持预设公开目标".into()),
    }
}
// Mirrors rewrite tarball URLs. Compare installed paths, versions and npm integrity
// metadata in deterministic order, never including a URL in the result.
fn npm_identity(lock: &[u8], package: &str, version: &str) -> Result<String> {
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
    if installed
        .get(&format!("node_modules/{package}"))
        .map(|i| i.0)
        != Some(version)
    {
        return Err("目标包与安装清单不一致".into());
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
fn download(
    pkg: Package,
    port: Option<u16>,
    proxy: &str,
    path: &Path,
    limit: Duration,
) -> Result<Sample> {
    let log = path.join("request.log");
    let (exe, name) = match pkg {
        Package::Npm(..) => ("node.exe", "Node.js / npm"),
        Package::Pip => ("python.exe", "Python / pip"),
        Package::Conda => ("curl.exe", "Windows curl"),
    };
    let program = crate::session::find(exe).ok_or_else(|| format!("未在 PATH 找到 {name}"))?;
    let mut c = cmd(program.to_str().ok_or("无效路径")?);
    isolate(&mut c, path);
    c.stderr(fs::File::create(&log).map_err(|_| "无法创建日志")?);
    if port.is_some() {
        c.env("HTTP_PROXY", proxy).env("HTTPS_PROXY", proxy);
    } else {
        c.env("NO_PROXY", "*");
    }
    match pkg {
        Package::Npm(package, registry) => {
            let cli = program
                .parent()
                .ok_or("Node 路径无效")?
                .join("node_modules/npm/bin/npm-cli.js");
            if !cli.is_file() {
                return Err("未找到 Node 随附的 npm-cli.js".into());
            }
            fs::write(
                path.join("package.json"),
                r#"{"name":"ft-lab","private":true}"#,
            )
            .map_err(|_| "无法初始化隔离项目")?;
            c.arg(cli)
                .env("npm_config_userconfig", path.join("user.rc"))
                .env("npm_config_globalconfig", path.join("global.rc"))
                .env("npm_config_cache", path.join("cache"))
                .env("npm_config_prefix", path.join("prefix"))
                .args([
                    "install",
                    "--ignore-scripts",
                    "--include=optional",
                    "--no-fund",
                    "--no-audit",
                    "--fetch-retries=0",
                    &format!("--registry={registry}"),
                    "--package-lock=true",
                    "--bin-links=false",
                    "--no-update-notifier",
                    package,
                ]);
            if port.is_some() {
                c.env("npm_config_https_proxy", proxy)
                    .env("npm_config_proxy", proxy);
            }
        }
        Package::Pip => {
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
        }
        Package::Conda => {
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
    }
    let ms = execute(c, &log, limit, name)?;
    let mut verified = false;
    let (commit, bytes) = match pkg {
        Package::Npm(package, _) => {
            let root = path.join("node_modules");
            let meta =
                fs::read(root.join(package).join("package.json")).map_err(|_| "未安装目标包")?;
            let info: serde_json::Value =
                serde_json::from_slice(&meta).map_err(|_| "包信息无效")?;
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
                "@anthropic-ai/claude-code" => "@anthropic-ai/claude-code",
                _ => return Err("未知平台包".into()),
            };
            let native = format!("{dependency}-{platform}");
            if info["optionalDependencies"].get(&native).is_some()
                && !root.join(native).join("package.json").is_file()
            {
                return Err("平台包下载不完整，不纳入对比".into());
            }
            // Use npm's installed tree, not the project lock with uninstalled optional packages.
            let lock = fs::read(root.join(".package-lock.json")).map_err(|_| "缺少实际安装清单")?;
            (
                format!("{version} · {}", npm_identity(&lock, package, version)?),
                0,
            )
        }
        Package::Pip | Package::Conda => {
            let f = if matches!(pkg, Package::Pip) {
                fs::read_dir(path)
                    .map_err(|_| "下载目录不可用")?
                    .flatten()
                    .map(|e| e.path())
                    .find(|p| p.extension().is_some_and(|e| e == "whl"))
                    .ok_or("未下载到 wheel")?
            } else {
                let peer = fs::read_to_string(path.join("peer")).unwrap_or_default();
                verified = port.map_or_else(
                    || peer.ends_with(":443") && !peer.starts_with("127."),
                    |n| peer == format!("127.0.0.1:{n}"),
                );
                path.join("index.bz2")
            };
            let data = fs::read(f).map_err(|_| "下载产物不可读")?;
            if !data.starts_with(if matches!(pkg, Package::Pip) {
                b"PK".as_slice()
            } else {
                b"BZh".as_slice()
            }) {
                return Err("下载产物格式错误".into());
            }
            (fingerprint(&data), data.len() as u64)
        }
    };
    Ok(Sample {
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
            let result = run(id, port);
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
