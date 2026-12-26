#[cfg(test)]
mod tests {
    use super::*;
    fn scan(s: &str) -> Entry {
        npm(s, &Vars::new())
    }
    #[test]
    fn npm_sources_are_exact_and_redacted() {
        assert_eq!(scan("").endpoint, Some(NPM));
        for x in [
            "https://registry.npmjs.org.bad/",
            "https://registry.npmjs.org/bad",
            "https://bad@registry.npmjs.org/",
            "https://registry.npmjs.org:1234/",
            "${bad}",
            "https://registry.npmjs.org//",
        ] {
            let entry = scan(&format!("registry={x}"));
            assert!(entry.endpoint.is_none());
            assert!(!serde_json::to_string(&entry).unwrap().contains("bad"));
        }
        let e=scan("registry=https://registry.npmmirror.com/\n@bad:registry=https://bad\n//bad/:_authToken=bad");
        assert_eq!(e.endpoint, Some(MIRROR));
        assert!(e.note.contains("作用域") && !e.switchable && !e.bypass);
        assert!(!serde_json::to_string(&e).unwrap().contains("bad"));
    }
    #[test]
    fn proxy_evidence_not_verdict() {
        let s = "registry=https://registry.npmmirror.com/\nhttps-proxy=http://127.0.0.1:7897\n";
        assert!(scan(s).bypass);
        assert!(scan(&format!("{s}noproxy=other.net,notnpmmirror.com")).bypass);
        for p in [
            ".npmmirror.com",
            "registry.npmmirror.com",
            "*",
            "npmmirror.com:443",
        ] {
            assert!(!scan(&format!("{s}noproxy={p}")).bypass);
        }
        assert!(!scan(&format!("{s}registry=https://registry.npmjs.org")).switchable);
        let env = Vars::from([("NPM_CONFIG_REGISTRY".into(), NPM.into())]);
        let e = npm(s, &env);
        assert_eq!(e.endpoint, Some(NPM));
        assert!(!e.switchable && !e.bypass);
        assert!(!npm(s, &Vars::from([("NO_PROXY".into(), "other.net".into())])).bypass);
    }
}
use crate::config::{domain, Source};
use serde::Serialize;
use std::collections::BTreeMap;
type Vars = BTreeMap<String, String>;
pub const NPM: &str = "https://registry.npmjs.org/";
pub const MIRROR: &str = "https://registry.npmmirror.com/";
const PROXY_KEYS: [&str; 4] = ["HTTPS_PROXY", "HTTP_PROXY", "ALL_PROXY", "NO_PROXY"];
fn vars() -> Vars {
    std::env::vars_os()
        .filter_map(|(k, v)| {
            let key = k.to_string_lossy().to_ascii_uppercase();
            (PROXY_KEYS.contains(&key.as_str())
                || ["NPM_CONFIG_", "PIP_", "CONDA_", "YARN_", "CARGO_"]
                    .iter()
                    .any(|p| key.starts_with(p)))
            .then(|| (key, v.to_string_lossy().into_owned()))
        })
        .collect()
}
// Only static catalog strings cross IPC. Never serialize a URL supplied by a user.
#[derive(Serialize, Debug)]
pub struct Entry {
    tool: &'static str,
    purpose: &'static str,
    pub endpoint: Option<&'static str>,
    layer: &'static str,
    pub note: &'static str,
    pub bypass: bool,
    pub switchable: bool,
}
fn entry(
    tool: &'static str,
    purpose: &'static str,
    endpoint: Option<&'static str>,
    layer: &'static str,
    note: &'static str,
) -> Entry {
    Entry {
        tool,
        purpose,
        endpoint,
        layer,
        note,
        bypass: false,
        switchable: false,
    }
}
fn unknown(tool: &'static str) -> Entry {
    entry(
        tool,
        "配置待核对",
        None,
        "未确定",
        "配置重定向、无法读取或结构复杂，请在工具中确认。",
    )
}
fn public(raw: &str, catalog: &[&'static str]) -> Option<&'static str> {
    catalog
        .iter()
        .copied()
        .find(|url| raw == *url || url.strip_suffix('/') == Some(raw))
}
fn local(s: &str) -> bool {
    s.strip_prefix("http://127.0.0.1:").is_some_and(|p| {
        p.bytes().all(|b| b.is_ascii_digit()) && p.parse::<u16>().is_ok_and(|n| n > 0)
    })
}
fn covered(list: &str, host: &str) -> Option<bool> {
    let mut matched = false;
    for raw in list.split(',') {
        let name = raw.trim().strip_prefix('.').unwrap_or(raw.trim());
        if name != "localhost" && !domain(name) {
            return None;
        }
        matched |= host == name
            || host
                .strip_suffix(name)
                .is_some_and(|prefix| prefix.ends_with('.'));
    }
    Some(matched)
}
fn npm(s: &str, env: &Vars) -> Entry {
    let mut keys = BTreeMap::new();
    let (mut scoped, mut protected) = (false, false);
    for line in s
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty() && !l.starts_with([';', '#']))
    {
        let Some((k, v)) = line.split_once('=') else {
            return unknown("npm");
        };
        let key = k.trim();
        if key.contains(['[', ']', '"', '\'']) || line.ends_with('\\') {
            return unknown("npm");
        }
        if key.starts_with('@') && key.ends_with(":registry") {
            scoped = true;
            continue;
        }
        if !matches!(key, "registry" | "proxy" | "https-proxy" | "noproxy") {
            if key.to_ascii_lowercase().contains("registry") {
                return unknown("npm");
            }
            protected = true;
            continue;
        }
        if keys.insert(key, v.trim()).is_some() {
            return unknown("npm");
        }
    }
    let (raw, layer) = if let Some(v) = env.get("NPM_CONFIG_REGISTRY") {
        (v.as_str(), "进程环境")
    } else if let Some(v) = keys.get("registry") {
        (*v, "用户 .npmrc")
    } else {
        (NPM, "默认推测")
    };
    let source = public(raw, &[NPM, MIRROR]);
    let local_proxy = ["proxy", "https-proxy"]
        .iter()
        .any(|k| keys.contains_key(k));
    let env_override = env
        .keys()
        .any(|k| PROXY_KEYS.contains(&k.as_str()) || k.starts_with("NPM_CONFIG_"));
    let host = if source == Some(MIRROR) {
        "registry.npmmirror.com"
    } else {
        "registry.npmjs.org"
    };
    let excluded = keys
        .get("noproxy")
        .map_or(Some(false), |v| covered(v, host));
    let mut e = entry(
        "npm",
        "默认 registry",
        source,
        layer,
        "未发现用户级代理，不能据此确认直连。",
    );
    e.note = if scoped {
        "另有独立作用域，地址已隐藏。默认源不能代表全部包。"
    } else if source.is_none() {
        "自定义、含认证或未知地址，仅保留来源信息。"
    } else if env_override {
        "检测到环境变量，可能覆盖用户配置。请在实际终端核对。"
    } else if protected
        || excluded.is_none()
        || ["proxy", "https-proxy"]
            .iter()
            .any(|k| keys.get(k).is_some_and(|v| !local(v)))
    {
        "含其他配置或非标准代理项，已暂停快捷修改。"
    } else {
        e.switchable = true;
        if excluded == Some(true) {
            "用户 noproxy 已覆盖该域名，无需重复添加。"
        } else if local_proxy && source == Some(MIRROR) {
            e.bypass = true;
            "国内镜像与本地代理同时存在，可能绕行。建议先做双源对照。"
        } else if local_proxy {
            "配置了本地代理，首跳与最终出站尚未验证。"
        } else {
            e.note
        }
    };
    e
}
pub fn scan(npm_file: &Source) -> Vec<Entry> {
    let env = vars();
    vec![if npm_file.error.is_empty() {
        npm(npm_file.base.as_deref().unwrap_or_default(), &env)
    } else {
        unknown("npm")
    }]
}
