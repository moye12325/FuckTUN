#[path = "uv_edit.rs"]
mod uv_edit;
use super::guarded::read;
use super::{entry, local_dir, public, Entry, Vars, MIRRORS, PYPI, TUNA};
use std::path::{Path, PathBuf};
use toml_edit::DocumentMut;

const UV: &str = "uv/uv.toml";
const PDM_PATH: &str = "pdm/pdm/config.toml";
const POETRY: &str = "pypoetry/config.toml";

const INDEX_NOTE: &str = "独立于 pip；项目配置和命令参数可能覆盖此声明。";
const UV_SINGLE_NOTE: &str = "用户级单一默认索引（只读候选）：文件中仅有一个 default = true 的索引。项目配置、环境变量或命令参数可能覆盖，未验证实际生效。";

// An additional index without default=true does not replace the default.
fn uv(doc: &DocumentMut) -> Option<(&str, &'static str)> {
    if doc.len() != 1 {
        return None;
    }
    if let Some(old) = doc.get("index-url") {
        return Some((old.as_str()?, INDEX_NOTE));
    }
    let list = doc.get("index")?.as_array_of_tables()?;
    if list.len() != 1 {
        return None;
    }
    let index = list.get(0)?;
    if index.get("default")?.as_bool() != Some(true)
        || index.iter().any(|(k, v)| match k {
            "name" => v.as_str().is_none_or(|s| s.is_empty()),
            "url" | "default" => false,
            _ => true,
        })
    {
        return None;
    }
    // Describe the declaration before public() normalizes a missing trailing slash.
    let url = index.get("url")?.as_str()?;
    let note = if matches!(url, PYPI | TUNA)
        && index.get("name").is_none_or(|v| v.as_str() == Some("main"))
    {
        UV_SINGLE_NOTE
    } else {
        INDEX_NOTE
    };
    Some((url, note))
}
fn pdm(doc: &DocumentMut) -> Option<(&str, &'static str)> {
    let index = doc.get("pypi")?.as_table()?;
    if doc.len() != 1 || index.len() != 1 {
        return None;
    }
    Some((index.get("url")?.as_str()?, INDEX_NOTE))
}

fn inspect(
    roaming: Option<&Path>,
    local: Option<&Path>,
    system: Option<&Path>,
    env: &Vars,
) -> [Entry; 3] {
    let active = env.contains_key("VIRTUAL_ENV") || env.contains_key("CONDA_PREFIX");
    let redirected = |prefix: &str| env.keys().any(|k| k.starts_with(prefix));
    let platform_override = redirected("WIN_PD_OVERRIDE_");
    let candidate = |tool,
                     dir: Option<&Path>,
                     path: &str,
                     blocked,
                     layer,
                     parse: fn(&DocumentMut) -> Option<(&str, &'static str)>| {
        let pending = |why| entry(tool, "默认索引候选", None, "待核对", why).pending();
        if active {
            return pending("检测到活动环境，请在对应环境中核对索引。");
        }
        if blocked {
            return pending("检测到工具环境变量，未跟随自定义配置路径。");
        }
        let (Some(home), Some(global)) = (
            dir.filter(|d| local_dir(d)),
            system.filter(|d| local_dir(d)),
        ) else {
            return pending("无法确认本地配置目录。");
        };
        if !matches!(read(&global.join(path)), Ok(None)) {
            return pending("系统层配置存在或不可读，未推断合并结果。");
        }
        match read(&home.join(path)) {
            Ok(None) => entry(
                tool,
                "默认索引候选",
                None,
                "未发现用户文件",
                "不从 pip 配置推断此工具的索引。",
            ),
            Ok(Some(text)) => {
                let parsed = text.parse::<DocumentMut>().ok().and_then(|doc| {
                    let (url, note) = parse(&doc)?;
                    Some((public(url, &[PYPI, TUNA, MIRRORS])?, note))
                });
                if let Some((endpoint, note)) = parsed {
                    entry(tool, "默认索引候选", Some(endpoint), layer, note)
                } else {
                    pending("未识别单一公共默认索引，已隐藏复杂配置和自定义地址。")
                }
            }
            Err(_) => pending("用户文件不可读或格式不受支持。"),
        }
    };
    // Poetry's repositories are publication destinations, not installation indexes.
    let poetry_layer = if platform_override || redirected("POETRY_") {
        None
    } else {
        match roaming
            .filter(|d| local_dir(d))
            .and_then(|d| read(&d.join(POETRY)).ok())
        {
            Some(Some(text)) => match text.parse::<DocumentMut>() {
                Ok(doc)
                    if doc
                        .get("repositories")
                        .and_then(|v| v.as_table_like())
                        .is_some_and(|t| !t.is_empty()) =>
                {
                    Some("仅检测到发布配置")
                }
                Ok(_) => Some("未扫描项目"),
                Err(_) => None,
            },
            Some(None) => Some("未扫描项目"),
            None => None,
        }
    };
    let poetry = entry(
        "poetry",
        "项目安装源",
        None,
        poetry_layer.unwrap_or("待核对"),
        "发布仓库不是安装源。请查看项目 pyproject.toml 的 tool.poetry.source。",
    );
    let mut user = candidate(
        "uv",
        roaming,
        UV,
        redirected("UV_")
            || redirected("XDG_")
            || env.contains_key("WIN_PD_OVERRIDE_APPDATA")
            || env.contains_key("WIN_PD_OVERRIDE_COMMON_APPDATA"),
        "用户 uv.toml",
        uv,
    );
    if user.endpoint.is_some()
        && uv_edit::preview(roaming, system, env)
            .is_some_and(|(_, _, plan)| plan.from.as_deref() == user.endpoint)
    {
        user.switchable = true;
        user.note = "仅切换用户级单一默认索引。项目配置或命令参数可能覆盖，未验证实际生效。";
    }
    [
        user,
        candidate(
            "pdm",
            local,
            PDM_PATH,
            platform_override || redirected("PDM_"),
            "PDM 用户 config.toml",
            pdm,
        ),
        if poetry_layer.is_none() {
            poetry.pending()
        } else {
            poetry
        },
    ]
}
fn dir(key: &str) -> Option<PathBuf> {
    std::env::var_os(key).map(PathBuf::from)
}

