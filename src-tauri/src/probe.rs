//! Fast, low-traffic connectivity probe for allowlisted public developer endpoints.
//! Compares direct vs. local loopback HTTP proxy using HEAD requests (zero package downloads)
//! and never depends on pinned Node.js or Git versions.
use crate::{cmd, Result};
use serde::Serialize;
use std::{env, path::PathBuf, process::Stdio, thread};

const TIMEOUT_SECS: &str = "6";
const CONNECT_TIMEOUT_SECS: &str = "5";

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProbeOutcome {
    pub ok: bool,
    pub status: u16,
    pub ms: Option<u64>,
    pub reason: &'static str,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProbeRow {
    pub id: &'static str,
    pub label: &'static str,
    pub direct: ProbeOutcome,
    pub proxy: Option<ProbeOutcome>,
}

fn preset(id: &str) -> Option<(&'static str, &'static str, &'static str)> {
    match id {
        "github" => Some(("github", "GitHub", "https://github.com/")),
        "gitlab" => Some(("gitlab", "GitLab", "https://gitlab.com/")),
        "npmjs" => Some(("npmjs", "npm 官方源", "https://registry.npmjs.org/")),
        "npmmirror" => Some((
            "npmmirror",
            "npmmirror 镜像",
            "https://registry.npmmirror.com/",
        )),
        "pypi" => Some(("pypi", "PyPI 官方源", "https://pypi.org/")),
        "tuna" => Some((
            "tuna",
            "清华 PyPI 镜像",
            "https://pypi.tuna.tsinghua.edu.cn/simple/",
        )),
        _ => None,
    }
}

pub(crate) fn curl_path() -> Option<PathBuf> {
    let root = env::var_os("SystemRoot")?;
    let path = PathBuf::from(root).join("System32/curl.exe");
    path.is_file().then_some(path)
}

fn parse_metrics(stdout: &str, exit_code: Option<i32>) -> ProbeOutcome {
    let mut parts = stdout.split_whitespace();
    let status = parts
        .next()
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(0);
    let ms = parts
        .next()
        .and_then(|s| s.parse::<f64>().ok())
        .filter(|v| v.is_finite() && *v >= 0.0)
        .map(|s| (s * 1000.0).round() as u64);

    if exit_code == Some(28) {
        return ProbeOutcome {
            ok: false,
            status,
            ms,
            reason: "timeout",
        };
    }
    if exit_code == Some(0) && (200..300).contains(&status) {
        return ProbeOutcome {
            ok: true,
            status,
            ms,
            reason: "ok",
        };
    }
    if exit_code == Some(0) && (300..600).contains(&status) {
        return ProbeOutcome {
            ok: false,
            status,
            ms,
            reason: if status < 400 {
                "redirect"
            } else {
                "http_error"
            },
        };
    }
    ProbeOutcome {
        ok: false,
        status,
        ms,
        reason: "connect_error",
    }
}

fn run_head(url: &str, proxy_port: Option<u16>) -> ProbeOutcome {
    let Some(curl) = curl_path() else {
        return ProbeOutcome {
            ok: false,
            status: 0,
            ms: None,
            reason: "unavailable",
        };
    };
    let mut c = cmd(&curl.to_string_lossy());
    c.env_clear();
    for key in ["SYSTEMROOT", "WINDIR", "TEMP", "TMP", "SystemDrive"] {
        if let Some(v) = env::var_os(key) {
            c.env(key, v);
        }
    }
    c.stdin(Stdio::null())
        .stderr(Stdio::null())
        .stdout(Stdio::piped())
        .args([
            "-q", // First argument: never load user curl config, URLs or redirects.
            "-I",
            "-s",
            "-o",
            "NUL",
            "--connect-timeout",
            CONNECT_TIMEOUT_SECS,
            "--max-time",
            TIMEOUT_SECS,
            "-w",
            "%{http_code} %{time_total}",
        ]);
    match proxy_port {
        Some(port) => {
            c.args([
                "--proxy",
                &format!("http://127.0.0.1:{port}"),
                "--noproxy",
                "",
            ]);
        }
        None => {
            c.args(["--noproxy", "*"]);
        }
    }
    c.arg(url);
    match c.output() {
        Ok(out) => parse_metrics(&String::from_utf8_lossy(&out.stdout), out.status.code()),
        Err(_) => ProbeOutcome {
            ok: false,
            status: 0,
            ms: None,
            reason: "unavailable",
        },
    }
}

