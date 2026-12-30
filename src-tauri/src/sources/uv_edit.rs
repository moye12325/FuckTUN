//! Pure preview for an existing user declaration; no file creation or publication.
use super::super::{guarded, Plan};
use super::{Path, PathBuf, Vars, PYPI, TUNA, UV};
use std::{io::Read, os::windows::io::AsRawHandle};
use windows::Win32::{
    Foundation::HANDLE,
    Storage::FileSystem::{
        GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION, FILE_ATTRIBUTE_READONLY,
    },
};

const LIMIT: usize = 1024;

fn blocks(key: &str) -> bool {
    matches!(key, "PROXY" | "NETRC")
        || key.ends_with("_PROXY")
        || [
            "UV_",
            "PIP_",
            "XDG_",
            "CONDA_",
            "WIN_PD_OVERRIDE_",
            "VIRTUAL_ENV",
            "PYTHON",
        ]
        .iter()
        .any(|prefix| key.starts_with(prefix))
}

// The shared projection omits e.g. XDG_CONFIG_HOME and NETRC. Never store values.
pub(super) fn environment(mut env: Vars) -> Vars {
    for (key, _) in std::env::vars_os() {
        let key = key.to_string_lossy().to_ascii_uppercase();
        if blocks(&key) {
            env.entry(key).or_default();
        }
    }
    env
}

// Narrow byte grammar in addition to TOML validation. In particular an escaped URL,
// reordered keys or a matching URL inside a comment cannot select the edit span.
fn declaration(text: &str) -> Option<(&'static str, usize)> {
    if text.len() > LIMIT || text.starts_with('\u{feff}') || text.contains('\0') {
        return None;
    }
    let doc = text.parse().ok()?;
    let (from, _) = super::uv(&doc)?;
    let from = match from {
        PYPI => PYPI,
        TUNA => TUNA,
        _ => return None,
    };
    let newline = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let mut fields = Vec::new();
    let mut offset = 0;
    for line in text.split(newline) {
        if line.contains(['\r', '\n']) {
            return None;
        }
        let code = line.split('#').next()?.trim_matches([' ', '\t']);
        if !code.is_empty() {
            fields.push((offset, line, code));
        }
        offset += line.len() + newline.len();
    }
    let value = |field: &str, key: &str, expected: &str| {
        field.split_once('=').is_some_and(|(k, v)| {
            k.trim_end_matches([' ', '\t']) == key && v.trim_start_matches([' ', '\t']) == expected
        })
    };
    let (url, default) = match fields.as_slice() {
        [(_, _, "[[index]]"), url, default] => (url, default),
        [(_, _, "[[index]]"), (_, _, name), url, default] if value(name, "name", "\"main\"") => {
            (url, default)
        }
        _ => return None,
    };
    if !value(url.2, "url", &format!("\"{from}\"")) || !value(default.2, "default", "true") {
        return None;
    }
    Some((from, url.0 + url.1.find(from)?))
}

fn plan(text: &str) -> Option<Plan> {
    let (from, start) = declaration(text)?;
    let to = if from == PYPI { TUNA } else { PYPI };
    let mut after = text.to_owned();
    after.replace_range(start..start + from.len(), to);
    if declaration(&after)? != (to, start) {
        return None;
    }
    Some(Plan {
        key: "public-source",
        from: Some(from.into()),
        to: to.into(),
        after,
    })
}

