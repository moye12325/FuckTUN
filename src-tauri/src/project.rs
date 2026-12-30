//! A user-selected project is never a command argument or a WebView path.
use crate::sources::{covered, local, public, MIRROR, NPM};
use serde::Serialize;
use std::path::{Path, PathBuf};

mod files;
mod git;
#[cfg(not(test))]
pub(crate) mod picker;
#[cfg(test)]
mod tests;
const LIMIT: usize = 64 * 1024;

#[derive(Default, Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
enum Status {
    #[default]
    Ok,
    Protected,
    Unreadable,
    Redirected,
}
#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
enum Registry {
    #[default]
    None,
    Official,
    Mirror,
}
#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
struct Layer {
    status: Status,
    registry: Registry,
    proxy: bool,
    https_proxy: bool,
    bypass: bool,
}
impl Layer {
    fn unavailable(status: Status) -> Self {
        Self {
            status,
            ..Self::default()
        }
    }
}
#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
struct Environment {
    override_config: bool,
    redirected: bool,
    route: bool,
    #[serde(skip)]
    git_override: bool,
}
impl Environment {
    fn from_keys<'a>(keys: impl IntoIterator<Item = &'a str>) -> Self {
        let mut env = Self::default();
        for key in keys {
            match key.to_ascii_lowercase().as_str() {
                "http_proxy" | "https_proxy" | "all_proxy" | "no_proxy" => env.route = true,
                k if k.starts_with("git_") || k == "xdg_config_home" => env.git_override = true,
                "npm_config_userconfig" => env.redirected = true,
                k if k.starts_with("npm_config_") => env.override_config = true,
                _ => {}
            }
        }
        env
    }
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Report {
    #[serde(skip_serializing_if = "Option::is_none")]
    git: Option<git::Report>,
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    npm_unavailable: bool,
    project: Layer,
    user: Layer,
    environment: Environment,
}
#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Failure {
    Root,
    Manifest,
    Workspace,
    #[cfg(not(test))]
    Picker,
}

// Accept only unambiguous npm declarations. Never return partial information
// from a file containing credentials, duplicate keys or unsupported syntax.
fn parse(text: &str) -> Layer {
    let protected = Layer::unavailable(Status::Protected);
    let mut result = Layer::default();
    for line in text.lines() {
        if line.contains(['\r', '\0']) {
            return protected;
        }
        let line = line.trim();
        if line.is_empty() || line.starts_with(['#', ';']) {
            continue;
        }
        let Some((key, value)) = line.split_once('=') else {
            return protected;
        };
        let value = value.trim();
        match key.trim() {
            "registry" if matches!(result.registry, Registry::None) => {
                result.registry = match public(value, &[NPM, MIRROR]) {
                    Some(NPM) => Registry::Official,
                    Some(MIRROR) => Registry::Mirror,
                    _ => return protected,
                };
            }
            "proxy" if !result.proxy && local(value) => result.proxy = true,
            "https-proxy" if !result.https_proxy && local(value) => result.https_proxy = true,
            "noproxy" if !result.bypass && covered(value, "registry.npmjs.org").is_some() => {
                result.bypass = true
            }
            _ => return protected,
        }
    }
    result
}
fn read_layer(dir: &files::Directory) -> Layer {
    match dir.read(".npmrc") {
        Ok(Some(text)) => parse(&text),
        Ok(None) => Layer::default(),
        Err(()) => Layer::unavailable(Status::Unreadable),
    }
}
fn npm_home(home: Option<PathBuf>, profile: Option<PathBuf>) -> Option<PathBuf> {
    home.filter(|path| !path.as_os_str().is_empty()).or(profile)
}
fn manifest(project_dir: &files::Directory) -> Result<(), Failure> {
    let manifest = project_dir
        .read("package.json")
        .ok()
        .flatten()
        .ok_or(Failure::Manifest)?;
    let package: serde_json::Map<String, serde_json::Value> =
        serde_json::from_str(&manifest).map_err(|_| Failure::Manifest)?;
    if package.contains_key("workspaces") {
        return Err(Failure::Workspace);
    }
    Ok(())
}
fn inspect(root: &Path, home: Option<&Path>, environment: Environment) -> Result<Report, Failure> {
    // npm does not load the user file twice as a project file.
    if home.is_some_and(|h| root.as_os_str().eq_ignore_ascii_case(h.as_os_str())) {
        return Err(Failure::Root);
    }
    let project_dir = files::Directory::open(root).map_err(|_| Failure::Root)?;
    let git = git::inspect(root, home, &environment);
    if let Err(problem) = manifest(&project_dir) {
        if git.is_none() {
            return Err(problem);
        }
        return Ok(Report {
            git,
            npm_unavailable: true,
            user: Layer::unavailable(Status::Unreadable),
            project: Layer::unavailable(Status::Unreadable),
            environment,
        });
    }
    let project = read_layer(&project_dir);
    let user = if environment.redirected {
        Layer::unavailable(Status::Redirected)
    } else {
        home.and_then(|dir| files::Directory::open(dir).ok())
            .map(|dir| read_layer(&dir))
            .unwrap_or_else(|| Layer::unavailable(Status::Unreadable))
    };
    Ok(Report {
        git,
        npm_unavailable: false,
        user,
        project,
        environment,
    })
}

#[cfg(not(test))]
#[tauri::command]
pub async fn choose_project(window: tauri::WebviewWindow) -> Result<Option<Report>, Failure> {
    let owner = window.hwnd().map_err(|_| Failure::Picker)?.0 as usize;
    tauri::async_runtime::spawn_blocking(move || {
        let Some(root) = picker::select(owner, true).map_err(|_| Failure::Picker)? else {
            return Ok(None);
        };
        let home = npm_home(
            std::env::var_os("HOME").map(PathBuf::from),
            std::env::var_os("USERPROFILE").map(PathBuf::from),
        );
        let keys: Vec<_> = std::env::vars_os()
            .filter_map(|(k, _)| k.into_string().ok())
            .collect();
        let env = Environment::from_keys(keys.iter().map(String::as_str));
        inspect(&root, home.as_deref(), env).map(Some)
    })
    .await
    .map_err(|_| Failure::Picker)?
}