pub fn run(ids: &[String], port: Option<u16>) -> Result<Vec<ProbeRow>> {
    if ids.is_empty() || ids.len() > 6 {
        return Err("请选择 1 到 6 个预设检测目标".into());
    }
    if port == Some(0) {
        return Err("端口必须在 1 到 65535 之间".into());
    }
    let mut resolved = Vec::with_capacity(ids.len());
    for raw in ids {
        let Some(item) = preset(raw.as_str()) else {
            return Err("仅支持预设公共开发站点检测".into());
        };
        if resolved.iter().any(|(id, _, _)| *id == item.0) {
            return Err("检测目标重复".into());
        }
        resolved.push(item);
    }

    let handles: Vec<_> = resolved
        .into_iter()
        .map(|(id, label, url)| {
            thread::spawn(move || {
                let direct = run_head(url, None);
                let proxy = port.map(|p| run_head(url, Some(p)));
                ProbeRow {
                    id,
                    label,
                    direct,
                    proxy,
                }
            })
        })
        .collect();

    let mut rows = Vec::with_capacity(handles.len());
    for handle in handles {
        rows.push(handle.join().map_err(|_| "连通性检测中断")?);
    }
    Ok(rows)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::{
        io::{Read, Write},
        net::TcpListener,
    };

    #[test]
    fn rejects_unknown_duplicate_empty_and_zero_port() {
        assert!(run(&[], None).is_err());
        assert!(run(&["https://private.internal".into()], None).is_err());
        assert!(run(&["github".into(), "github".into()], None).is_err());
        assert!(run(&["github".into()], Some(0)).is_err());
    }

    #[test]
    fn parses_curl_metrics_and_timeouts() {
        let ok = parse_metrics("200 0.2345", Some(0));
        assert_eq!(
            ok,
            ProbeOutcome {
                ok: true,
                status: 200,
                ms: Some(235),
                reason: "ok",
            }
        );
        let head_405 = parse_metrics("405 0.1200", Some(0));
        assert!(!head_405.ok && head_405.status == 405);
        for status in [100, 301, 307, 401, 403, 404, 429, 500] {
            let outcome = parse_metrics(&format!("{status} 0.005"), Some(0));
            assert!(!outcome.ok);
            if (300..400).contains(&status) {
                assert_eq!(outcome.reason, "redirect");
            }
        }
        assert!(!parse_metrics("200 0.012", Some(7)).ok);

        let timeout = parse_metrics("000 6.001", Some(28));
        assert!(!timeout.ok && timeout.reason == "timeout");

        let server_err = parse_metrics("502 0.300", Some(0));
        assert!(!server_err.ok && server_err.reason == "http_error");
    }

    #[test]
    fn proxy_receives_head_and_redirect_is_not_followed() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let server = thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let mut buf = [0u8; 512];
            let n = stream.read(&mut buf).unwrap();
            assert!(buf[..n].starts_with(b"HEAD http://127.0.0.1:1/ "));
            stream.write_all(b"HTTP/1.1 302 Found\r\nLocation: /other\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").unwrap();
        });
        let outcome = run_head("http://127.0.0.1:1/", Some(port));
        server.join().unwrap();
        assert!(!outcome.ok && outcome.status == 302 && outcome.reason == "redirect");
    }

    #[test]
    fn offline_loopback_head_probe_measures_reachable_endpoint() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let server = thread::spawn(move || {
            if let Ok((mut stream, _)) = listener.accept() {
                let mut buf = [0u8; 512];
                let _ = stream.read(&mut buf);
                let _ = stream.write_all(
                    b"HTTP/1.1 200 OK\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
                );
            }
        });
        let outcome = run_head(&format!("http://{addr}/"), None);
        server.join().unwrap();
        assert!(outcome.ok, "expected ok outcome, got {outcome:?}");
        assert_eq!(outcome.status, 200);
        assert!(outcome.ms.is_some());
    }
}
