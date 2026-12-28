//! Read-only evidence. Never execute a build or resolve project configuration.
mod maven;
#[cfg(test)]
mod tests;
use super::{entry, local_dir, public, Entry, Vars, PROXY_KEYS};
use crate::config::read;
use maven::maven;
use std::os::windows::fs::MetadataExt;
use std::{
    collections::BTreeMap,
    path::{Path, PathBuf},
};

const GO: &str = "模块源";
const MVN: &str = "镜像范围";
const GRADLE_PROXY: &str = "JVM 网络属性";
const GO_GUARDS: &[&str] = &[
    "GOPRIVATE",
    "GONOPROXY",
    "GONOSUMDB",
    "GOINSECURE",
    "GOAUTH",
    "GOSUMDB",
    "GOFLAGS",
    "GOVCS",
    "GO111MODULE",
];
const JVM_OPTIONS: &[&str] = &["JAVA_TOOL_OPTIONS", "JDK_JAVA_OPTIONS", "_JAVA_OPTIONS"];
const MAVEN_OPTIONS: &[&str] = &["MAVEN_ARGS", "MAVEN_OPTS", "MAVEN_USER_HOME"];
const GRADLE_OPTIONS: &[&str] = &["GRADLE_USER_HOME", "GRADLE_OPTS", "JAVA_OPTS"];

pub(super) fn relevant(key: &str) -> bool {
    matches!(key, "GOENV" | "GOPROXY")
        || [GO_GUARDS, JVM_OPTIONS, MAVEN_OPTIONS, GRADLE_OPTIONS]
            .iter()
            .any(|keys| keys.contains(&key))
}
fn pending(tool: &'static str, purpose: &'static str) -> Entry {
    entry(
        tool,
        purpose,
        None,
        "待核对",
        "配置受保护、存在覆盖或格式复杂，未推断实际设置。",
    )
    .pending()
}
// The path is fixed; never follow caller-provided config paths or directory links.
fn file(root: Option<&Path>, dir: &str, name: &str) -> Result<Option<String>, ()> {
    let base = root.filter(|d| local_dir(d)).ok_or(())?.join(dir);
    match base.symlink_metadata() {
        Ok(meta) if meta.is_dir() && meta.file_attributes() & 0x400 == 0 => {
            read(&base.join(name)).map_err(|_| ())
        }
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        _ => Err(()),
    }
}
fn inspect(roaming: Option<&Path>, home: Option<&Path>, env: &Vars) -> [Entry; 3] {
    let overridden = |keys: &[&str]| keys.iter().chain(JVM_OPTIONS).any(|k| env.contains_key(*k));
    let jvm = |tool, purpose, dir, name, keys, parse: fn(&str) -> Entry| {
        if overridden(keys) {
            return pending(tool, purpose);
        }
        match file(home, dir, name) {
            Ok(Some(text)) => parse(&text),
            Ok(None) => entry(
                tool,
                purpose,
                None,
                "未发现用户文件",
                "未读取项目和全局配置，不能推断仓库或代理。",
            ),
            Err(()) => pending(tool, purpose),
        }
    };
    let mut modules = go(roaming, env).unwrap_or_else(|| pending("go", GO));
    modules.route = Some(if PROXY_KEYS.iter().any(|k| env.contains_key(*k)) {
        "检测到代理环境或排除项；GOPROXY 不决定 HTTP 出站。"
    } else {
        "未发现常见代理环境变量，不能据此确认直连。"
    });
    [
        modules,
        jvm("mvn", MVN, ".m2", "settings.xml", MAVEN_OPTIONS, maven),
        jvm(
            "gradle",
            GRADLE_PROXY,
            ".gradle",
            "gradle.properties",
            GRADLE_OPTIONS,
            gradle,
        ),
    ]
}
pub(super) fn scan(env: &Vars) -> [Entry; 3] {
    let dir = |key| std::env::var_os(key).map(PathBuf::from);
    inspect(
        dir("APPDATA").as_deref(),
        dir("USERPROFILE").as_deref(),
        env,
    )
}
fn go(roaming: Option<&Path>, env: &Vars) -> Option<Entry> {
    if GO_GUARDS.iter().any(|key| env.contains_key(*key)) {
        return None;
    }
    let disabled = match env.get("GOENV").map(String::as_str) {
        Some("off") => true,
        Some(_) => return None,
        None => false,
    };
    let text = if disabled {
        None
    } else {
        file(roaming, "go", "env").ok()?
    };
    let mut saved = None;
    for line in text
        .as_deref()
        .unwrap_or_default()
        .lines()
        .filter(|l| !l.is_empty() && !l.starts_with('#'))
    {
        let (key, value) = line.split_once('=')?;
        if key.is_empty()
            || !key
                .bytes()
                .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit() || b == b'_')
            || GO_GUARDS.contains(&key)
            || key == "GOENV"
        {
            return None;
        }
        if key == "GOPROXY" && saved.replace(value).is_some() {
            return None;
        }
    }
    let (raw, layer) = if let Some(process) = env.get("GOPROXY").filter(|s| !s.is_empty()) {
        (process.as_str(), "进程 GOPROXY")
    } else if let Some(value) = saved {
        (value, "用户 go/env")
    } else {
        return Some(entry(
            "go",
            GO,
            None,
            if disabled {
                "GOENV=off"
            } else {
                "未发现 GOPROXY"
            },
            "未读取工具链默认配置；模块源和 HTTP 代理是两项设置。",
        ));
    };
    let (endpoint, note) = match raw {
        "direct" => (None, "direct：向代码仓库获取模块，不代表网络直连。"),
        "off" => (None, "off：禁用模块下载，不代表关闭系统或 HTTP 代理。"),
        value => {
            let (url, note) = if let Some(url) = value.strip_suffix(",direct") {
                (url, "仅在 404 / 410 时回退到代码仓库，不代表网络直连。")
            } else if let Some(url) = value.strip_suffix("|direct") {
                (url, "遇到任意错误均可回退到代码仓库，不代表网络直连。")
            } else {
                (value, "声明了单一模块源，未配置 direct 回退。")
            };
            (
                Some(public(
                    url,
                    &["https://proxy.golang.org/", "https://goproxy.cn/"],
                )?),
                note,
            )
        }
    };
    Some(entry("go", GO, endpoint, layer, note))
}