/// Native only. Re-run and compare the path and original bytes before confirmation.
pub(crate) fn preview_uv() -> crate::Result<(PathBuf, String, super::Plan)> {
    uv_edit::preview(
        dir("APPDATA").as_deref(),
        dir("PROGRAMDATA").as_deref(),
        &uv_edit::environment(Vars::new()),
    )
    .ok_or_else(|| "仅支持无覆盖、可安全读取的单一 uv 公共默认索引。".into())
}

pub(super) fn scan(env: &Vars) -> [Entry; 3] {
    inspect(
        dir("APPDATA").as_deref(),
        dir("LOCALAPPDATA").as_deref(),
        dir("PROGRAMDATA").as_deref(),
        &uv_edit::environment(env.clone()),
    )
}
#[cfg(test)]
mod tests {
    #[test]
    fn uv_semantic_read_is_not_byte_format_or_write_eligibility() {
        let root = tempfile::tempdir().unwrap();
        let text = format!(
            "# {}\n[[index]]\ndefault=true\nurl='{}'",
            "x".repeat(1025),
            PYPI
        );
        write(root.path(), UV, &text);
        let uv = &fixture(root.path(), &Vars::new())[0];
        assert_eq!(uv.note, UV_SINGLE_NOTE);
        assert!(!uv.switchable);
    }
    #[test]
    fn python_rejects_ancestor_junctions() {
        let root = tempfile::tempdir().unwrap();
        let target = root.path().join("other");
        write(&target, UV, SINGLE);
        let link = root.path().join("roaming");
        use std::os::windows::process::CommandExt;
        let output = std::process::Command::new("cmd.exe")
            .creation_flags(0x08000000) // CREATE_NO_WINDOW
            .current_dir(root.path())
            .args(["/d", "/c", "mklink", "/J", "roaming", "other"])
            .output()
            .unwrap();
        assert!(output.status.success());
        assert!(uv_edit::preview(Some(&link), Some(root.path()), &Vars::new()).is_none());
        let row = &fixture(&link, &Vars::new())[0];
        assert!(row.review && row.endpoint.is_none());
    }

    use super::*;
    use std::fs;
    const INDEX: &str = "[[index]]\nname='main'\nurl='https://pypi.org/simple'\ndefault=true";
    const PDM: &str = "[pypi]\nurl='https://pypi.tuna.tsinghua.edu.cn/simple/'";
    fn write(dir: &Path, path: &str, text: &str) {
        let file = dir.join(path);
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(file, text).unwrap();
    }
    fn fixture(home: &Path, env: &Vars) -> [Entry; 3] {
        inspect(Some(home), Some(home), Some(&home.join("system")), env)
    }

