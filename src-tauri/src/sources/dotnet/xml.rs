//! A deliberately small subset, not an evaluator of the NuGet settings hierarchy.
use super::{local, Check, COMPLEX, CREDENTIALS, PUBLIC};
use quick_xml::{
    events::{BytesStart, Event},
    Reader,
};

#[derive(Default)]
pub(super) struct Settings {
    pub source: bool,
    pub clear: bool,
    pub proxy: bool,
    pub exclude: bool,
}

const PRIVATE: &str = "存在自定义、非标准或多个包源，已隐藏地址。";

fn add(tag: &BytesStart, sources: bool, settings: &mut Settings) -> Check<()> {
    // quick-xml tokenizes adjacent attributes too. Require XML separators and
    // forbid entities or interpolation instead of expanding user-controlled data.
    let raw = tag.attributes_raw();
    if raw.contains(['&', '<', '%'])
        || raw
            .match_indices(['\'', '"'])
            .enumerate()
            .any(|(i, (pos, _))| {
                i % 2 == 1
                    && raw
                        .as_bytes()
                        .get(pos + 1)
                        .is_some_and(|b| !b.is_ascii_whitespace())
            })
    {
        return Err(COMPLEX);
    }
    let (mut key, mut value) = (None, None);
    for attr in tag.attributes() {
        let attr = attr.map_err(|_| COMPLEX)?;
        match attr.key.0 {
            "key" => key = Some(attr.value),
            "value" => value = Some(attr.value),
            "protocolVersion" if sources && attr.value == "3" => (),
            _ => return Err(COMPLEX),
        }
    }
    let (Some(key), Some(value)) = (key.as_deref(), value.as_deref()) else {
        return Err(COMPLEX);
    };
    if sources {
        if settings.source
            || value != PUBLIC
            || key.is_empty()
            || !key
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
        {
            return Err(PRIVATE);
        }
        settings.source = true;
    } else {
        match key {
            "http_proxy" if !settings.proxy && local(value) => settings.proxy = true,
            "no_proxy"
                if !settings.exclude
                    && !value.is_empty()
                    && value
                        .bytes()
                        .all(|b| b.is_ascii_alphanumeric() || b".,*-: ".contains(&b)) =>
            {
                settings.exclude = true
            }
            "http_proxy.user" | "http_proxy.password" => return Err(CREDENTIALS),
            _ => return Err(COMPLEX),
        }
    }
    Ok(())
}

pub(super) fn parse(text: &str) -> Check<Settings> {
    if text.chars().any(|c| {
        matches!(c, '\u{fffe}' | '\u{ffff}') || (c < ' ' && !matches!(c, '\n' | '\r' | '\t'))
    }) {
        return Err(COMPLEX);
    }
    let mut reader = Reader::from_str(text);
    reader.config_mut().enable_all_checks(true);
    let mut settings = Settings::default();
    let (mut sources, mut config) = (false, false);
    enum Level {
        Before,
        Root,
        Sources,
        Config,
        Done,
    }
    use Level::*;
    let mut level = Before;
    loop {
        let pos = reader.buffer_position();
        match reader.read_event().map_err(|_| COMPLEX)? {
            Event::Decl(d)
                if pos == 0
                    && matches!(
                        d.as_ref(),
                        "xml version=\"1.0\""
                            | "xml version=\"1.0\" encoding=\"utf-8\""
                            | "xml version=\"1.0\" encoding=\"UTF-8\""
                    ) =>
            {
                ()
            }
            Event::Comment(_) => (),
            Event::Text(t) if t.as_ref().bytes().all(|b| b.is_ascii_whitespace()) => (),
            Event::Start(tag) if tag.attributes_raw().trim_ascii().is_empty() => {
                level = match (&level, tag.name().0) {
                    (Before, "configuration") => Root,
                    (Root, "packageSources") if !sources => {
                        sources = true;
                        Sources
                    }
                    (Root, "config") if !config => {
                        config = true;
                        Config
                    }
                    (Root, "disabledPackageSources") => {
                        return Err("含包源禁用设置，未推断启用状态。")
                    }
                    (Root, "packageSourceMapping") => {
                        return Err("含包源映射，请按项目依赖核对适用范围。")
                    }
                    (
                        Root,
                        "packageSourceCredentials" | "apikeys" | "apiKeys" | "clientCertificates",
                    ) => return Err(CREDENTIALS),
                    _ => return Err(COMPLEX),
                };
            }
            Event::Empty(tag) => match (&level, tag.name().0) {
                (Sources, "clear")
                    if !settings.clear
                        && !settings.source
                        && tag.attributes_raw().trim_ascii().is_empty() =>
                {
                    settings.clear = true
                }
                (Sources, "add") => add(&tag, true, &mut settings)?,
                (Config, "add") => add(&tag, false, &mut settings)?,
                _ => return Err(COMPLEX),
            },
            // The reader checks the closing name against the corresponding start.
            Event::End(_) => {
                level = match level {
                    Sources | Config => Root,
                    Root => Done,
                    _ => return Err(COMPLEX),
                }
            }
            Event::Eof if matches!(level, Done) => return Ok(settings),
            _ => return Err(COMPLEX),
        }
    }
}
