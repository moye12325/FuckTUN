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
#[cfg(test)]
mod python_tests {
    use super::*;
    #[test]
    fn pip_layers_and_extra() {
        let s="[global]\nindex-url = https://pypi.org/simple/\n[install]\nindex-url=https://pypi.tuna.tsinghua.edu.cn/simple";
        assert_eq!(pip(s, &Vars::new(), "install").endpoint, Some(TUNA));
        assert_eq!(pip(s, &Vars::new(), "download").endpoint, Some(PYPI));
        let env = Vars::from([("PIP_INDEX_URL".into(), "https://secret@bad".into())]);
        let e = pip(s, &env, "install");
        assert!(e.endpoint.is_none());
        assert!(!serde_json::to_string(&e).unwrap().contains("secret"));
        for k in [
            "extra-index-url=https://secret",
            "no-index=true",
            "find-links=/tmp",
            "index-url=https://pypi.org/simple",
        ] {
            assert!(pip(&format!("{s}\n{k}"), &Vars::new(), "install")
                .endpoint
                .is_none())
        }
    }
    #[test]
    fn conda_channels_and_aliases() {
        let rows = conda(
            "channels: [defaults, conda-forge, 'https://secret.local/']",
            &Vars::new(),
        );
        assert_eq!(rows.len(), 3);
        assert!(rows[0].endpoint.is_none());
        assert!(rows[1].endpoint.is_some());
        assert!(!serde_json::to_string(&rows).unwrap().contains("secret"));
        assert!(conda(
            "channels: [conda-forge]\nchannel_alias: https://other",
            &Vars::new()
        )[0]
        .endpoint
        .is_none());
    }
}
const PYPI: &str = "https://pypi.org/simple/";
const TUNA: &str = "https://pypi.tuna.tsinghua.edu.cn/simple/";
const MIRRORS: &str = "https://mirrors.tuna.tsinghua.edu.cn/pypi/web/simple/";
fn pip(s: &str, env: &Vars, purpose: &'static str) -> Entry {
    let mut section = "";
    let mut fields = BTreeMap::new();
    let mut mixed = ["PIP_EXTRA_INDEX_URL", "PIP_NO_INDEX", "PIP_FIND_LINKS"]
        .iter()
        .any(|k| env.contains_key(*k));
    // Syntax including duplicate sections is validated by tools::rows before this pass.
    for line in s
        .lines()
        .map(str::trim)
        .filter(|l| !l.is_empty() && !l.starts_with(['#', ';']))
    {
        if let Some(name) = line.strip_prefix('[').and_then(|n| n.strip_suffix(']')) {
            section = name;
            continue;
        }
        if section != "global" && section != purpose {
            continue;
        }
        let Some((k, v)) = line.split_once(['=', ':']) else {
            return unknown("pip");
        };
        match k.trim().to_ascii_lowercase().replace('_', "-").as_str() {
            "extra-index-url" | "no-index" | "find-links" => mixed = true,
            "index-url" if fields.insert(section, v.trim()).is_some() => mixed = true,
            _ => (),
        }
    }
    if mixed {
        return entry(
            "pip",
            purpose,
            None,
            "多重配置",
            "存在附加索引、禁用索引、其他来源或重复设置，不能确认单一源。",
        );
    }
    let (raw, layer) = if let Some(v) = env.get("PIP_INDEX_URL") {
        (v.as_str(), "进程环境")
    } else if let Some(v) = fields.get(purpose) {
        (*v, "pip.ini · 子命令")
    } else if let Some(v) = fields.get("global") {
        (*v, "pip.ini · global")
    } else {
        (PYPI, "默认推测")
    };
    let endpoint = public(raw, &[PYPI, TUNA, MIRRORS]);
    entry(
        "pip",
        purpose,
        endpoint,
        layer,
        if endpoint.is_none() {
            "非内置索引，地址已保护。"
        } else if endpoint == Some(PYPI) {
            "索引与文件可能使用不同域名。"
        } else {
            "清华镜像 · 请核对代理排除与 Clash 规则。"
        },
    )
}
fn conda(s: &str, env: &Vars) -> Vec<Entry> {
    let Ok(root) = serde_yaml::from_str::<serde_yaml::Value>(s) else {
        return vec![unknown("conda")];
    };
    if env
        .keys()
        .any(|k| k.starts_with("CONDA_") && k.contains("CHANNEL"))
        || root.as_mapping().is_some_and(|m| {
            m.keys().any(|k| {
                k.as_str()
                    .is_some_and(|i| i != "channels" && i.contains("channel"))
            })
        })
    {
        return vec![entry(
            "conda",
            "channels",
            None,
            "自定义映射",
            "存在渠道别名、自定义映射或环境覆盖，无法确认最终地址。",
        )];
    }
    let defaults = |layer| {
        entry(
            "conda",
            "defaults",
            None,
            layer,
            "渠道集合，不等于单一源。实验室仅测官方 win-64 索引。",
        )
    };
    let Some(channels) = root.get("channels") else {
        return vec![defaults("默认推测")];
    };
    let Some(list) = channels
        .as_sequence()
        .filter(|x| !x.is_empty() && x.len() <= 32)
    else {
        return vec![unknown("conda")];
    };
    const FORGE: &str = "https://conda.anaconda.org/conda-forge/";
    list.iter()
        .map(|item| match item.as_str() {
            Some("defaults") => defaults("用户 .condarc"),
            Some("conda-forge") => entry(
                "conda",
                "conda-forge",
                Some(FORGE),
                "默认别名推测",
                "其他配置可能覆盖此别名。",
            ),
            raw => entry(
                "conda",
                "channel",
                raw.and_then(|v| {
                    public(
                        v,
                        &[
                            FORGE,
                            "https://repo.anaconda.com/pkgs/main/",
                            "https://mirrors.tuna.tsinghua.edu.cn/anaconda/pkgs/main/",
                        ],
                    )
                }),
                "用户 .condarc",
                "按文件顺序展示，未识别的渠道已隐藏。",
            ),
        })
        .collect()
}
pub fn scan(n: &Source, p: &Source, c: &Source) -> Vec<Entry> {
    let env = vars();
    let mut rows = vec![if n.error.is_empty() {
        npm(n.base.as_deref().unwrap_or_default(), &env)
    } else {
        unknown("npm")
    }];
    if p.error.is_empty() {
        for purpose in ["install", "download"] {
            rows.push(pip(p.base.as_deref().unwrap_or_default(), &env, purpose));
        }
    } else {
        rows.push(unknown("pip"));
    }
    if c.error.is_empty() {
        rows.extend(conda(c.base.as_deref().unwrap_or_default(), &env));
    } else {
        rows.push(unknown("conda"));
    }
    rows
}
#[cfg(test)]
mod write_tests {
    use super::*;
    #[test]
    fn separate_route_and_registry() {
        let old="# untouched\r\nregistry = https://registry.npmmirror.com/\r\nhttps-proxy=http://127.0.0.1:7897\r\nnoproxy=localhost,example.org\r\n";
        let route = plan(old, "mirror-bypass", &Vars::new()).unwrap();
        assert_eq!(
            route.after,
            old.replace("example.org", "example.org,registry.npmmirror.com")
        );
        assert!(plan(&route.after, "mirror-bypass", &Vars::new()).is_err());
        let registry = plan(old, "registry", &Vars::new()).unwrap();
        assert_eq!(registry.after, old.replace(MIRROR, NPM));
        assert_eq!(
            plan(&registry.after, "registry", &Vars::new())
                .unwrap()
                .after,
            old
        );
        for action in ["mirror-bypass", "registry"] {
            for extra in [
                "@private:registry=https://x",
                "_authToken=secret",
                "registry=foo",
                "noproxy[]=bad",
            ] {
                assert!(plan(&format!("{old}{extra}"), action, &Vars::new()).is_err());
            }
            assert!(plan(
                old,
                action,
                &Vars::from([("NPM_CONFIG_REGISTRY".into(), MIRROR.into())])
            )
            .is_err());
        }
        assert!(plan("registry=https://example.org/", "registry", &Vars::new()).is_err());
    }
}
pub struct Plan {
    pub key: &'static str,
    pub from: Option<String>,
    pub to: String,
    pub after: String,
}
pub fn npm_plan(s: &str, action: &str) -> crate::Result<Plan> {
    plan(s, action, &vars())
}
fn plan(s: &str, action: &str, env: &Vars) -> crate::Result<Plan> {
    let evidence = npm(s, env);
    let key = match action {
        "registry" if evidence.switchable => "registry",
        "mirror-bypass" if evidence.bypass => "noproxy",
        _ => return Err("配置存在覆盖、受保护或已无需修改。请重新扫描。".into()),
    };
    let mut from = None;
    let mut after = String::new();
    let mut to = if key == "registry" {
        if evidence.endpoint == Some(NPM) {
            MIRROR
        } else {
            NPM
        }
    } else {
        "registry.npmmirror.com"
    }
    .to_owned();
    for line in s.split_inclusive('\n') {
        if let Some((_, v)) = line.split_once('=').filter(|(k, _)| k.trim() == key) {
            let old = v.trim();
            if key == "noproxy" {
                to = format!("{old},{to}");
                if to.len() > 1024 {
                    return Err("合并后的排除列表过长。".into());
                }
            }
            from = Some(old.to_string());
            after.push_str(&line.replacen(old, &to, 1));
        } else {
            after.push_str(line);
        }
    }
    if from.is_none() {
        let nl = if s.contains("\r\n") { "\r\n" } else { "\n" };
        if !s.is_empty() && !s.ends_with('\n') {
            after.push_str(nl);
        }
        after.push_str(&format!("{key}={to}{nl}"));
    }
    Ok(Plan {
        key,
        from,
        to,
        after,
    })
}
