#[cfg(test)]
mod tests {
    use super::*;
    use std::ffi::OsString;

    fn run(args: &[&str], env: &[(&str, &str)]) -> (i32, String) {
        command(args.iter().map(OsString::from), |key| {
            env.iter()
                .find(|(k, _)| *k == key)
                .map(|(_, val)| OsString::from(val))
        })
        .unwrap()
    }

    #[test]
    fn doctor_never_forwards_bad_arguments_to_the_desktop_or_echoes_them() {
        assert!(command(std::iter::empty(), |_| panic!()).is_none());
        let (status, usage) = run(&["doctor", "--json", "private.invalid"], &[]);
        assert_eq!(status, 2);
        assert!(usage.contains("doctor") && !usage.contains("private.invalid"));
        assert_eq!(run(&["doctor", ""], &[]).0, 2);
        assert_eq!(run(&["Doctor", "--json"], &[]).0, 0);
        let (status, msg) = run(&["doctor"], &[]);
        assert_eq!(status, 0);
        assert!(msg.contains("当前进程") && msg.contains("未设置"));
        let (_, en) = run(&["doctor", "--en"], &[]);
        assert!(en.contains("Current process") && en.contains("not set"));
    }

    #[test]
    fn inherited_evidence_is_not_a_route_verdict() {
        let (_, text) = run(
            &["doctor", "--json"],
            &[
                ("HTTP_PROXY", "http://127.0.0.1:7897"),
                ("HTTPS_PROXY", "http://localhost:7898"),
                ("ALL_PROXY", ""),
                (
                    "NO_PROXY",
                    "127.0.0.1,.github.com,registry.npmmirror.com,internal.invalid",
                ),
                ("NPM_CONFIG_REGISTRY", "https://registry.npmmirror.com"),
                ("PIP_INDEX_URL", "https://pypi.org/simple/"),
                (
                    "UV_DEFAULT_INDEX",
                    "https://pypi.tuna.tsinghua.edu.cn/simple",
                ),
                ("CONDA_CHANNELS", "internal.invalid"),
            ],
        );
        let r: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(r["scope"], "process_env");
        assert_eq!(r["proxies"]["HTTP_PROXY"]["port"], 7897);
        assert_eq!(r["proxies"]["HTTPS_PROXY"]["port"], 7898);
        assert_eq!(r["proxies"]["ALL_PROXY"]["state"], "empty");
        assert_eq!(r["proxies"]["PIP_PROXY"]["state"], "unset");
        assert_eq!(
            r["no_proxy"]["listed"],
            serde_json::json!(["registry.npmmirror.com"])
        );
        assert_eq!(r["sources"]["NPM_CONFIG_REGISTRY"], "npmmirror");
        assert_eq!(r["sources"]["PIP_INDEX_URL"], "pypi");
        assert_eq!(r["sources"]["UV_DEFAULT_INDEX"], "tuna");
        assert_eq!(r["sources"]["CONDA_CHANNELS"], "other");
        assert!(!text.contains("internal.invalid") && r.get("route").is_none());
    }

    #[test]
    fn never_echo_unknown_or_authenticated_values_in_any_format() {
        let env = [
            ("HTTP_PROXY", "http://user:secret@127.0.0.1:7897"),
            ("HTTPS_PROXY", "http://127.0.0.1:99999"),
            ("NO_PROXY", "github.com.private.invalid,secret,*"),
            ("PIP_INDEX_URL", "https://pypi.org/simple/?auth=secret"),
            (
                "NPM_CONFIG_REGISTRY",
                "https://registry.npmjs.org.private.invalid/",
            ),
            ("UV_INDEX", "C:\\Users\\hidden"),
            ("NPM_TOKEN", "secret"),
        ];
        for args in [&["doctor"][..], &["doctor", "--en"], &["doctor", "--json"]] {
            let (code, out) = run(args, &env);
            assert_eq!(code, 0);
            for bad in ["private", "secret", "hidden", "7897", "99999", "NPM_TOKEN"] {
                assert!(!out.contains(bad));
            }
        }
        let (_, text) = run(&["doctor", "--json"], &env);
        let r: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(r["no_proxy"]["wildcard"], true);
        assert_eq!(r["no_proxy"]["listed"], serde_json::json!([]));
        assert_eq!(r["sources"]["NPM_CONFIG_REGISTRY"], "other");
        assert_eq!(r["sources"]["PIP_INDEX_URL"], "other");
        assert_eq!(r["proxies"]["HTTP_PROXY"]["state"], "other");
    }
}