    const SINGLE: &str = "[[index]]\nurl=\"https://pypi.org/simple/\"\ndefault=true\n";

    #[test]
    fn uv_single_default_is_only_a_user_file_hint() {
        let root = tempfile::tempdir().unwrap();
        let h = root.path();
        write(h, PDM_PATH, PDM);
        let env = Vars::from([
            ("PIP_INDEX_URL".into(), "secret".into()),
            ("HTTPS_PROXY".into(), "secret".into()),
        ]);
        for (text, url) in [
            (SINGLE.to_owned(), PYPI),
            (
                format!("[[index]]\r\nname = \"main\"\r\nurl = \"{TUNA}\"\r\ndefault = true"),
                TUNA,
            ),
        ] {
            write(h, UV, &text);
            let rows = fixture(h, &env);
            let uv = &rows[0];
            assert_eq!(uv.endpoint, Some(url));
            assert_eq!(uv.layer, "用户 uv.toml");
            let ready = &fixture(h, &Vars::new())[0];
            assert!(ready.switchable && !ready.bypass && ready.note.contains("未验证实际生效"));
            assert!(uv.note.contains("用户级单一默认索引"));
            assert!(uv.note.contains("只读候选") && uv.note.contains("未验证实际生效"));
            assert!(!uv.switchable && !uv.bypass && !uv.review);
            assert!(uv.route.is_none() && uv.lab_registry.is_none());
            assert_eq!(rows[1].endpoint, Some(TUNA));
            assert!(rows[1..]
                .iter()
                .all(|r| !r.note.contains("用户级单一默认索引")));
            assert!(!serde_json::to_string(&rows).unwrap().contains("secret"));
            assert_eq!(fs::read_to_string(h.join(UV)).unwrap(), text);
        }
    }

    #[test]
    fn uv_general_candidates_do_not_get_the_restricted_hint() {
        let root = tempfile::tempdir().unwrap();
        for (text, url) in [
            (format!("index-url='{PYPI}'"), PYPI),
            (INDEX.into(), PYPI), // public() also maps a URL without the trailing slash
            (format!("{SINGLE}name='secret'"), PYPI),
            (SINGLE.replace(PYPI, MIRRORS), MIRRORS),
        ] {
            write(root.path(), UV, &text);
            let [uv, ..] = fixture(root.path(), &Vars::new());
            assert_eq!(uv.endpoint, Some(url));
            assert!(!uv.note.contains("用户级单一默认索引"));
            assert!(!uv.switchable && !uv.bypass);
            assert!(!serde_json::to_string(&uv).unwrap().contains("secret"));
        }
    }

    #[test]
    fn uv_ambiguity_or_overrides_never_get_the_hint() {
        let root = tempfile::tempdir().unwrap();
        let h = root.path();
        let pending = |env: Vars| {
            let [uv, ..] = fixture(h, &env);
            assert!(uv.review && uv.endpoint.is_none());
            assert!(!uv.switchable && !uv.bypass && !uv.note.contains("用户级单一默认索引"));
            assert!(!serde_json::to_string(&uv).unwrap().contains("secret"));
        };
        for text in [
            SINGLE.replace("default=true", ""),
            SINGLE.replace("true", "false"),
            SINGLE.replace("true", "'true'"),
            format!("{SINGLE}{SINGLE}"),
            format!("{SINGLE}explicit=false"),
            format!("index-url='{PYPI}'\n{SINGLE}"),
            format!("{SINGLE}[pip]\nindex-url='{PYPI}'"),
            SINGLE.replace("pypi.org", "secret@pypi.org"),
            SINGLE.replace(PYPI, "https://secret.invalid/simple/"),
            format!("\u{feff}{SINGLE}"),
        ] {
            write(h, UV, &text);
            pending(Vars::new());
        }
        write(h, UV, SINGLE);
        // A matching file in LocalAppData alone is not the roaming user file.
        let [missing, ..] = inspect(
            Some(&h.join("roaming")),
            Some(h),
            Some(&h.join("system")),
            &Vars::new(),
        );
        assert!(missing.endpoint.is_none() && !missing.note.contains("用户级单一默认索引"));
        let [unknown, ..] = inspect(Some(h), None, None, &Vars::new());
        assert!(unknown.review && unknown.endpoint.is_none());
        for key in [
            "UV_INDEX",
            "UV_CONFIG_FILE",
            "UV_DEFAULT_INDEX",
            "VIRTUAL_ENV",
            "CONDA_PREFIX",
        ] {
            pending(Vars::from([(key.into(), "secret".into())]));
        }
        write(&h.join("system"), UV, SINGLE);
        pending(Vars::new());
        write(&h.join("system"), UV, "\0");
        pending(Vars::new());
    }

