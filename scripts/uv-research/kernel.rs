//! Research-only. No file access, ambient environment, IPC or command execution.
use std::path::{Path, PathBuf};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Index {
    PyPi,
    Tuna,
}
impl Index {
    pub fn url(self) -> &'static str {
        match self {
            Self::PyPi => "https://pypi.org/simple/",
            Self::Tuna => "https://pypi.tuna.tsinghua.edu.cn/simple/",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Block {
    ReadOnly,
    Changed,
}

// New backend attestation at scan, apply and undo. Never supplied by the UI.
#[derive(Clone, Copy)]
pub struct Evidence<'a> {
    pub verified_user_file: Option<&'a Path>,
    pub system_absent: bool,
    pub env_keys: Option<&'a [&'a str]>,
    pub uv_version: Option<&'a str>,
}

pub struct Plan {
    file: PathBuf,
    before: Vec<u8>,
    after: Vec<u8>,
    from: Index,
    to: Index,
}

// Defense in depth only. The caller proves the actual known folder, filesystem
// identity, safe ancestors, file attributes, ACL, link count and local volume.
fn verify(e: Evidence<'_>) -> Result<&Path, Block> {
    let file = e.verified_user_file.ok_or(Block::ReadOnly)?;
    let raw = file.to_str().ok_or(Block::ReadOnly)?;
    let tail = raw.get(3..).ok_or(Block::ReadOnly)?;
    if !cfg!(windows)
        || !file.is_absolute()
        || !raw.as_bytes()[0].is_ascii_alphabetic()
        || &raw.as_bytes()[1..3] != b":\\"
        || !tail.ends_with(r"\uv\uv.toml")
        || tail.split('\\').any(|s| {
            s.is_empty()
                || s.ends_with([' ', '.'])
                || s.contains(['/', ':', '*', '?', '"', '<', '>', '|'])
                || s.chars().any(char::is_control)
        })
        || !e.system_absent
        || e.uv_version != Some("0.12.8")
    {
        return Err(Block::ReadOnly);
    }
    environment(e.env_keys.ok_or(Block::ReadOnly)?)?;
    Ok(file)
}

pub(super) fn environment(keys: &[&str]) -> Result<(), Block> {
    // Full names, not an existing filtered projection. No values needed.
    for key in keys {
        let k = key.to_ascii_uppercase();
        if k.is_empty()
            || !k.is_ascii()
            || k.contains('=')
            || k.chars().any(char::is_control)
            || k == "PROXY"
            || k.ends_with("_PROXY")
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
            .any(|prefix| k.starts_with(prefix))
        {
            return Err(Block::ReadOnly);
        }
    }
    Ok(())
}

// This accepts a tiny complete language, not substrings of arbitrary TOML.
fn value<'a>(line: &'a str, key: &str) -> Option<&'a str> {
    let (name, rhs) = line.split_once('=')?;
    (name.trim_matches([' ', '\t']) == key).then(|| rhs.trim_matches([' ', '\t']))
}

fn parse(bytes: &[u8]) -> Option<(Index, std::ops::Range<usize>)> {
    if bytes.len() > 1024 {
        return None;
    }
    let text = std::str::from_utf8(bytes).ok()?;
    let nl = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let mut lines = text.strip_suffix(nl).unwrap_or(text).split(nl);
    if lines.next()? != "[[index]]" {
        return None;
    }
    let mut line = lines.next()?;
    if value(line, "name") == Some("\"main\"") {
        line = lines.next()?;
    }
    let url = value(line, "url")?.strip_prefix('"')?.strip_suffix('"')?;
    let index = [Index::PyPi, Index::Tuna]
        .into_iter()
        .find(|i| i.url() == url)?;
    if value(lines.next()?, "default")? != "true" || lines.next().is_some() {
        return None;
    }
    let start = text.find(url)?; // Unique by the grammar above.
    Some((index, start..start + url.len()))
}

pub fn preview(e: Evidence<'_>, input: &[u8], to: Index) -> Result<Plan, Block> {
    let file = verify(e)?;
    let (from, range) = parse(input).ok_or(Block::ReadOnly)?;
    if from == to {
        return Err(Block::ReadOnly);
    }
    let mut after = input.to_vec();
    after.splice(range, to.url().bytes());
    if parse(&after).map(|(i, _)| i) != Some(to) {
        return Err(Block::ReadOnly);
    }
    Ok(Plan {
        file: file.to_owned(),
        before: input.to_vec(),
        after,
        from,
        to,
    })
}

impl Plan {
    pub fn endpoints(&self) -> (Index, Index) {
        (self.from, self.to)
    }

    fn check(&self, e: Evidence<'_>, current: &[u8], expected: &[u8]) -> Result<(), Block> {
        if verify(e)?.as_os_str() != self.file.as_os_str() || current != expected {
            return Err(Block::Changed);
        }
        Ok(())
    }

    /// Returns proposed bytes only. The backend owns commit and one-shot state.
    pub fn apply(&self, e: Evidence<'_>, current: &[u8]) -> Result<&[u8], Block> {
        self.check(e, current, &self.before)?;
        Ok(&self.after)
    }

    /// Only expose after a successful commit of this exact plan.
    pub fn undo(&self, e: Evidence<'_>, current: &[u8]) -> Result<&[u8], Block> {
        self.check(e, current, &self.after)?;
        Ok(&self.before)
    }
}
