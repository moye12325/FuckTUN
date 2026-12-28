#[cfg(test)]
mod tests {
    use super::*;
    const P: &str = "http://127.0.0.1:7897";
    #[test]
    fn ini_sections() {
        let old="[global]\r\nindex-url = https://example.org\r\n[install]\r\nProxy: http://localhost:7890\r\n";
        let new = edit("pip", old, "global.proxy", Some(P)).unwrap();
        assert_eq!(
            new,
            old.replace("[global]\r\n", &format!("[global]\r\nproxy = {P}\r\n"))
        );
        assert_eq!(edit("pip", &new, "global.proxy", None).unwrap(), old);
        assert_eq!(rows("pip", &new).unwrap().len(), 2);
        for bad in [
            "[global]\nproxy=x\nProxy=y",
            "[global]\nproxy=a\n continued",
            "[global]\n[global]",
            "[install]\nproxy=https://a:b@example.org:443",
        ] {
            assert!(edit("pip", bad, "install.proxy", Some(P)).is_err());
        }
    }
    #[test]
    fn yaml_preserves_other_fields() {
        let old="# keep\nchannels:\n  - defaults\nproxy_servers:\n  http: http://localhost:7890\nssl_verify: true\n";
        let new = edit("conda", old, "https", Some(P)).unwrap();
        assert!(new.starts_with("# keep\nchannels:"));
        assert!(new.ends_with("ssl_verify: true\n"));
        assert_eq!(rows("conda", &new).unwrap().len(), 2);
        assert_eq!(edit("conda", &new, "https", None).unwrap(), old);
        for bad in [
            "proxy_servers: {https: x}",
            "proxy_servers:\n  http: x\n  http: y",
            "proxy_servers:\n  https: http://a:b@localhost:1234",
            "proxy_servers:\n  https://example.org: x",
        ] {
            assert!(edit("conda", bad, "https", Some(P)).is_err())
        }
    }
    #[test]
    fn toml_preserves() {
        let old = "# keep\n[http]\ntimeout = 60\n";
        let new = edit("cargo", old, "http.proxy", Some(P)).unwrap();
        assert_eq!(edit("cargo", &new, "http.proxy", None).unwrap(), old);
        assert!(edit("cargo", "[http]\nproxy=42", "http.proxy", Some(P)).is_err());
    }
    #[test]
    fn protected_and_new() {
        for (tool, key) in [
            ("pip", "global.proxy"),
            ("conda", "https"),
            ("cargo", "http.proxy"),
            ("yarn", "httpsProxy"),
        ] {
            let new = edit(tool, "", key, Some(P)).unwrap();
            assert_eq!(rows(tool, &new).unwrap()[0].value, P);
            assert!(rows(tool, &edit(tool, &new, key, None).unwrap())
                .unwrap()
                .is_empty());
            assert!(edit(tool, &new, "invalid", Some(P)).is_err());
            for proxy in [
                "http://user:secret@localhost:1234",
                "http://secret.internal:1234",
            ] {
                let secret = new.replace(P, proxy);
                let read = rows(tool, &secret).unwrap();
                assert!(!read[0].editable);
                assert!(!serde_json::to_string(&read).unwrap().contains("secret"));
                assert!(edit(tool, &secret, key, None).is_err());
            }
        }
    }
}
use crate::{
    config::{row, Row},
    Result,
};
use serde_yaml::{Mapping, Value};
use std::{env, path::PathBuf};
use toml_edit::{DocumentMut, Item, Table};