use crate::sources;
use serde::Serialize;
use std::{collections::BTreeMap, ffi::OsString, fmt::Write};

const PROXIES: &[&str] = &[
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "ALL_PROXY",
    "NPM_CONFIG_PROXY",
    "NPM_CONFIG_HTTPS_PROXY",
    "PIP_PROXY",
    "CARGO_HTTP_PROXY",
];
const INDEXES: &[&str] = &[
    "NPM_CONFIG_REGISTRY",
    "PNPM_CONFIG_REGISTRY",
    "YARN_NPM_REGISTRY_SERVER",
    "PIP_INDEX_URL",
    "PIP_EXTRA_INDEX_URL",
    "UV_DEFAULT_INDEX",
    "UV_INDEX_URL",
    "UV_INDEX",
    "UV_EXTRA_INDEX_URL",
    "CONDA_CHANNELS",
    "CARGO_REGISTRIES_CRATES_IO_INDEX",
];
const TARGETS: &[&str] = &[
    "github.com",
    "gitlab.com",
    "registry.npmjs.org",
    "registry.npmmirror.com",
    "pypi.org",
];

// No struct in this output model can contain arbitrary environment text.
#[derive(Serialize)]
#[serde(tag = "state", rename_all = "snake_case")]
enum Proxy {
    Unset,
    Empty,
    Local { port: u16 },
    Other,
}
fn proxy(value: Option<&str>) -> Proxy {
    let Some(value) = value else {
        return Proxy::Unset;
    };
    if value.is_empty() {
        return Proxy::Empty;
    }
    for scheme in ["http://", "https://", "socks5://", "socks5h://"] {
        let Some(endpoint) = value.strip_prefix(scheme) else {
            continue;
        };
        let Some((host, port)) = endpoint
            .strip_suffix('/')
            .unwrap_or(endpoint)
            .rsplit_once(':')
        else {
            continue;
        };
        if matches!(host, "127.0.0.1" | "localhost" | "[::1]")
            && port.bytes().all(|b| b.is_ascii_digit())
        {
            if let Ok(port @ 1..) = port.parse::<u16>() {
                return Proxy::Local { port };
            }
        }
    }
    Proxy::Other
}
fn source(key: &str, raw: Option<&str>) -> &'static str {
    let Some(raw) = raw else { return "unset" };
    if raw.is_empty() {
        return "empty";
    }
    if matches!(
        key,
        "NPM_CONFIG_REGISTRY" | "PNPM_CONFIG_REGISTRY" | "YARN_NPM_REGISTRY_SERVER"
    ) {
        match sources::public(raw, &[sources::NPM, sources::MIRROR]) {
            Some(sources::NPM) => "npm",
            Some(sources::MIRROR) => "npmmirror",
            _ => "other",
        }
    } else if key.starts_with("PIP_") || key.starts_with("UV_") {
        match sources::public(raw, &[sources::PYPI, sources::TUNA, sources::MIRRORS]) {
            Some(sources::PYPI) => "pypi",
            Some(_) => "tuna",
            None => "other",
        }
    } else {
        "other"
    }
}
#[derive(Serialize)]
struct Bypass {
    state: &'static str,
    listed: Vec<&'static str>,
    wildcard: bool,
}
fn bypass(value: Option<&str>) -> Bypass {
    let state = match value {
        None => "unset",
        Some("") => "empty",
        _ => "present",
    };
    let entries = value.unwrap_or_default().split(',').map(str::trim);
    let listed = TARGETS
        .iter()
        .copied()
        .filter(|host| entries.clone().any(|v| v.eq_ignore_ascii_case(host)))
        .collect();
    Bypass {
        state,
        listed,
        wildcard: entries.into_iter().any(|v| v == "*"),
    }
}
#[derive(Serialize)]
struct Report {
    scope: &'static str,
    proxies: BTreeMap<&'static str, Proxy>,
    no_proxy: Bypass,
    sources: BTreeMap<&'static str, &'static str>,
}
impl Report {
    fn collect(get: impl Fn(&str) -> Option<OsString>) -> Self {
        // Unlike var().ok(), lossy conversion preserves 'present but unrecognised'.
        let read = |key: &str| get(key).map(|v| v.to_string_lossy().into_owned());
        Self {
            scope: "process_env",
            proxies: PROXIES
                .iter()
                .map(|&key| (key, proxy(read(key).as_deref())))
                .collect(),
            no_proxy: bypass(read("NO_PROXY").as_deref()),
            sources: INDEXES
                .iter()
                .map(|&key| (key, source(key, read(key).as_deref())))
                .collect(),
        }
    }
    fn text(&self, en: bool) -> String {
        let t = |zh: &'static str, english: &'static str| if en { english } else { zh };
        let unset = t("未设置", "not set");
        let empty = t("空值", "empty");
        let other = t("已设置，内容隐藏", "set, redacted");
        let mut out = t("当前进程 · 只看环境变量，不读取配置文件，不验证实际网络路径。\n", "Current process · Environment only. No config files read or network routes verified.\n").to_owned();
        for (key, value) in &self.proxies {
            let label = match value {
                Proxy::Unset if !matches!(*key, "HTTP_PROXY" | "HTTPS_PROXY" | "ALL_PROXY") => {
                    continue
                }
                Proxy::Unset => unset,
                Proxy::Empty => empty,
                Proxy::Other => other,
                Proxy::Local { port } => {
                    let _ = writeln!(out, "{key}: {} {port}", t("本机端口", "local port"));
                    continue;
                }
            };
            let _ = writeln!(out, "{key}: {label}");
        }
        let b = &self.no_proxy;
        let state = match b.state {
            "unset" => unset,
            "empty" => empty,
            _ => t("已设置", "set"),
        };
        let _ = writeln!(out, "NO_PROXY: {state}");
        if b.wildcard {
            out.push_str(t(
                "  包含 *，部分工具可能绕过全部代理。\n",
                "  Contains *; some tools may bypass all proxies.\n",
            ));
        }
        if !b.listed.is_empty() {
            let _ = writeln!(
                out,
                "  {}: {}",
                t("明确列出的常用站点", "Explicit public entries"),
                b.listed.join(", ")
            );
        }
        let _ = writeln!(out, "{}", t("软件源变量", "Source variables"));
        let mut found = false;
        for (key, value) in &self.sources {
            let label = match *value {
                "unset" => continue,
                "empty" => empty,
                "other" => other,
                "pypi" => "PyPI",
                "tuna" => t("清华镜像", "TUNA"),
                v => v,
            };
            found = true;
            let _ = writeln!(out, "  {key}: {label}");
        }
        if !found {
            let _ = writeln!(out, "  {unset}");
        }
        out
    }
}

