//! Network-only controls, not package-manager execution. No URL input.
use super::*;
use serde_json::Value;

const MAX: usize = 4 * 1024 * 1024;
#[derive(Clone, Copy)]
pub(super) enum Resource {
    Pnpm,
    Uv,
    Cargo,
}
impl Resource {
    fn preset(self) -> (&'static str, &'static str) {
        match self {
            Self::Pnpm => ("pnpm-meta", "https://registry.npmjs.org/pnpm/latest"),
            Self::Uv => ("uv-meta", "https://pypi.org/pypi/idna/json"),
            Self::Cargo => ("cargo-index", "https://index.crates.io/se/rd/serde"),
        }
    }
    pub(super) fn accepts(self, data: &[u8], status: &str) -> bool {
        if status != "200" || data.len() > MAX || data.is_empty() {
            return false;
        }
        let nonempty = |v: &Value| v.as_str().is_some_and(|s| !s.trim().is_empty());
        match self {
            Self::Cargo => std::str::from_utf8(data).is_ok_and(|s| {
                s.lines().all(|line| {
                    serde_json::from_str::<Value>(line).is_ok_and(|v| {
                        v["name"] == "serde"
                            && nonempty(&v["vers"])
                            && v["cksum"].as_str().is_some_and(|h| {
                                h.len() == 64 && h.bytes().all(|b| b.is_ascii_hexdigit())
                            })
                    })
                })
            }),
            _ => serde_json::from_slice::<Value>(data).is_ok_and(|v| {
                let (info, name) = if matches!(self, Self::Uv) {
                    (&v["info"], "idna")
                } else {
                    (&v, "pnpm")
                };
                info["name"] == name && nonempty(&info["version"])
            }),
        }
    }
    pub(super) fn command(self, path: &Path, proxy: &str, log: &Path) -> Result<Command> {
        let program = crate::probe::curl_path().ok_or("未找到系统 curl")?;
        let mut c = request_command(&program, path, proxy, log)?;
        c.args([
            "-q",
            "--silent",
            "--show-error",
            "--fail",
            "--proto",
            "=https",
            "--max-time",
            "20",
            "--max-filesize",
            &MAX.to_string(),
            "--proxy",
            proxy,
            "--output",
            "metadata",
            "--write-out",
            "%{http_code} %{remote_ip}:%{remote_port}",
            self.preset().1,
        ])
        .stdout(fs::File::create(path.join("peer")).map_err(|_| "无法记录首跳")?);
        Ok(c)
    }
    pub(super) fn run(
        self,
        port: Option<u16>,
        proxy: &str,
        path: &Path,
        limit: Duration,
    ) -> Result<Sample> {
        let log = path.join("request.log");
        let ms = execute(
            self.command(path, proxy, &log)?,
            &log,
            limit,
            "Windows curl",
        )?;
        let metrics = fs::read_to_string(path.join("peer")).unwrap_or_default();
        let (status, peer) = metrics.split_once(' ').ok_or("无响应状态")?;
        let file = path.join("metadata");
        if !fs::metadata(&file).is_ok_and(|m| m.len() <= MAX as u64) {
            return Err("元数据大小异常".into());
        }
        let data = fs::read(file).map_err(|_| "下载产物不可读")?;
        if !self.accepts(&data, status) {
            return Err("下载产物格式错误".into());
        }
        Ok(Sample {
            npm: None,
            start: None,
            setup_ms: None,
            ms,
            bytes: data.len() as u64,
            commit: format!("{}:{}", self.preset().0, fingerprint(&data)),
            verified: proxy_peer(peer, port),
            port,
        })
    }
}