const COMPLEX: &str = "存在复杂结构、重复项或其他作用域，请在原配置中核对";
pub fn path(tool: &str) -> Result<PathBuf> {
    let user = PathBuf::from(env::var_os("USERPROFILE").ok_or("用户目录不可用")?);
    let present = |k: &str| env::var_os(k).is_some();
    let file = match tool {
        "pip" => {
            if present("PIP_CONFIG_FILE") || user.join("pip/pip.ini").try_exists().unwrap_or(true) {
                return Err("存在 PIP_CONFIG_FILE 或旧版 ~/pip/pip.ini，请先核对配置来源".into());
            }
            PathBuf::from(env::var_os("APPDATA").ok_or("APPDATA 不可用")?).join("pip/pip.ini")
        }
        "conda" => {
            if present("CONDARC") {
                return Err("检测到 CONDARC 重定向，请在原文件中管理".into());
            }
            user.join(".condarc")
        }
        "yarn" => {
            if present("YARN_RC_FILENAME") {
                return Err("YARN_RC_FILENAME 自定义路径请外部管理".into());
            }
            user.join(".yarnrc.yml")
        }
        "cargo" => {
            let dir = env::var_os("CARGO_HOME")
                .map(PathBuf::from)
                .unwrap_or_else(|| user.join(".cargo"));
            if dir.join("config").try_exists().unwrap_or(true) {
                return Err("检测到旧版 Cargo config，请先排查优先级".into());
            }
            dir.join("config.toml")
        }
        _ => return Err("未知工具".into()),
    };
    if !file.is_absolute() {
        return Err("无法确定配置的绝对路径".into());
    }
    Ok(file)
}
pub fn guard(tool: &str, file: &std::path::Path) -> Result<()> {
    if matches!(tool, "pip" | "conda") {
        let user = PathBuf::from(env::var_os("USERPROFILE").ok_or("用户目录不可用")?);
        guard_extra(tool, &user, file, false)?;
    }
    Ok(())
}
pub fn allowed(tool: &str, key: &str) -> bool {
    matches!(
        (tool, key),
        ("pip", "global.proxy" | "install.proxy" | "download.proxy")
            | ("conda", "http" | "https")
            | ("cargo", "http.proxy")
            | ("yarn", "httpsProxy" | "httpProxy")
    )
}
fn newline(s: &str) -> &'static str {
    if s.contains("\r\n") {
        "\r\n"
    } else {
        "\n"
    }
}
fn insert(lines: &mut Vec<String>, pos: usize, text: String, nl: &str) {
    if pos > 0 && !lines[pos - 1].ends_with('\n') {
        lines[pos - 1].push_str(nl)
    }
    lines.insert(pos, format!("{text}{nl}"))
}
// Only unambiguous, single-line INI fields. Never reinterpret continuation lines as keys.
fn pip(s: &str, change: Option<(&str, Option<&str>)>) -> Result<(Vec<Row>, String)> {
    let mut lines: Vec<_> = s.split_inclusive('\n').map(str::to_owned).collect();
    let mut section = "";
    let mut sections = std::collections::HashMap::new();
    let mut result = vec![];
    let mut found = None;
    for (i, raw) in s.lines().enumerate() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with(['#', ';']) {
            continue;
        }
        if raw.starts_with(char::is_whitespace) {
            return Err(COMPLEX.into());
        }
        if let Some(name) = line.strip_prefix('[').and_then(|x| x.strip_suffix(']')) {
            if name.is_empty()
                || name.trim() != name
                || name != name.to_ascii_lowercase()
                || name.contains([']', '['])
                || sections.insert(name, i).is_some()
            {
                return Err(COMPLEX.into());
            }
            section = name;
            continue;
        }
        let (name, val) = line.split_once(['=', ':']).ok_or(COMPLEX)?;
        if section.is_empty() || name.trim().is_empty() {
            return Err(COMPLEX.into());
        }
        if name.trim().eq_ignore_ascii_case("proxy") {
            let key = format!("{section}.proxy");
            if !allowed("pip", &key) || result.iter().any(|r: &Row| r.key == key) {
                return Err(COMPLEX.into());
            }
            result.push(row(&key, val.trim(), true));
            if change.is_some_and(|(k, _)| k == key) {
                found = Some(i)
            }
        }
    }
    if let Some((k, v)) = change {
        let nl = newline(s);
        let name = k.split_once('.').ok_or(COMPLEX)?.0;
        if let Some(i) = found {
            lines.remove(i);
        }
        if let Some(value) = v {
            let pos = if let Some(i) = found {
                i
            } else if let Some(i) = sections.get(name) {
                i + 1
            } else {
                let i = lines.len();
                insert(&mut lines, i, format!("[{name}]"), nl);
                i + 1
            };
            insert(&mut lines, pos, format!("proxy = {value}"), nl);
        }
    }
    Ok((result, lines.concat()))
}
fn yaml(s: &str) -> Result<Mapping> {
    match serde_yaml::from_str(s).map_err(|_| COMPLEX)? {
        Value::Null
            if s.lines()
                .all(|l| l.trim().is_empty() || l.trim_start().starts_with('#')) =>
        {
            Ok(Mapping::new())
        }
        Value::Mapping(m) if m.keys().all(|k| k.as_str().is_some_and(|n| n != "<<")) => Ok(m),
        _ => Err(COMPLEX.into()),
    }
}
fn conda(s: &str, change: Option<(&str, Option<&str>)>) -> Result<(Vec<Row>, String)> {
    let mut root = yaml(s)?;
    let mut lines: Vec<_> = s.split_inclusive('\n').map(str::to_owned).collect();
    let mut result = vec![];
    let mut header = None;
    let mut found = None;
    let mut pad = String::from("  ");
    let mut proxies = Mapping::new();
    if let Some(value) = root.get("proxy_servers") {
        proxies = value.as_mapping().ok_or(COMPLEX)?.clone();
        let i = lines
            .iter()
            .position(|l| l.trim_end() == "proxy_servers:")
            .ok_or(COMPLEX)?;
        header = Some(i);
        for (j, line) in lines.iter().enumerate().skip(i + 1) {
            let l = line.trim();
            if l.is_empty() || l.starts_with('#') {
                continue;
            }
            if !line.starts_with(' ') {
                break;
            }
            let (name, v) = l.split_once(':').ok_or(COMPLEX)?;
            if !allowed("conda", name)
                || proxies.get(name).and_then(Value::as_str) != Some(v.trim())
            {
                return Err(COMPLEX.into());
            }
            result.push(row(name, v.trim(), true));
            pad = " ".repeat(line.len() - line.trim_start().len());
            if change.is_some_and(|(k, _)| k == name) {
                found = Some(j)
            }
        }
        if result.len() != proxies.len() {
            return Err(COMPLEX.into());
        }
    }
    if let Some((key, val)) = change {
        let nl = newline(s);
        if let Some(j) = found {
            lines.remove(j);
        }
        if let Some(v) = val {
            let i = header.unwrap_or_else(|| {
                let i = lines.len();
                insert(&mut lines, i, "proxy_servers:".into(), nl);
                i
            });
            insert(
                &mut lines,
                found.unwrap_or(i + 1),
                format!("{pad}{key}: {v}"),
                nl,
            );
            proxies.insert(Value::from(key), Value::from(v));
        } else {
            proxies.remove(key);
        }
        if proxies.is_empty() {
            if let Some(i) = header {
                lines.remove(i);
            }
            root.remove("proxy_servers");
        } else {
            root.insert(Value::from("proxy_servers"), Value::Mapping(proxies));
        }
        if yaml(&lines.concat())? != root {
            return Err(COMPLEX.into());
        }
    }
    Ok((result, lines.concat()))
}
fn cargo(s: &str, change: Option<(&str, Option<&str>)>) -> Result<(Vec<Row>, String)> {
    let mut doc = s.parse::<DocumentMut>().map_err(|_| COMPLEX)?;
    if doc.contains_key("include") {
        return Err(COMPLEX.into());
    }
    let mut result = vec![];
    if let Some(t) = doc.get("http") {
        if let Some(v) = t.as_table().ok_or(COMPLEX)?.get("proxy") {
            result.push(row("http.proxy", v.as_str().ok_or(COMPLEX)?, true))
        }
    }
    if let Some((_, v)) = change {
        if let Some(value) = v {
            if !doc.contains_key("http") {
                doc["http"] = Item::Table(Table::new())
            }
            doc["http"]["proxy"] = toml_edit::value(value);
        } else if let Some(t) = doc.get_mut("http") {
            t.as_table_mut().ok_or(COMPLEX)?.remove("proxy");
        }
    }
    let text = doc.to_string();
    Ok((
        result,
        if newline(s) == "\r\n" {
            text.replace("\r\n", "\n").replace('\n', "\r\n")
        } else {
            text
        },
    ))
}
fn parse(tool: &str, s: &str, change: Option<(&str, Option<&str>)>) -> Result<(Vec<Row>, String)> {
    match tool {
        "pip" => pip(s, change),
        "conda" => conda(s, change),
        "cargo" => cargo(s, change),
        "yarn" => yarn(s, change),
        _ => Err(COMPLEX.into()),
    }
}
pub fn rows(tool: &str, s: &str) -> Result<Vec<Row>> {
    Ok(parse(tool, s, None)?.0)
}
pub fn edit(tool: &str, s: &str, k: &str, v: Option<&str>) -> Result<String> {
    if !allowed(tool, k) || rows(tool, s)?.iter().any(|r| !r.editable) {
        return Err("非标准值或含认证信息，拒绝修改".into());
    }
    let after = parse(tool, s, Some((k, v)))?.1;
    if rows(tool, &after)?
        .iter()
        .find(|r| r.key == k)
        .map(|r| r.value.as_str())
        != v
    {
        return Err(COMPLEX.into());
    }
    Ok(after)
}
#[test]
fn yarn_preserves() {
    let s = "# keep\nnodeLinker: node-modules\nhttpsProxy: \"http://localhost:7890\"\n";
    let updated = edit("yarn", s, "httpsProxy", Some("http://127.0.0.1:7897")).unwrap();
    assert!(updated.starts_with("# keep\nnodeLinker: node-modules\n"));
    assert_eq!(
        edit("yarn", &updated, "httpsProxy", None).unwrap(),
        "# keep\nnodeLinker: node-modules\n"
    );
    for bad in [
        "networkSettings: {}",
        "httpsProxy: x\nhttpsProxy: y",
        "httpProxy: ${SECRET}",
    ] {
        assert!(edit("yarn", bad, "httpsProxy", Some("http://localhost:7897")).is_err());
    }
}
fn yarn(s: &str, change: Option<(&str, Option<&str>)>) -> Result<(Vec<Row>, String)> {
    let mut root = yaml(s)?;
    if root.contains_key("networkSettings") {
        return Err("检测到 Yarn networkSettings，域名规则请在原文件中管理".into());
    }
    let mut result = vec![];
    let mut lines: Vec<_> = s.split_inclusive('\n').map(str::to_owned).collect();
    let mut found = None;
    for key in ["httpProxy", "httpsProxy"] {
        if let Some(v) = root.get(key) {
            let text = v.as_str().ok_or(COMPLEX)?;
            let i = lines
                .iter()
                .position(|l| l.starts_with(&format!("{key}:")))
                .ok_or(COMPLEX)?;
            let raw = lines[i].split_once(':').ok_or(COMPLEX)?.1.trim();
            if raw != text && raw != format!("\"{text}\"") && raw != format!("'{text}'") {
                return Err(COMPLEX.into());
            }
            result.push(row(key, text, true));
            if change.is_some_and(|(k, _)| k == key) {
                found = Some(i)
            }
        }
    }
    if let Some((k, v)) = change {
        if let Some(i) = found {
            lines.remove(i);
        }
        if let Some(value) = v {
            let pos = found.unwrap_or(lines.len());
            insert(&mut lines, pos, format!("{k}: \"{value}\""), newline(s));
            root.insert(Value::from(k), Value::from(value));
        } else {
            root.remove(k);
        }
        if yaml(&lines.concat())? != root {
            return Err(COMPLEX.into());
        }
    }
    Ok((result, lines.concat()))
}
#[test]
fn external_proxy_detection() {
    let tmp = tempfile::tempdir().unwrap();
    let f = tmp.path().join("pip.ini");
    assert!(!other_proxy("pip", &f));
    std::fs::write(&f, "[global]\nindex-url = https://example.org").unwrap();
    assert!(!other_proxy("pip", &f));
    std::fs::write(&f, "[install]\nproxy = http://user:secret@example.org:443").unwrap();
    assert!(other_proxy("pip", &f));
    std::fs::write(&f, "channels: [defaults]").unwrap();
    assert!(!other_proxy("conda", &f));
    std::fs::write(&f, "proxy_servers: {https: http://localhost:7890}").unwrap();
    assert!(other_proxy("conda", &f));
}
// Also checked at preview and apply. Never return the contents of an extra source.
fn other_proxy(tool: &str, file: &std::path::Path) -> bool {
    match crate::config::read(file) {
        Ok(None) => false,
        Ok(Some(text)) => rows(tool, &text).map_or(true, |r| !r.is_empty()),
        Err(_) => true,
    }
}
pub fn guard_sources(tool: &str, file: &std::path::Path) -> Result<()> {
    let user = PathBuf::from(env::var_os("USERPROFILE").ok_or("用户目录不可用")?);
    guard_extra(tool, &user, file, true)
}
fn guard_extra(
    tool: &str,
    user: &std::path::Path,
    file: &std::path::Path,
    sources: bool,
) -> Result<()> {
    // Active environment paths are hints only, never configuration search roots.
    if (matches!(tool, "pip" | "conda") && env::var_os("CONDA_PREFIX").is_some())
        || (tool == "pip" && env::var_os("VIRTUAL_ENV").is_some())
    {
        return Err("检测到活动环境线索，未读取环境内的配置，已暂停写入。".into());
    }
    let check = |path: PathBuf| {
        path != file
            && if sources {
                path.try_exists().unwrap_or(true)
            } else {
                other_proxy(tool, &path)
            }
    };
    let system = |suffix: &str| {
        env::var_os("PROGRAMDATA")
            .map(PathBuf::from)
            .is_some_and(|p| !p.is_absolute() || check(p.join(suffix)))
    };
    let conflict = match tool {
        "pip" => system("pip/pip.ini"),
        "conda" => {
            [
                ".config/conda/.condarc",
                ".config/conda/condarc",
                ".conda/.condarc",
                ".conda/condarc",
            ]
            .iter()
            .any(|suffix| check(user.join(suffix)))
                || system("conda/.condarc")
                || system("conda/condarc")
        }
        _ => false,
    };
    if conflict {
        return Err("检测到其他配置来源或无法安全解析，已暂停写入。请先核对来源。".into());
    }
    Ok(())
}
