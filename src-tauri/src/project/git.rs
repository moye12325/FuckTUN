//! Read the literal origin and a small set of proxy declarations. No Git
//! subprocess, repository discovery, includes, path expansion or URL rewrites.
use super::{files::Directory, Environment};
use crate::sources::local;
use serde::Serialize;
use std::path::Path;

#[derive(Clone, Copy, Serialize, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
enum Rule {
    #[default]
    None,
    Empty,
    Local,
    Unknown,
}
#[derive(Serialize, Default)]
struct Rules {
    general: Rule,
    github: Rule,
    gitlab: Rule,
}
impl Rules {
    fn unknown() -> Self {
        Self {
            general: Rule::Unknown,
            github: Rule::Unknown,
            gitlab: Rule::Unknown,
        }
    }
}
#[derive(Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
enum Origin {
    Github,
    Gitlab,
    Ssh,
    Unknown,
}
#[derive(Serialize)]
pub(super) struct Report {
    origin: Origin,
    project: Rules,
    user: Rules,
    environment: bool,
}

fn public_origin(v: &str) -> Option<Origin> {
    for (host, target) in [
        ("github.com", Origin::Github),
        ("gitlab.com", Origin::Gitlab),
    ] {
        for (prefix, ssh) in [
            (format!("https://{host}/"), false),
            (format!("git@{host}:"), true),
            (format!("ssh://git@{host}/"), true),
        ] {
            if let Some(path) = v.strip_prefix(&prefix) {
                let path = path.strip_suffix('/').unwrap_or(path);
                if !path.contains('/')
                    || path.split('/').any(|part| {
                        part.is_empty()
                            || matches!(part, "." | "..")
                            || !part
                                .bytes()
                                .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
                    })
                {
                    return None;
                }
                return Some(if ssh { Origin::Ssh } else { target });
            }
        }
    }
    None
}

// Deliberately smaller than Git's grammar. Do not salvage a partial result
// when there are duplicate entries, credential URLs or ambiguous directives.
fn parse(text: &str, project: bool) -> Option<(Rules, Option<Origin>)> {
    let mut rules = Rules::default();
    let mut origin = None;
    let mut section = "";
    for raw in text.lines() {
        if raw.contains(['\r', '\0']) || raw.ends_with('\\') {
            return None;
        }
        let line = raw.trim_matches([' ', '\t']);
        if line.is_empty() || line.starts_with([';', '#']) {
            continue;
        }
        if line.starts_with('[') {
            section = line.strip_prefix('[')?.strip_suffix(']')?;
            match section {
                "http"
                | "http \"https://github.com/\""
                | "http \"https://gitlab.com/\""
                | "core"
                | "user"
                | "init"
                | "pull"
                | "push"
                | "credential"
                | "filter \"lfs\"" => (),
                "remote \"origin\"" if project => (),
                s if project
                    && s.starts_with("branch \"")
                    && s.ends_with('"')
                    && s.matches('"').count() == 2 =>
                {
                    ()
                }
                _ => return None,
            }
            continue;
        }
        let (key, v) = line.split_once('=')?;
        let key = key.trim_end_matches([' ', '\t']).to_ascii_lowercase();
        let value = v.trim_start_matches([' ', '\t']);
        if value.contains(['\\', '"']) {
            return None;
        }
        let slot = match (section, key.as_str()) {
            ("http", "proxy") => &mut rules.general,
            ("http \"https://github.com/\"", "proxy") => &mut rules.github,
            ("http \"https://gitlab.com/\"", "proxy") => &mut rules.gitlab,
            ("remote \"origin\"", "url") if origin.is_none() => {
                origin = Some(public_origin(value)?);
                continue;
            }
            ("remote \"origin\"", "fetch") => continue,
            ("core", "bare") if value == "false" => continue,
            ("core", "repositoryformatversion") if value == "0" => continue,
            (
                "core",
                "filemode" | "ignorecase" | "logallrefupdates" | "symlinks" | "autocrlf" | "editor"
                | "quotepath",
            ) => continue,
            ("user" | "init" | "pull" | "push" | "credential" | "filter \"lfs\"", _) => continue,
            (s, "remote" | "merge" | "rebase" | "vscode-merge-base")
                if s.starts_with("branch \"") =>
            {
                continue
            }
            _ => return None,
        };
        if *slot != Rule::None {
            return None;
        }
        *slot = if value.is_empty() {
            Rule::Empty
        } else if local(value) {
            Rule::Local
        } else {
            return None;
        };
    }
    Some((rules, origin))
}
fn read_user(home: Option<&Path>) -> Option<Rules> {
    let dir = Directory::open(home?).ok()?;
    let text = dir.read(".gitconfig").ok()?.unwrap_or_default();
    Some(parse(&text, false)?.0)
}
pub(super) fn inspect(root: &Path, home: Option<&Path>, env: &Environment) -> Option<Report> {
    let dir = Directory::open(&root.join(".git")).ok()?;
    let head = dir.read("HEAD").ok()??;
    let head = head.trim_end_matches(['\r', '\n']);
    let branch = head
        .strip_prefix("ref: refs/heads/")
        .is_some_and(|s| !s.is_empty() && !s.contains(['\r', '\n', '\0']));
    if !(branch || head.len() == 40 && head.bytes().all(|b| b.is_ascii_hexdigit())) {
        return None;
    }
    let config = dir.read("config").ok()??;
    let (mut project, target) = parse(&config, true).unwrap_or_else(|| (Rules::unknown(), None));
    let origin = target.unwrap_or(Origin::Unknown);
    let https = matches!(origin, Origin::Github | Origin::Gitlab);
    if !https {
        project = Rules::unknown()
    }
    let user = if https && !env.git_override {
        read_user(home).unwrap_or_else(Rules::unknown)
    } else {
        Rules::unknown()
    };
    Some(Report {
        origin,
        project,
        user,
        environment: env.git_override || env.route,
    })
}
