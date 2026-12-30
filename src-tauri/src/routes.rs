#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn import_is_all_or_nothing_and_keeps_line_numbers() {
        let d = tempfile::tempdir().unwrap();
        let file = d.path().join("private.txt");
        fs::write(&file, "One.example.invalid\r\ntwo.example.invalid\r\n").unwrap();
        let list = import(&file).unwrap();
        assert_eq!(list.len(), 2);
        assert_eq!(list[0], "one.example.invalid");
        for bad in [
            "",
            "a.invalid\n\nb.invalid",
            "a.invalid\nA.invalid",
            "*.example.invalid",
            "foo.invalid:22",
            "user@a.invalid",
            "http://a.invalid",
            "127.0.0.1",
            "0x7f.0x01",
            "foo.invalid,bar.invalid",
            "foo.invalid\rbar.invalid",
            "domain.invalid/abc",
            "a.invalid\n#x",
            "github.com",
        ] {
            fs::write(&file, bad).unwrap();
            assert!(import(&file).is_err());
        }
        let big = (0..65)
            .map(|i| format!("a{i}.invalid\n"))
            .collect::<String>();
        fs::write(&file, big).unwrap();
        assert!(import(&file).is_err());
        let not_txt = d.path().join("other.ini");
        fs::write(&not_txt, "test.invalid").unwrap();
        assert!(import(&not_txt).is_err());
    }

    #[test]
    fn isolated_save_clear_undo_and_external_edits_never_expose_hosts() {
        let d = tempfile::tempdir().unwrap();
        let file = d.path().join(STORE);
        let book = Book::read(Some(d.path()), Some(vec!["one.private.invalid".into()]));
        assert_eq!(book.host("1").unwrap(), "one.private.invalid");
        for bad in ["0", "01", "2", "1.0", "private.invalid", "+1"] {
            assert!(book.host(bad).is_err());
        }
        let (save, view) = book.storage("save").unwrap();
        assert!(!file.exists());
        for encoded in [
            serde_json::to_string(&book).unwrap(),
            serde_json::to_string(&view).unwrap(),
            save.label.clone(),
        ] {
            assert!(
                !encoded.contains("private")
                    && !encoded.contains(d.path().file_name().unwrap().to_str().unwrap())
            );
        }
        fs::write(&file, "external").unwrap();
        assert!(save.write(false).is_err());
        let foreign = Book::read(Some(d.path()), Some(vec!["b.invalid".into()]));
        assert!(foreign.blocked && foreign.imported);
        assert!(foreign.storage("save").is_err() && foreign.storage("clear").is_err());
        assert_eq!(fs::read(&file).unwrap(), b"external");
        fs::remove_file(&file).unwrap();
        save.write(false).unwrap();
        assert!(save.matches(false));
        let stored = Book::read(Some(d.path()), None);
        assert_eq!(stored.host("1").unwrap(), "one.private.invalid");
        let (clear, _) = stored.storage("clear").unwrap();
        clear.write(false).unwrap();
        assert!(stored.host("1").is_err());
        assert!(!fs::read_to_string(&file).unwrap().contains("private"));
        fs::write(&file, "external").unwrap();
        assert!(clear.write(true).is_err());
        fs::write(&file, &clear.after).unwrap();
        clear.write(true).unwrap();
        assert!(save.matches(false));
        save.write(true).unwrap();
        assert!(!file.exists());
    }
}

use crate::{
    config::{self, Change, Preview},
    sources::guarded,
    Result,
};
use std::path::{Path, PathBuf};

pub const STORE: &str = ".fucktun-direct-v1";
const HEADER: &str = "# FuckTUN direct v1\n";
const PROTECTED: &str = "原配置受保护或规则重叠";
const STALE: &str = "来源已变化，请重新扫描";
const BAD: &str = "直连清单格式无效";

