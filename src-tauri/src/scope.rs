//! Scope is derived from the native operation, never from a frontend tool label.
use crate::{session, Result};
use serde::{Deserialize, Serialize};

#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Kind {
    GitHttps,
    NpmRegistry,
    NpmProxy,
    NpmBypass,
    Pip,
    Conda,
    Uv,
    Cargo,
    Yarn,
    LegacyRemoval,
    LocalList,
}

#[derive(Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Scope {
    kind: Kind,
    // Presence is evidence, not an exhaustive reader list. No paths or env values.
    detected: Vec<String>,
    overrides: Vec<String>,
}
impl Scope {
    pub fn current(tool: &str, key: &str) -> Result<Self> {
        use Kind::*;
        let (kind, candidates, prefix): (Kind, &[&str], &str) = match (tool, key) {
            ("git", _) | ("routes", "git") => (GitHttps, &["git"], "GIT_"),
            ("routes", "save" | "clear") => (LocalList, &[], ""),
            ("shell", _) => (LegacyRemoval, &[], ""),
            ("npm", k) => (
                match k {
                    "registry" => NpmRegistry,
                    "noproxy" | "mirror-bypass" => NpmBypass,
                    "proxy" | "https-proxy" => NpmProxy,
                    _ => return Err("原配置受保护或规则重叠".into()),
                },
                &["npm", "pnpm", "bun", "yarn"],
                "NPM_CONFIG_",
            ),
            ("pip", _) => (Pip, &["pip"], "PIP_"),
            ("conda", _) => (Conda, &["conda", "mamba", "micromamba"], "CONDA"),
            ("uv", _) => (Uv, &["uv"], "UV_"),
            ("cargo", _) => (Cargo, &["cargo"], "CARGO_"),
            ("yarn", _) => (Yarn, &["yarn"], "YARN_"),
            _ => return Err("原配置受保护或规则重叠".into()),
        };
        let detected = candidates
            .iter()
            .filter(|name| {
                ["exe", "cmd", "bat", "ps1"]
                    .iter()
                    .any(|ext| session::find(&format!("{name}.{ext}")).is_some())
            })
            .map(|&s| s.to_string())
            .collect();
        let overrides = [
            "HTTP_PROXY",
            "HTTPS_PROXY",
            "ALL_PROXY",
            "NO_PROXY",
            "GIT_CONFIG_GLOBAL",
            "GIT_CONFIG_COUNT",
            "GIT_CONFIG_PARAMETERS",
            "NPM_CONFIG_PROXY",
            "NPM_CONFIG_HTTPS_PROXY",
            "NPM_CONFIG_NOPROXY",
            "NPM_CONFIG_REGISTRY",
            "NPM_CONFIG_USERCONFIG",
            "PIP_PROXY",
            "PIP_CONFIG_FILE",
            "PIP_INDEX_URL",
            "CONDARC",
            "CONDA_PREFIX",
            "CONDA_PROXY_SERVERS",
            "CARGO_HOME",
            "CARGO_HTTP_PROXY",
            "YARN_RC_FILENAME",
            "YARN_HTTP_PROXY",
            "YARN_HTTPS_PROXY",
            "UV_INDEX",
            "UV_INDEX_URL",
            "UV_DEFAULT_INDEX",
            "UV_CONFIG_FILE",
        ]
        .into_iter()
        .filter(|k| {
            !prefix.is_empty()
                && (k.starts_with(prefix)
                    || matches!(*k, "HTTP_PROXY" | "HTTPS_PROXY" | "ALL_PROXY" | "NO_PROXY"))
                && std::env::var_os(k).is_some()
        })
        .map(String::from)
        .collect();
        Ok(Self {
            kind,
            detected,
            overrides,
        })
    }
}

#[test]
fn unsupported_single_project_or_client_grants_are_not_valid_scopes() {
    for kind in [
        "project", "npm_only", "ssh", "browser", "system", "runtime", "agent",
    ] {
        assert!(serde_json::from_value::<Scope>(
            serde_json::json!({"kind":kind,"overrides":[],"detected":[]})
        )
        .is_err());
    }
    assert!(Scope::current("routes", "gitbash").is_err());
    assert!(Scope::current("clash", "github.com").is_err());
}
