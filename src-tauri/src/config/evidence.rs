mod replay;
#[cfg(test)]
mod tests;
use super::{read, Scan, Source};
use crate::sources::{MIRROR, NPM};
use serde::Serialize;

#[derive(Clone, Copy, Serialize)]
struct Row {
    declared: &'static str,
    reason: &'static str,
}
impl Row {
    fn blocked(reason: &'static str) -> Self {
        Self {
            declared: "protected",
            reason,
        }
    }
}

type Values<const N: usize> = [Option<String>; N];
#[derive(Clone, Serialize)]
#[serde(transparent)]
pub struct Plan {
    rows: [Row; 3],
    #[serde(skip)]
    git: Option<Values<3>>,
    #[serde(skip)]
    npm: Option<Values<4>>,
}
type Issue = &'static str;
fn git_values(src: &Source) -> Result<Values<3>, Issue> {
    if !src.error.is_empty() {
        return Err("protected");
    }
    let mut values = [None, None, None];
    for r in &src.rows {
        let i = match r.key.as_str() {
            "*" => 0,
            "github.com" => 1,
            "gitlab.com" => 2,
            _ => return Err("complex"),
        };
        if values[i].is_some() || r.value.starts_with("重复项") {
            return Err("duplicate");
        }
        if !(r.value.is_empty() || replay::proxy_ok(&r.value)) {
            return Err("protected");
        }
        values[i] = Some(r.value.clone());
    }
    Ok(values)
}
fn npm_values(src: &Source) -> Result<Values<4>, Issue> {
    if !src.error.is_empty() {
        return Err("protected");
    }
    let mut values = [None, None, None, None];
    for line in src.base.as_deref().unwrap_or_default().lines() {
        if line.contains('\r') || line.trim_end().ends_with('\\') {
            return Err("complex");
        }
        let line = line.trim();
        if line.is_empty() || line.starts_with([';', '#']) {
            continue;
        }
        let (k, v) = line.split_once('=').ok_or("complex")?;
        let i = match k.trim() {
            "registry" => 0,
            "proxy" => 1,
            "https-proxy" => 2,
            "noproxy" => 3,
            _ => return Err("complex"),
        };
        if values[i].replace(v.trim().to_owned()).is_some() {
            return Err("duplicate");
        }
    }
    let input = values.each_ref().map(Option::as_deref);
    if !replay::npm_valid(input) {
        return Err("protected");
    }
    if input[1].is_some() && input[2].is_some() && input[1] != input[2] {
        return Err("mixed");
    }
    Ok(values)
}
fn overrides<'a>(keys: impl IntoIterator<Item = &'a str>) -> [bool; 2] {
    let mut flags = [false; 2];
    for k in keys {
        let key = k.to_ascii_uppercase();
        match key.as_str() {
            "HTTP_PROXY" | "HTTPS_PROXY" | "ALL_PROXY" | "NO_PROXY" => return [true, true],
            k if k.starts_with("GIT_CONFIG")
                || matches!(k, "GIT_DIR" | "GIT_WORK_TREE" | "XDG_CONFIG_HOME") =>
            {
                flags[0] = true
            }
            k if k.starts_with("NPM_CONFIG_")
                || matches!(k, "NODE_OPTIONS" | "NODE_AUTH_TOKEN" | "NPM_TOKEN") =>
            {
                flags[1] = true
            }
            _ => (),
        }
    }
    flags
}
pub(super) fn layers() -> [bool; 2] {
    let keys: Vec<_> = std::env::vars_os()
        .filter_map(|(k, _)| k.into_string().ok())
        .collect();
    let mut flags = overrides(keys.iter().map(String::as_str));
    flags[0] = flags[0] || super::home().map_or(true, |home| {
        let path = super::xdg_file(&home);
        !matches!(std::fs::symlink_metadata(path), Err(e) if e.kind() == std::io::ErrorKind::NotFound)
    });
    flags
}
fn unchanged(src: &Source) -> bool {
    !src.path.as_os_str().is_empty() && read(&src.path).is_ok_and(|s| s == src.base)
}
impl Scan {
    pub fn replay_plan(&self) -> crate::Result<Plan> {
        let p = &self.evidence;
        let flags = layers();
        if (p.git.is_some() && (flags[0] || !unchanged(&self.git)))
            || (p.npm.is_some() && (flags[1] || !unchanged(&self.npm)))
        {
            return Err("配置已变化，复核结果失效，请重新扫描。".into());
        }
        Ok(p.clone())
    }
}
impl Plan {
    pub(super) fn new(g: &Source, n: &Source, flags: [bool; 2]) -> Self {
        let git = if flags[0] {
            Err("override")
        } else {
            git_values(g)
        };
        let npm = if flags[1] {
            Err("override")
        } else {
            npm_values(n)
        };
        let station = |i: usize| match &git {
            Err(reason) => Row::blocked(reason),
            Ok(v) => Row {
                declared: match v[i].as_deref().or(v[0].as_deref()) {
                    None => "inherit",
                    Some("") => "empty",
                    Some(_) => "proxy",
                },
                reason: if v[i].is_none() && v[0].is_some() {
                    "global"
                } else {
                    "clean"
                },
            },
        };
        let registry = match &npm {
            Err(reason) => Row::blocked(reason),
            Ok(v) => {
                let source = v[0].as_deref();
                let host = if source == Some(MIRROR) {
                    "registry.npmmirror.com"
                } else {
                    "registry.npmjs.org"
                };
                let excluded = v[3]
                    .as_deref()
                    .is_some_and(|list| list.split(',').any(|s| s == host));
                Row {
                    declared: match source {
                        Some(NPM) => "official",
                        Some(MIRROR) => "mirror",
                        _ => "default",
                    },
                    reason: if excluded {
                        "excluded"
                    } else if source == Some(MIRROR) && (v[1].is_some() || v[2].is_some()) {
                        "detour"
                    } else {
                        "clean"
                    },
                }
            }
        };
        Self {
            rows: [station(1), station(2), registry],
            git: git.ok(),
            npm: npm.ok(),
        }
    }
    pub(super) fn lab_routes(&self, port: Option<u16>) -> [&'static str; 3] {
        let entry = port.map(|p| format!("http://127.0.0.1:{p}"));
        let route = |value: Option<&str>| match value {
            Some("") => "direct",
            Some(v) if Some(v) == entry.as_deref() => "proxy",
            _ => "unknown",
        };
        let git = |i: usize| {
            self.git
                .as_ref()
                .map_or("unknown", |v| route(v[i].as_deref().or(v[0].as_deref())))
        };
        let npm = self.npm.as_ref().map_or("unknown", |v| {
            if v[0].is_none() {
                "unknown"
            } else if self.rows[2].reason == "excluded" {
                "direct"
            } else {
                route(v[2].as_deref().or(v[1].as_deref()))
            }
        });
        [git(1), git(2), npm]
    }
    pub fn check(&self) -> [&'static str; 3] {
        let [hub, lab] = self.git.as_ref().map_or(["blocked"; 2], |v| {
            let [a, b, c] = v.each_ref().map(Option::as_deref);
            git_outcomes(replay::git(a, b, c))
        });
        let registry = self.npm.as_ref().map_or("blocked", |v| {
            let [a, b, c, d] = v.each_ref().map(Option::as_deref);
            replay::npm(a, b, c, d).map_or("unknown", outcome)
        });
        [hub, lab, registry]
    }
}

fn outcome(yes: bool) -> &'static str {
    if yes {
        "match"
    } else {
        "mismatch"
    }
}
fn git_outcomes(result: Result<[Option<bool>; 2], ()>) -> [&'static str; 2] {
    result
        .unwrap_or([None; 2])
        .map(|v| v.map_or("unknown", outcome))
}
