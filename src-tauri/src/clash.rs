#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn group_numbers_are_one_based_and_bound_to_the_scanned_order() {
        let info = Info {
            groups: vec!["DIRECT".into(), "Development".into(), "Other".into()],
            ..Default::default()
        };
        assert_eq!(
            serde_json::to_value(&info).unwrap()["groups"],
            serde_json::json!(["DIRECT", "#1", "#2"])
        );
        assert_eq!(info.resolve_group("#1", &info).unwrap(), "Development");
        for bad in ["#0", "#01", "#3", "Other", "private.invalid"] {
            assert!(info.resolve_group(bad, &info).is_err());
        }
        let other = Info {
            groups: vec!["DIRECT".into(), "Other".into(), "Development".into()],
            ..Default::default()
        };
        assert!(info.resolve_group("#1", &other).is_err());
        assert_eq!(info.resolve_group("DIRECT", &other).unwrap(), "DIRECT");
        let old = "prepend: []\n";
        let changed = edit(old, "github.com", info.resolve_group("#1", &info).unwrap()).unwrap();
        assert!(changed.contains("DOMAIN,github.com,Development"));
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("rules.yaml");
        let change = config::Change {
            file: file.clone(),
            before: Some(old.into()),
            after: changed,
            label: "Clash".into(),
        };
        fs::write(&file, "# external").unwrap();
        assert!(change.write(false).is_err());
        fs::write(&file, old).unwrap();
        change.write(false).unwrap();
        assert!(change.matches(false));
        fs::write(&file, "# external").unwrap();
        assert!(change.write(true).is_err());
        assert_eq!(fs::read(&file).unwrap(), b"# external");
        fs::write(&file, &change.after).unwrap();
        change.write(true).unwrap();
        assert_eq!(fs::read(&file).unwrap(), old.as_bytes());
    }
    #[test]
    fn no_private_rules_groups_or_runtime_fields_leave_native_code() {
        let rows = rows("prepend: ['DOMAIN,private.invalid,DIRECT','DOMAIN,github.com,private.invalid','DOMAIN-KEYWORD,private,DIRECT']").unwrap();
        let json = serde_json::to_string(&rows).unwrap();
        assert!(json.contains("github.com"));
        assert!(!json.contains("private"));
        let info = Info {
            groups: vec!["DIRECT".into(), "private.invalid".into()],
            rules: vec!["DOMAIN-KEYWORD,hub,private.invalid,extra".into()],
            ..Default::default()
        };
        assert!(!serde_json::to_string(&info).unwrap().contains("private"));
        let hit = info.hit("github.com").unwrap();
        assert!(!hit.contains("private") && !hit.contains("extra"));
        assert!(info.hit("hub.private.invalid").is_none());
    }
    #[test]
    fn merge() {
        let old = "prepend:\n  - 'DOMAIN,gitlab.com,DIRECT'\nappend: []\ndelete: []\n";
        let next = edit(old, "github.com", "Test").unwrap();
        assert!(next.contains("DOMAIN,github.com,Test"));
        assert!(next.contains("DOMAIN,gitlab.com,DIRECT"));
        assert!(edit(&next, "github.com", "Test").is_err());
        assert!(edit(old, "gitlab.com", "Test").is_err());
    }
    #[test]
    fn shadow() {
        assert!(matches_host(
            "DOMAIN-SUFFIX,github.com,PROXY",
            "api.github.com"
        ));
        assert!(!matches_host(
            "DOMAIN-SUFFIX,github.com,PROXY",
            "notgithub.com"
        ));
        assert!(matches_host("DOMAIN-KEYWORD,hub,DIRECT", "github.com"));
    }
}
use crate::{
    config::{self, Row},
    Result,
};
use serde::Serialize;
use serde_yaml::Value;
use std::{
    env, fs,
    net::{SocketAddr, TcpStream},
    path::{Path, PathBuf},
    time::Duration,
};
fn root() -> Result<PathBuf> {
    Ok(
        PathBuf::from(env::var_os("APPDATA").ok_or("无法定位 AppData")?)
            .join("io.github.clash-verge-rev.clash-verge-rev"),
    )
}
fn yaml(s: &str) -> Result<Value> {
    serde_yaml::from_str(s).map_err(|_| "无法解析 Clash YAML，已停止写入".into())
}
fn load(p: &Path) -> Result<Value> {
    yaml(&fs::read_to_string(p).map_err(|_| "未检测到 Clash Verge Rev 配置")?)
}
fn profile_in(dir: &Path) -> Result<PathBuf> {
    let data = load(&dir.join("profiles.yaml"))?;
    let list = data["items"].as_sequence().ok_or("配置列表不可用")?;
    let find = |id: &Value| list.iter().find(|x| id.is_string() && &x["uid"] == id);
    let cur = find(&data["current"]).ok_or("无当前订阅")?;
    let item = find(&cur["option"]["rules"])
        .filter(|x| x["type"].as_str() == Some("rules"))
        .ok_or("订阅未绑定规则扩展")?;
    if list
        .iter()
        .filter(|x| x["option"]["rules"] == item["uid"])
        .count()
        != 1
    {
        return Err("当前规则扩展由多个订阅共用，请在 Clash 中管理".into());
    }
    let filename = item["file"].as_str().ok_or("无规则文件")?;
    let stem = filename.strip_suffix(".yaml").ok_or("非 YAML 文件")?;
    if stem.is_empty()
        || !stem
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
        || list
            .iter()
            .any(|x| x["uid"] != item["uid"] && x["file"] == item["file"])
    {
        return Err("规则文件路径异常".into());
    }
    let file = dir.join("profiles").join(filename);
    if !file.is_file() {
        return Err("扩展文件不存在".into());
    }
    Ok(file)
}
pub fn profile() -> Result<PathBuf> {
    profile_in(&root()?)
}
fn matches_host(r: &str, h: &str) -> bool {
    let mut parts = r.split(',');
    let kind = parts.next().unwrap_or_default();
    let key = parts.next().unwrap_or_default().to_lowercase();
    match kind {
        "DOMAIN" => h == key,
        "DOMAIN-SUFFIX" => h == key || h.ends_with(&format!(".{key}")),
        "DOMAIN-KEYWORD" => h.contains(&key),
        _ => false,
    }
}
fn fields(s: &str) -> Option<(&str, &str, &str)> {
    let mut f = s.split(',');
    let (kind, h, g) = (f.next()?, f.next()?, f.next()?);
    if !matches!(kind, "DOMAIN" | "DOMAIN-SUFFIX" | "DOMAIN-KEYWORD")
        || h.contains(['@', '/', '?'])
        || g.contains(['@', '/', '?'])
    {
        return None;
    }
    Some((kind, h, g))
}
fn prepend(data: &Value) -> Result<&Vec<Value>> {
    data["prepend"]
        .as_sequence()
        .ok_or("不支持的前置规则格式".into())
}
pub fn rows(s: &str) -> Result<Vec<Row>> {
    let data = yaml(s)?;
    Ok(prepend(&data)?
        .iter()
        .filter_map(|x| fields(x.as_str()?))
        .map(|(kind, h, g)| Row {
            key: if !config::public_route(h) || kind == "DOMAIN-KEYWORD" {
                "其他规则（已隐藏）".into()
            } else if kind == "DOMAIN" {
                h.into()
            } else {
                format!("{kind}:{h}")
            },
            value: if g == "DIRECT" && config::public_route(h) && kind != "DOMAIN-KEYWORD" {
                "DIRECT"
            } else {
                "已隐藏"
            }
            .into(),
            editable: false,
        })
        .collect())
}
pub fn edit(old: &str, h: &str, g: &str) -> Result<String> {
    if !config::domain(h) || g.trim() != g || g.is_empty() || g.contains([',', '\r', '\n', '@']) {
        return Err("非法规则".into());
    }
    let mut expected = yaml(old)?;
    if prepend(&expected)?
        .iter()
        .filter_map(|v| v.as_str())
        .any(|r| matches_host(r, h))
    {
        return Err("已存在覆盖该域名的前置规则，请在 Clash 中核对".into());
    }
    let rule = format!("DOMAIN,{h},{g}");
    let quoted = serde_json::to_string(&rule).unwrap();
    let mut after = String::new();
    let nl = if old.contains("\r\n") { "\r\n" } else { "\n" };
    for line in old.split_inclusive('\n') {
        if matches!(line.trim_end(), "prepend:" | "prepend: []") {
            after.push_str(&format!("prepend:{nl}  - {quoted}{nl}"))
        } else {
            after.push_str(line)
        }
    }
    expected["prepend"]
        .as_sequence_mut()
        .unwrap()
        .insert(0, Value::String(rule));
    if yaml(&after)? != expected {
        return Err("规则排版不兼容，请手动添加".into());
    }
    Ok(after)
}
#[derive(Serialize, Default)]
pub struct Info {
    port: Option<u16>,
    online: bool,
    #[serde(serialize_with = "group_ids")]
    groups: Vec<String>,
    mode: String,
    count: usize,
    #[serde(skip)]
    pub rules: Vec<String>,
}
fn group_ids<S: serde::Serializer>(
    groups: &[String],
    serializer: S,
) -> std::result::Result<S::Ok, S::Error> {
    groups
        .iter()
        .enumerate()
        .filter(|(_, name)| !name.is_empty())
        .map(|(i, _)| {
            if i == 0 {
                "DIRECT".to_owned()
            } else {
                format!("#{i}")
            }
        })
        .collect::<Vec<_>>()
        .serialize(serializer)
}

