use super::guarded::read;
use super::{entry, local_dir, npm, public, Entry, Source, Vars, MIRROR, NPM};
use std::{
    env,
    path::{Path, PathBuf},
};

// A missing declaration may inherit; a protected or unreadable one must not.
#[derive(Clone, Copy)]
enum Evidence {
    Missing,
    Public(&'static str, &'static str),
    Protected,
}
impl Evidence {
    fn exact(value: &str, layer: &'static str) -> Self {
        public(value, &[NPM, MIRROR]).map_or(Self::Protected, |url| Self::Public(url, layer))
    }
    fn ini(text: &str, layer: &'static str) -> Self {
        let parsed = npm(text, &Vars::new());
        if !parsed.switchable {
            return Self::Protected;
        }
        // Do not turn npm’s implicit fallback into a file declaration.
        if !text.lines().any(|line| {
            line.split_once('=')
                .is_some_and(|(key, _)| key.trim() == "registry")
        }) {
            return Self::Missing;
        }
        parsed
            .endpoint
            .map_or(Self::Protected, |url| Self::Public(url, layer))
    }
    fn overlay(self, other: Self) -> Self {
        match (self, other) {
            (Self::Protected, _) | (_, Self::Protected) => Self::Protected,
            (_, Self::Missing) => self,
            _ => other,
        }
    }
    // Static pnpm candidates cannot resolve contradictory declarations by file order.
    fn reconcile(self, other: Self) -> Self {
        match (self, other) {
            (Self::Public(a, _), Self::Public(b, _)) if a != b => Self::Protected,
            _ => self.overlay(other),
        }
    }
    fn row(self, tool: &'static str, purpose: &'static str) -> Entry {
        let (url, layer, note) = match self {
            Self::Protected => (
                None,
                "待核对",
                "含复杂配置、作用域、环境覆盖或来源冲突。请在实际终端核对。",
            ),
            Self::Missing => (
                None,
                "未发现声明",
                "用户层没有明确的公共源，不能据此判断项目使用的源。",
            ),
            Self::Public(url, layer) => (
                Some(url),
                layer,
                match layer {
                    "共享 .npmrc" if tool == "pnpm" => {
                        "修改 npm 用户源可能同时影响 pnpm。项目或环境设置可能覆盖它。"
                    }
                    "共享 .npmrc" => "与 npm 共用用户文件，修改 npm 默认源可能同时影响本工具。",
                    "XDG .npmrc" => "XDG 路径有源声明，无法确认与 npm 用户文件是否相同。",
                    _ => "工具有独立的源配置。修改 npm 的默认源不一定会同步生效。",
                },
            ),
        };
        let row = entry(tool, purpose, url, layer, note);
        if matches!(self, Self::Protected) {
            row.pending()
        } else {
            row
        }
    }
}
fn yaml(s: &str) -> Evidence {
    let Ok(doc) = serde_yaml::from_str::<serde_yaml::Value>(s) else {
        return Evidence::Protected;
    };
    let Some(map) = doc.as_mapping() else {
        return Evidence::Protected;
    };
    if map.is_empty() {
        return Evidence::Missing;
    }
    if map.len() == 1 {
        if let Some(raw) = doc["registry"].as_str() {
            return Evidence::exact(raw, "config.yaml");
        }
    }
    Evidence::Protected
}
fn bunfig(s: &str) -> Evidence {
    let Ok(doc) = s.parse::<toml_edit::DocumentMut>() else {
        return Evidence::Protected;
    };
    let Some(install) = doc.get("install") else {
        return Evidence::Missing;
    };
    if let Some(t) = install.as_table_like() {
        if t.len() == 1 {
            if let Some(raw) = t.get("registry").and_then(|v| v.as_str()) {
                return Evidence::exact(raw, ".bunfig.toml");
            }
        }
    }
    Evidence::Protected
}
fn file(path: PathBuf, parse: impl FnOnce(&str) -> Evidence) -> Evidence {
    match read(&path) {
        Ok(Some(text)) if !text.trim().is_empty() => parse(&text),
        Ok(_) => Evidence::Missing,
        Err(_) => Evidence::Protected,
    }
}
fn rows(old: Evidence, modern: Evidence, bun: Evidence) -> [Entry; 3] {
    [
        old.row("pnpm", "10 · 源候选"),
        modern.row("pnpm", "11 / 12 · 源候选"),
        bun.row("bun", "1.5 · 源候选"),
    ]
}
fn inspect(n: &Source, env: &Vars, local: Option<&Path>, xdg: Option<&Path>) -> [Entry; 3] {
    use Evidence::*;
    let Some(home) = n.path.parent().filter(|p| local_dir(p)) else {
        return rows(Protected, Protected, Protected);
    };
    if !n.error.is_empty()
        || env.keys().any(|k| k.starts_with("NPM_CONFIG_"))
        || xdg.is_some_and(|p| !local_dir(p))
    {
        return rows(Protected, Protected, Protected);
    }
    // Reuse the npm snapshot; do not infer sharing through a redirected profile.
    let Ok(Some(_profile)) = super::guarded::pin(home) else {
        return rows(Protected, Protected, Protected);
    };
    let shared = Evidence::ini(n.base.as_deref().unwrap_or_default(), "共享 .npmrc");
    let pn = xdg.map(|d| d.join("pnpm")).or_else(|| {
        local
            .filter(|p| local_dir(p))
            .map(|d| d.join("pnpm/config"))
    });
    let (old, modern) =
        if let Some(dir) = pn.filter(|_| !env.keys().any(|k| k.starts_with("PNPM_CONFIG_"))) {
            // A legacy rc is not proof that `config get` and an install agree.
            let old = match file(dir.join("rc"), |s| Evidence::ini(s, "rc")) {
                Missing => shared,
                _ => Protected,
            };
            let modern = shared
                .reconcile(file(dir.join("auth.ini"), |s| Evidence::ini(s, "auth.ini")))
                .reconcile(file(dir.join("config.yaml"), yaml));
            (old, modern)
        } else {
            (Protected, Protected)
        };
    let bun = if env.keys().any(|k| k.starts_with("BUN_CONFIG_")) {
        Protected
    } else {
        let dir = xdg.unwrap_or(home);
        let base = if dir == home {
            shared
        } else {
            match read(&dir.join(".npmrc")) {
                Ok(None) => shared,
                Ok(Some(text)) => Evidence::ini(&text, "XDG .npmrc"),
                Err(_) => Protected,
            }
        };
        base.overlay(file(dir.join(".bunfig.toml"), bunfig))
    };
    rows(old, modern, bun)
}
pub(super) fn scan(n: &Source, vars: &Vars) -> [Entry; 3] {
    let dir = |key| {
        env::var_os(key)
            .filter(|v| !v.is_empty())
            .map(PathBuf::from)
    };
    let profile = dir("USERPROFILE");
    let local = dir("LOCALAPPDATA");
    let xdg = dir("XDG_CONFIG_HOME");
    if profile.as_deref() != n.path.parent() {
        return rows(
            Evidence::Protected,
            Evidence::Protected,
            Evidence::Protected,
        );
    }
    inspect(n, vars, local.as_deref(), xdg.as_deref())
}

