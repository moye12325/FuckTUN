use super::{entry, pending, port, public, Entry, MVN};
use quick_xml::{events::Event, Reader};
use std::collections::{BTreeMap, BTreeSet};

pub(super) fn maven(text: &str) -> Entry {
    parse(text).unwrap_or_else(|| pending("mvn", MVN))
}
// Only a single mirror and a single explicit proxy can be summarized. Do not
// resolve entities or interpret settings interpolation, profiles or credentials.
fn parse(text: &str) -> Option<Entry> {
    let mut reader = Reader::from_str(text);
    reader.config_mut().enable_all_checks(true);
    let mut stack = Vec::<String>::new();
    let mut seen = BTreeSet::new();
    let mut fields = BTreeMap::new();
    let mut decl = false;
    let leaf = |stack: &[String]| {
        if stack[2] == "proxy" && stack[3] == "id" {
            "proxyId".into()
        } else {
            stack[3].clone()
        }
    };
    loop {
        match reader.read_event().ok()? {
            Event::Decl(_) if !decl && seen.is_empty() => decl = true,
            Event::Comment(_) => (),
            Event::Start(start) => {
                let name = start.name().as_ref().to_owned();
                let allowed = match stack.last().map(String::as_str) {
                    None => name == "settings",
                    Some("settings") => matches!(name.as_str(), "mirrors" | "proxies"),
                    Some("mirrors") => name == "mirror",
                    Some("proxies") => name == "proxy",
                    Some("mirror") => matches!(name.as_str(), "id" | "name" | "url" | "mirrorOf"),
                    Some("proxy") => matches!(
                        name.as_str(),
                        "id" | "active" | "protocol" | "host" | "port" | "nonProxyHosts"
                    ),
                    _ => false,
                };
                if !allowed || !seen.insert((stack.last().cloned(), name.clone())) {
                    return None;
                }
                for attr in start.attributes() {
                    let attr = attr.ok()?;
                    if !stack.is_empty()
                        || !matches!(
                            attr.key.as_ref(),
                            "xmlns" | "xmlns:xsi" | "xsi:schemaLocation"
                        )
                        || attr.value.contains('&')
                    {
                        return None;
                    }
                    if attr.key.as_ref() == "xmlns"
                        && !matches!(
                            attr.value.as_ref(),
                            "http://maven.apache.org/SETTINGS/1.0.0"
                                | "http://maven.apache.org/SETTINGS/1.1.0"
                                | "http://maven.apache.org/SETTINGS/1.2.0"
                                | "http://maven.apache.org/SETTINGS/1.3.0"
                        )
                    {
                        return None;
                    }
                }
                stack.push(name);
            }
            Event::Text(data) => {
                let value = data.as_ref().trim();
                if value.is_empty() {
                    continue;
                }
                if stack.len() != 4
                    || value.contains("${")
                    || fields.insert(leaf(&stack), value.to_owned()).is_some()
                {
                    return None;
                }
            }
            Event::End(_) => {
                if stack.len() == 4 && !fields.contains_key(&leaf(&stack)) {
                    return None;
                }
                stack.pop()?;
            }
            Event::Eof if stack.is_empty() && !seen.is_empty() => break,
            _ => return None,
        }
    }
    let has = |element: &str| seen.iter().any(|(_, name)| name == element);
    let field = |name: &str| fields.get(name).map(String::as_str);
    let (endpoint, note) = if has("mirror") {
        if field("id")? == field("mirrorOf")? {
            return None;
        }
        let note = match field("mirrorOf")? {
            "central" => "镜像仅声明匹配 central，不代表所有依赖都从这里下载。",
            "*" => "镜像声明匹配 *，未核实全局和项目配置。",
            _ => return None,
        };
        (
            Some(public(
                field("url")?,
                &[
                    "https://repo.maven.apache.org/maven2/",
                    "https://maven.aliyun.com/repository/public/",
                    "https://maven.aliyun.com/repository/central/",
                ],
            )?),
            note,
        )
    } else {
        (None, "未发现用户镜像声明，未读取项目或全局仓库。")
    };
    let route = if has("proxy") {
        if !matches!(field("host")?, "127.0.0.1" | "localhost")
            || !port(field("port")?)
            || !matches!(field("protocol")?, "https" | "http")
        {
            return None;
        }
        match field("active")? {
            "false" => "用户代理明确标记为未启用。",
            "true" if field("nonProxyHosts").is_some() => "声明启用本机代理，并设置了排除列表。",
            "true" => "声明启用本机代理，未发现排除列表。",
            _ => return None,
        }
    } else {
        "未发现用户代理声明。"
    };
    let mut row = entry("mvn", MVN, endpoint, "用户 settings.xml", note);
    row.route = Some(route);
    Some(row)
}