pub(crate) fn command(
    mut args: impl Iterator<Item = OsString>,
    get: impl Fn(&str) -> Option<OsString>,
) -> Option<(i32, String)> {
    if !args.next()?.eq_ignore_ascii_case("doctor") {
        return None;
    }
    let flag = args.next();
    let mode = flag.as_ref().and_then(|v| v.to_str());
    if args.next().is_some() || (flag.is_some() && !matches!(mode, Some("--en" | "--json"))) {
        return Some((2, "Usage: fucktun doctor [--json | --en]".into()));
    }
    let report = Report::collect(get);
    let out = if mode == Some("--json") {
        serde_json::to_string(&report).unwrap_or_default()
    } else {
        report.text(mode == Some("--en"))
    };
    Some((if out.is_empty() { 1 } else { 0 }, out))
}

#[cfg(not(test))]
pub fn dispatch() -> Option<i32> {
    use std::io::Write as _;
    let (code, out) = command(std::env::args_os().skip(1), |k| std::env::var_os(k))?;
    #[cfg(not(debug_assertions))]
    {
        use std::os::windows::io::AsRawHandle;
        // GUI subsystem: reuse an existing console only if stdout isn't redirected.
        // Never allocate a console, detach the parent, or replace a pipe.
        let h = std::io::stdout().as_raw_handle();
        if h.is_null() || h as isize == -1 {
            #[link(name = "kernel32")]
            extern "system" {
                fn AttachConsole(pid: u32) -> i32;
            }
            // SAFETY: ATTACH_PARENT_PROCESS takes no pointers; failure is non-interactive.
            if unsafe { AttachConsole(u32::MAX) } == 0 {
                return Some(1);
            }
        }
    }
    let result = if code == 0 {
        writeln!(std::io::stdout().lock(), "{}", out.trim_end())
    } else {
        writeln!(std::io::stderr().lock(), "{}", out.trim_end())
    };
    Some(if result.is_ok() { code } else { 1 })
}