#[cfg(test)]
mod tests {
    #[test]
    fn js_rejects_ancestor_junctions() {
        let h = tempfile::tempdir().unwrap();
        let home = h.path();
        let target = home.join("other");
        fs::create_dir_all(target.join("pnpm")).unwrap();
        fs::write(
            target.join("pnpm/config.yaml"),
            format!("registry: {MIRROR}"),
        )
        .unwrap();
        let link = home.join("xdg");
        super::super::junction(&link, &target);
        let n = source(home, &format!("registry={NPM}"));
        let rows = inspect(&n, &Vars::new(), Some(home), Some(&link));
        assert!(rows.iter().all(|r| r.review && r.endpoint.is_none()));
    }

    use super::*;
    use std::fs;
    fn source(home: &Path, text: &str) -> Source {
        Source {
            rows: vec![],
            base: Some(text.to_owned()),
            error: String::new(),
            path: home.join(".npmrc"),
        }
    }
    #[test]
    fn shared_snapshot_is_not_another_writer() {
        let h = tempfile::tempdir().unwrap();
        let path = h.path();
        let n = source(
            path,
            &format!("registry={MIRROR}\nhttps-proxy=http://127.0.0.1:7897"),
        );
        let rows = inspect(&n, &Vars::new(), Some(path), None);
        assert_eq!(
            rows.map(|e| (e.endpoint, e.switchable, e.bypass)),
            [(Some(MIRROR), false, false); 3]
        );
        let absent = source(path, "");
        assert!(inspect(&absent, &Vars::new(), Some(path), None)
            .iter()
            .all(|e| e.endpoint.is_none()));
    }
    #[test]
    fn pnpm_conflicting_declarations_are_not_independent_proof() {
        let h = tempfile::tempdir().unwrap();
        let path = h.path();
        let pn = path.join("pnpm/config");
        fs::create_dir_all(&pn).unwrap();
        let shared = source(path, &format!("registry={NPM}"));
        let absent = source(path, "");
        let check = |n, expected| {
            let [old, modern, _] = inspect(n, &Vars::new(), Some(path), None);
            assert_eq!(old.endpoint, expected);
            assert!(modern.review && modern.endpoint.is_none());
            assert!(!modern.switchable && !modern.bypass && modern.lab_registry.is_none());
        };
        fs::write(pn.join("auth.ini"), format!("registry={MIRROR}")).unwrap();
        check(&shared, Some(NPM));
        fs::write(pn.join("config.yaml"), format!("registry: {NPM}")).unwrap();
        check(&absent, None);
        check(&shared, Some(NPM)); // A later match must not clear an earlier conflict.
        fs::write(pn.join("auth.ini"), "").unwrap();
        fs::write(pn.join("config.yaml"), format!("registry: {MIRROR}")).unwrap();
        check(&shared, Some(NPM));
    }
    #[test]
    fn version_and_xdg_are_distinct_evidence() {
        let h = tempfile::tempdir().unwrap();
        let path = h.path();
        let xdg = path.join("xdg");
        let pn = xdg.join("pnpm");
        fs::create_dir_all(&pn).unwrap();
        let n = source(path, &format!("registry={NPM}"));
        let scan = || inspect(&n, &Vars::new(), Some(path), Some(&xdg));
        fs::write(pn.join("auth.ini"), format!("registry={NPM}")).unwrap();
        fs::write(xdg.join(".npmrc"), format!("registry={MIRROR}")).unwrap();
        assert_eq!(
            scan().map(|e| e.endpoint),
            [Some(NPM), Some(NPM), Some(MIRROR)]
        );
        assert_eq!(scan()[1].layer, "auth.ini");
        fs::write(pn.join("config.yaml"), format!("registry: {NPM}")).unwrap();
        fs::write(
            xdg.join(".bunfig.toml"),
            format!("[install]\nregistry='{NPM}'"),
        )
        .unwrap();
        fs::write(pn.join("rc"), format!("registry={MIRROR}")).unwrap();
        let rows = scan();
        assert_eq!(rows[0].endpoint, None);
        assert_eq!(rows[1].layer, "config.yaml");
        assert_eq!(rows[2].layer, ".bunfig.toml");
        assert_eq!(rows[1].endpoint, Some(NPM));
        assert_eq!(rows[2].endpoint, Some(NPM));
    }
    #[test]
    fn private_or_unreadable_evidence_never_falls_back_to_public() {
        let h = tempfile::tempdir().unwrap();
        let path = h.path();
        let pn = path.join("pnpm/config");
        fs::create_dir_all(&pn).unwrap();
        let n = source(path, &format!("registry={NPM}"));
        for (file, text) in [
            ("rc", "@secret:registry=https://secret"),
            ("auth.ini", "//secret/:_authToken=secret"),
            (
                "config.yaml",
                "registry: https://secret@registry.npmjs.org/",
            ),
        ] {
            fs::write(pn.join(file), text).unwrap();
        }
        for text in [
            "[install]\nregistry={url='https://registry.npmjs.org/',token='secret'}",
            "[install.scopes]\nsecret='https://secret'",
            "[invalid",
        ] {
            fs::write(path.join(".bunfig.toml"), text).unwrap();
            let rows = inspect(&n, &Vars::new(), Some(path), None);
            assert!(rows.iter().all(|e| e.endpoint.is_none()));
            assert!(!serde_json::to_string(&rows).unwrap().contains("secret"));
        }
        fs::write(pn.join("auth.ini"), "").unwrap();
        for text in [
            "registry: https://registry.npmjs.org/\nregistries: {secret: secret}",
            "registry: https://registry.npmjs.org.bad/",
            "registry: [",
        ] {
            fs::write(pn.join("config.yaml"), text).unwrap();
            assert!(inspect(&n, &Vars::new(), Some(path), None)[1]
                .endpoint
                .is_none());
        }
    }
    #[test]
    fn redirect_or_shared_scope_is_not_a_public_default() {
        let h = tempfile::tempdir().unwrap();
        let path = h.path();
        for (suffix, key) in [
            ("\n@private:registry=https://private", ""),
            ("", "NPM_CONFIG_REGISTRY"),
            ("", "NPM_CONFIG_USERCONFIG"),
        ] {
            let n = source(path, &format!("registry={MIRROR}{suffix}"));
            let env = Vars::from([(key.into(), String::new())]);
            assert!(inspect(&n, &env, Some(path), None)
                .iter()
                .all(|r| r.endpoint.is_none()));
        }
    }
}