pub fn info() -> Info {
    let Ok(runtime) = root().and_then(|dir| load(&dir.join("clash-verge.yaml"))) else {
        return Info::default();
    };
    let port = runtime["mixed-port"]
        .as_u64()
        .and_then(|n| u16::try_from(n).ok())
        .filter(|n| *n > 0);
    let online = port.is_some_and(|p| {
        TcpStream::connect_timeout(
            &SocketAddr::from(([127, 0, 0, 1], p)),
            Duration::from_millis(300),
        )
        .is_ok()
    });
    let mut groups = vec!["DIRECT".into()];
    if let Some(seq) = runtime["proxy-groups"].as_sequence() {
        for group in seq {
            // Never renumber later groups when a malformed name is skipped.
            let name = group["name"]
                .as_str()
                .filter(|s| s.trim() == *s && !s.contains([',', '@', '\r', '\n']) && *s != "DIRECT")
                .unwrap_or_default();
            groups.push(name.into());
        }
    }
    let rules: Vec<_> = runtime["rules"]
        .as_sequence()
        .into_iter()
        .flatten()
        .filter_map(|x| x.as_str().map(String::from))
        .collect();
    Info {
        port,
        online,
        groups,
        mode: runtime["mode"]
            .as_str()
            .filter(|v| matches!(*v, "rule" | "global" | "direct"))
            .unwrap_or("")
            .into(),
        count: rules.len(),
        rules,
    }
}
pub fn group_index(id: &str) -> Option<usize> {
    if id == "DIRECT" {
        return Some(0);
    }
    let index = id.strip_prefix('#')?.parse::<usize>().ok()?;
    (index > 0 && format!("#{index}") == id).then_some(index)
}
impl Info {
    pub fn resolve_group(&self, id: &str, current: &Info) -> Result<&str> {
        const INVALID: &str = "请先选择有效的策略组";
        let index = group_index(id).ok_or(INVALID)?;
        let group = self
            .groups
            .get(index)
            .filter(|g| !g.is_empty())
            .ok_or(INVALID)?;
        if current.groups.get(index) != Some(group) {
            return Err("来源已变化，请重新扫描".into());
        }
        Ok(group)
    }
    pub fn hit(&self, h: &str) -> Option<String> {
        if !config::public_route(h) {
            return None;
        }
        self.rules
            .iter()
            .enumerate()
            .find(|(_, r)| matches_host(r, h) && fields(r).is_some())
            .and_then(|(i, r)| {
                let (kind, _, group) = fields(r)?;
                let target = if group == "DIRECT" { "DIRECT" } else { "…" };
                Some(format!("#{} · {kind} → {target}", i + 1))
            })
    }
}
#[test]
fn active_profile() {
    let d = tempfile::tempdir().unwrap();
    fs::create_dir(d.path().join("profiles")).unwrap();
    let target = d.path().join("profiles/X.yaml");
    fs::write(&target, "prepend: []").unwrap();
    fs::write(d.path().join("profiles.yaml"),"current: A\nitems:\n- {uid: B, option: {rules: Y}}\n- {uid: A, option: {rules: X}}\n- {uid: X, type: rules, file: X.yaml}\n").unwrap();
    assert_eq!(profile_in(d.path()).unwrap(), target);
}
#[test]
fn shared_extension_is_not_owned() {
    let d = tempfile::tempdir().unwrap();
    fs::create_dir(d.path().join("profiles")).unwrap();
    fs::write(d.path().join("profiles/X.yaml"), "prepend: []").unwrap();
    fs::write(d.path().join("profiles.yaml"),"current: A\nitems:\n- {uid: B, option: {rules: X}}\n- {uid: A, option: {rules: X}}\n- {uid: X, type: rules, file: X.yaml}\n").unwrap();
    assert!(profile_in(d.path()).is_err());
}