fn gradle(text: &str) -> Entry {
    let Some(route) = gradle_route(text) else {
        return pending("gradle", GRADLE_PROXY);
    };
    let mut row = entry(
        "gradle",
        GRADLE_PROXY,
        None,
        "用户 gradle.properties",
        "仓库通常由项目或初始化脚本指定，本次未执行或读取这些脚本。",
    );
    row.route = Some(route);
    row
}
fn gradle_route(text: &str) -> Option<&'static str> {
    // Strict Java properties subset: no continuation, escapes or implicit separators.
    let mut props = BTreeMap::new();
    for line in text
        .lines()
        .map(str::trim)
        .filter(|s| !s.is_empty() && !s.starts_with(['#', '!']))
    {
        if line.contains(['\\', '\r', '\x0c']) {
            return None;
        }
        let (key, val) = line.split_once('=')?;
        let (key, val) = (key.trim(), val.trim());
        if key.is_empty()
            || !key
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b".-_".contains(&b))
            || val.is_empty()
            || props.insert(key, val).is_some()
        {
            return None;
        }
        match key {
            "systemProp.https.proxyHost" | "systemProp.http.proxyHost"
                if matches!(val, "localhost" | "127.0.0.1") =>
            {
                ()
            }
            "systemProp.https.proxyPort" | "systemProp.http.proxyPort" if port(val) => (),
            "systemProp.http.nonProxyHosts" => (),
            "org.gradle.parallel" | "org.gradle.caching" | "org.gradle.daemon"
                if matches!(val, "true" | "false") =>
            {
                ()
            }
            _ => return None,
        }
    }
    let pair = |host: &str, port: &str| match (props.contains_key(host), props.contains_key(port)) {
        (true, true) => Some(true),
        (false, false) => Some(false),
        _ => None,
    };
    let http = pair("systemProp.http.proxyHost", "systemProp.http.proxyPort")?;
    let https = pair("systemProp.https.proxyHost", "systemProp.https.proxyPort")?;
    let excluded = props.contains_key("systemProp.http.nonProxyHosts");
    Some(match (http, https, excluded) {
        (true, true, true) => "HTTP 和 HTTPS 声明了本机代理及排除列表。",
        (true, true, false) => "HTTP 和 HTTPS 声明了本机代理。",
        (true, false, true) => "HTTP 声明了本机代理及排除列表。",
        (true, false, false) => "HTTP 声明了本机代理。",
        (false, true, true) => "HTTPS 声明了本机代理及排除列表。",
        (false, true, false) => "HTTPS 声明了本机代理。",
        (false, false, true) => "只发现排除列表，未确认代理。",
        (false, false, false) => "未发现 HTTP(S) 代理声明。",
    })
}
fn port(value: &str) -> bool {
    value.bytes().all(|b| b.is_ascii_digit()) && value.parse::<u16>().is_ok_and(|n| n > 0)
}