pub(super) fn preview(
    home: Option<&Path>,
    system: Option<&Path>,
    env: &Vars,
) -> Option<(PathBuf, String, Plan)> {
    if env.keys().any(|key| blocks(key)) || !matches!(guarded::read(&system?.join(UV)), Ok(None)) {
        return None;
    }
    let path = home?.join(UV);
    let _parents = guarded::pin(path.parent()?).ok()??;
    let file = guarded::open(&path, false, LIMIT as u64).ok()??;
    let mut info = BY_HANDLE_FILE_INFORMATION::default();
    // SAFETY: the file owns this handle throughout the synchronous query.
    unsafe { GetFileInformationByHandle(HANDLE(file.as_raw_handle()), &mut info) }.ok()?;
    if info.nNumberOfLinks != 1 || info.dwFileAttributes & FILE_ATTRIBUTE_READONLY.0 != 0 {
        return None;
    }
    let mut text = String::new();
    file.take(LIMIT as u64 + 1).read_to_string(&mut text).ok()?;
    let plan = plan(&text)?;
    Some((path, text, plan))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    const SIMPLE: &str = "[[index]]\nurl=\"https://pypi.org/simple/\"\ndefault=true\n";

    #[test]
    fn preview_changes_only_the_url_and_rereads_the_snapshot() {
        let root = tempfile::tempdir().unwrap();
        let h = root.path();
        let system = h.join("system");
        let file = h.join(UV);
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::create_dir(&system).unwrap();
        let named = format!(
            "# 保留 {TUNA}\r\n[[index]]\r\nname = \"main\"\r\n  url\t= \"{TUNA}\" # {TUNA}\r\ndefault = true"
        );
        for (before, from, to) in [(SIMPLE.to_owned(), PYPI, TUNA), (named, TUNA, PYPI)] {
            fs::write(&file, &before).unwrap();
            let get = || preview(Some(h), Some(&system), &Vars::new()).unwrap();
            let (path, original, plan) = get();
            assert_eq!(path, file);
            assert_eq!(original, before);
            assert_eq!(plan.key, "public-source");
            assert_eq!(plan.from.as_deref(), Some(from));
            assert_eq!(plan.to, to);
            assert_eq!(
                plan.after,
                before.replace(&format!("\"{from}\""), &format!("\"{to}\""))
            );
            assert_eq!(fs::read(&file).unwrap(), before.as_bytes());
            fs::write(&file, &plan.after).unwrap();
            assert_eq!(get().2.after, before);
        }
    }

    #[test]
    fn refuse_overrides_extra_layers_and_ambiguous_bytes() {
        let root = tempfile::tempdir().unwrap();
        let h = root.path();
        let system = h.join("system");
        let file = h.join(UV);
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::create_dir_all(system.join("uv")).unwrap();
        let get = |env: &Vars| preview(Some(h), Some(&system), env);
        let clean = Vars::new();
        assert!(get(&clean).is_none());
        for text in [
            SIMPLE.replace("true", "false"),
            SIMPLE.replace("default=true", ""),
            SIMPLE.replace(PYPI, "https://secret@pypi.org/simple/"),
            SIMPLE.replace(PYPI, "https://secret.invalid/simple/"),
            SIMPLE.replace(PYPI, PYPI.trim_end_matches('/')),
            SIMPLE.replace("org", r"\u006frg"),
            SIMPLE.replacen('\n', "\r\n", 1),
            format!("{SIMPLE}name=\"secret\""),
            format!("{SIMPLE}explicit=false"),
            format!("{SIMPLE}[pip]"),
            format!("{SIMPLE}{SIMPLE}"),
            format!("\u{feff}{SIMPLE}"),
            format!("{SIMPLE}#{}", "x".repeat(1024 - SIMPLE.len() - 1)),
            format!("index-url=\"{PYPI}\""),
        ] {
            fs::write(&file, text).unwrap();
            assert!(get(&clean).is_none());
        }
        fs::write(&file, SIMPLE).unwrap();
        assert!(get(&clean).is_some());
        for key in [
            "UV_DEFAULT_INDEX",
            "UV_CONFIG_FILE",
            "UV_INDEX_X_PASSWORD",
            "XDG_CONFIG_HOME",
            "VIRTUAL_ENV",
            "CONDA_PREFIX",
            "WIN_PD_OVERRIDE_APPDATA",
            "NETRC",
            "HTTPS_PROXY",
            "PIP_INDEX_URL",
        ] {
            assert!(
                get(&Vars::from([(key.into(), "secret".into())])).is_none(),
                "{key}"
            );
        }
        assert!(preview(Some(h), None, &clean).is_none());
        fs::write(system.join(UV), "").unwrap();
        assert!(get(&clean).is_none());
        fs::remove_file(system.join(UV)).unwrap();
        fs::hard_link(&file, h.join("alias")).unwrap();
        assert!(get(&clean).is_none());
    }
}