// Preserve line positions for anonymous UI handles. Never silently skip or merge lines.
fn parse(text: &str) -> Result<Vec<String>> {
    if text.is_empty() || text.len() > 64 * 255 {
        return Err(BAD.into());
    }
    let mut hosts = Vec::new();
    for line in text.lines() {
        let h = line.to_ascii_lowercase();
        if hosts.len() >= 64
            || !config::domain(&h)
            || config::public_route(&h)
            || !h.rsplit('.').next().is_some_and(|label| {
                // A final decimal or hex component can be parsed as an IPv4 address.
                label.bytes().any(|c| c.is_ascii_alphabetic())
                    && !label
                        .strip_prefix("0x")
                        .is_some_and(|part| part.bytes().all(|c| c.is_ascii_hexdigit()))
            })
            || hosts.contains(&h)
        {
            return Err(BAD.into());
        }
        hosts.push(h);
    }
    Ok(hosts)
}

fn read(path: &Path) -> Result<Option<String>> {
    guarded::read(path).map_err(|_| PROTECTED.into())
}

pub fn import(path: &Path) -> Result<Vec<String>> {
    if !path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("txt"))
        || !path
            .file_name()
            .and_then(|n| n.to_str())
            .is_some_and(|n| !n.contains(':'))
    {
        return Err(BAD.into());
    }
    parse(&read(path)?.ok_or(BAD)?)
}

fn encode(hosts: &[String]) -> String {
    let mut result = String::from(HEADER);
    for host in hosts {
        result.push_str(host);
        result.push('\n');
    }
    result
}

#[derive(serde::Serialize, Default)]
pub struct Book {
    count: usize,
    saved: usize,
    imported: bool,
    blocked: bool,
    #[serde(skip)]
    path: PathBuf,
    #[serde(skip)]
    base: Option<String>,
    #[serde(skip)]
    hosts: Vec<String>,
}
impl Book {
    pub fn read(home: Option<&Path>, draft: Option<Vec<String>>) -> Self {
        let imported = draft.is_some();
        let load = || -> Result<Self> {
            let home = home.ok_or(PROTECTED)?;
            let _lock = guarded::pin(home).ok().flatten().ok_or(PROTECTED)?;
            let path = home.join(STORE);
            let base = read(&path)?;
            let saved = match base.as_deref() {
                None | Some(HEADER) => vec![],
                Some(raw) => {
                    let hosts = parse(raw.strip_prefix(HEADER).ok_or(PROTECTED)?)?;
                    if encode(&hosts) != raw {
                        return Err(PROTECTED.into());
                    }
                    hosts
                }
            };
            let saved_count = saved.len();
            let hosts = draft.unwrap_or(saved);
            Ok(Self {
                count: hosts.len(),
                saved: saved_count,
                imported,
                blocked: false,
                path,
                base,
                hosts,
            })
        };
        load().unwrap_or_else(|_| Self {
            imported,
            blocked: true,
            ..Self::default()
        })
    }
    fn fresh(&self) -> Result<()> {
        if self.blocked || read(&self.path)? != self.base {
            return Err(STALE.into());
        }
        Ok(())
    }
    pub fn host(&self, id: &str) -> Result<&str> {
        self.fresh()?;
        let n = id.parse::<usize>().map_err(|_| BAD)?;
        if n == 0 || n.to_string() != id {
            return Err(BAD.into());
        }
        self.hosts
            .get(n - 1)
            .map(String::as_str)
            .ok_or_else(|| BAD.into())
    }
    pub fn storage(&self, action: &str) -> Result<(Change, Preview)> {
        self.fresh()?;
        let (hosts, label) = match action {
            "save" if self.imported => (&self.hosts[..], "保存直连清单"),
            "clear" if !self.imported && self.saved > 0 => (&[][..], "清空本地清单"),
            _ => return Err(PROTECTED.into()),
        };
        let after = encode(hosts);
        if self.base.as_ref() == Some(&after) {
            return Err("规则已一致，无需写入".into());
        }
        Ok((
            Change {
                file: self.path.clone(),
                before: self.base.clone(),
                after,
                label: label.into(),
            },
            Preview {
                label: label.into(),
                file: STORE.into(),
                from: Some(self.saved.to_string()),
                to: Some(hosts.len().to_string()),
            },
        ))
    }
}
