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
    process::Stdio,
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
fn clone_one(id: &str, port: Option<u16>, limit: Duration) -> Result<Sample> {
    let url = target(id)?;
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
    let trace = path.join("trace.txt");
    let log = path.join("git.log");
    let mut c = cmd("git.exe");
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
        .env("GIT_CONFIG_NOSYSTEM", "1")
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
    let now = Instant::now();
    let mut child = c.spawn().map_err(|_| "无法启动 Git for Windows")?;
    let status = loop {
        let cancel = STOP.load(Ordering::SeqCst);
        if cancel || now.elapsed() >= limit {
            let _ = cmd("taskkill.exe")
                .args(["/PID", &child.id().to_string(), "/T", "/F"])
                .output();
            let _ = child.kill();
            let _ = child.wait();
            return Err(if cancel { "已取消" } else { "克隆超时" }.into());
        }
        match child.wait_timeout(Duration::from_millis(150)) {
            Ok(Some(s)) => break s,
            Ok(None) => (),
            Err(_) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("无法等待 Git 进程".into());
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
            "克隆失败，请检查仓库可达性"
        }
        .into());
    }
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
    clone_one(id, port, Duration::from_secs(90))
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
        clone_one("github", None, Duration::ZERO).unwrap_err(),
        "克隆超时"
    )
}
