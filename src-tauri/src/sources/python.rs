use super::{entry, local_dir, public, Entry, Vars, MIRRORS, PYPI, TUNA};
use crate::config::read;
use std::path::{Path, PathBuf};
use toml_edit::DocumentMut;

const UV: &str = "uv/uv.toml";
const PDM_PATH: &str = "pdm/pdm/config.toml";
const POETRY: &str = "pypoetry/config.toml";

// An additional index without default=true does not replace the default.
fn uv(doc: &DocumentMut) -> Option<&str> {
    if doc.len() != 1 {
        return None;
    }
    if let Some(old) = doc.get("index-url") {
        return old.as_str();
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
    index.get("url")?.as_str()
}
fn pdm(doc: &DocumentMut) -> Option<&str> {
    let index = doc.get("pypi")?.as_table()?;
    if doc.len() != 1 || index.len() != 1 {
        return None;
    }
    index.get("url")?.as_str()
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
                     parse: fn(&DocumentMut) -> Option<&str>| {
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
                let endpoint = text
                    .parse::<DocumentMut>()
                    .ok()
                    .and_then(|doc| public(parse(&doc)?, &[PYPI, TUNA, MIRRORS]));
                if endpoint.is_some() {
                    entry(
                        tool,
                        "默认索引候选",
                        endpoint,
                        layer,
                        "独立于 pip；项目配置和命令参数可能覆盖此声明。",
                    )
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
    [
        candidate("uv", roaming, UV, redirected("UV_"), "用户 uv.toml", uv),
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
pub(super) fn scan(env: &Vars) -> [Entry; 3] {
    let dir = |key| std::env::var_os(key).map(PathBuf::from);
    inspect(
        dir("APPDATA").as_deref(),
        dir("LOCALAPPDATA").as_deref(),
        dir("PROGRAMDATA").as_deref(),
        env,
    )
}
#[cfg(test)]
mod tests {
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