    #[test]
    fn independent_indexes_ignore_pip_and_never_use_publish_targets() {
        let root = tempfile::tempdir().unwrap();
        let h = root.path();
        assert!(fixture(h, &Vars::new())
            .iter()
            .all(|r| r.endpoint.is_none()));
        write(h, UV, INDEX);
        write(h, PDM_PATH, PDM);
        write(
            h,
            POETRY,
            "[repositories.secret]\nurl='https://pypi.org/simple/'",
        );
        let env = Vars::from([("PIP_INDEX_URL".into(), "secret".into())]);
        let rows = fixture(h, &env);
        assert!(rows.iter().all(|r| !r.switchable && !r.bypass));
        assert_eq!(rows[2].layer, "仅检测到发布配置");
        assert!(!serde_json::to_string(&rows).unwrap().contains("secret"));
        assert_eq!(rows.map(|r| r.endpoint), [Some(PYPI), Some(TUNA), None]);
        write(h, UV, &format!("index-url='{MIRRORS}'"));
        assert_eq!(fixture(h, &env)[0].endpoint, Some(MIRRORS));
    }
    #[test]
    fn supplemental_credentials_and_mixed_indexes_are_not_default() {
        let root = tempfile::tempdir().unwrap();
        let h = root.path();
        for (uv, pdm) in [
            (
                INDEX.replace("default=true", ""),
                format!("{PDM}\npassword='secret'"),
            ),
            (
                format!("{INDEX}\nexplicit=true"),
                format!("{PDM}\n[pypi.secret]\nurl='{PYPI}'"),
            ),
            (format!("{INDEX}\n{INDEX}"), format!("{PDM}\nurl='{PYPI}'")),
            (
                format!("[pip]\nindex-url='{PYPI}'"),
                format!("[repository.secret]\nurl='{PYPI}'"),
            ),
            (
                INDEX.replace("pypi.org", "secret@pypi.org"),
                PDM.replace("/simple/", "/simple/?secret"),
            ),
            ("[secret".into(), "[secret".into()),
        ] {
            write(h, UV, &uv);
            write(h, PDM_PATH, &pdm);
            let rows = fixture(h, &Vars::new());
            assert!(rows.iter().all(|r| r.endpoint.is_none()));
            assert!(!serde_json::to_string(&rows).unwrap().contains("secret"));
        }
    }
    #[test]
    fn redirects_are_tool_specific_and_active_environments_are_protected() {
        let root = tempfile::tempdir().unwrap();
        let h = root.path();
        write(h, UV, INDEX);
        write(h, PDM_PATH, PDM);
        for (key, expected) in [
            ("UV_DEFAULT_INDEX", [None, Some(TUNA)]),
            ("UV_CONFIG_FILE", [None, Some(TUNA)]),
            ("PDM_CONFIG_FILE", [Some(PYPI), None]),
            ("PDM_PYPI_URL", [Some(PYPI), None]),
            ("VIRTUAL_ENV", [None, None]),
            ("CONDA_PREFIX", [None, None]),
            ("WIN_PD_OVERRIDE_LOCAL_APPDATA", [Some(PYPI), None]),
        ] {
            let rows = fixture(h, &Vars::from([(key.into(), "secret".into())]));
            assert_eq!([rows[0].endpoint, rows[1].endpoint], expected);
        }
        write(&h.join("system"), UV, INDEX);
        assert_eq!(fixture(h, &Vars::new())[0].endpoint, None);
        write(&h.join("system"), PDM_PATH, PDM);
        assert!(fixture(h, &Vars::new())
            .iter()
            .all(|r| r.endpoint.is_none()));
        assert!(
            inspect(Some(Path::new("relative")), None, None, &Vars::new())
                .iter()
                .all(|r| r.layer == "待核对")
        );
    }
}
