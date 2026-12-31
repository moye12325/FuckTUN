//! A single opt-in recovery point. No full files, arbitrary paths or free-form
//! targets on disk. Never pass the stored data or fingerprints to the WebView.
use super::*;
use crate::{scope::Scope, sources::guarded};
use sha2::{Digest, Sha256};
pub(super) const STORE: &str = ".fucktun-recovery-v1";
const BLOCK: &str = "无法安全操作恢复点，请重新扫描。";

fn protect(mut bytes: Vec<u8>, encrypt: bool) -> Result<Vec<u8>> {
    use windows::{
        core::PCWSTR,
        Win32::{
            Foundation::{LocalFree, HLOCAL},
            Security::Cryptography::{
                CryptProtectData, CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB,
            },
        },
    };
    if bytes.is_empty() || bytes.len() > 8192 {
        return Err(BLOCK.into());
    }
    let input = CRYPT_INTEGER_BLOB {
        cbData: bytes.len() as u32,
        pbData: bytes.as_mut_ptr(),
    };
    let mut out = CRYPT_INTEGER_BLOB::default();
    // SAFETY: input lives across the synchronous call. On success DPAPI owns
    // a LocalAlloc buffer; copy the specified bytes before releasing it once.
    unsafe {
        if encrypt {
            CryptProtectData(
                &input,
                PCWSTR::null(),
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        } else {
            CryptUnprotectData(
                &input,
                None,
                None,
                None,
                None,
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        }
        .map_err(|_| BLOCK)?;
        if out.pbData.is_null() {
            return Err(BLOCK.into());
        }
        let data = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(out.pbData.cast())));
        Ok(data)
    }
}
fn hash(data: &[u8]) -> [u8; 32] {
    Sha256::digest(data).into()
}
#[derive(Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
struct Point {
    label: String,
    path: [u8; 32],
    after: [u8; 32],
    before: Option<[u8; 32]>,
    offset: usize,
    len: usize,
    old_line: String,
    next: String,
}
fn target(label: &str) -> Result<(&str, &str, &str)> {
    match label {
        "git · github.com" => Ok(("git", "github.com", ".gitconfig")),
        "git · gitlab.com" => Ok(("git", "gitlab.com", ".gitconfig")),
        "npm · proxy" => Ok(("npm", "proxy", ".npmrc")),
        "npm · https-proxy" => Ok(("npm", "https-proxy", ".npmrc")),
        _ => Err(BLOCK.into()),
    }
}
fn local_line<'a>(line: &'a str, tool: &str, key: &str) -> Result<&'a str> {
    let (k, v) = line.trim().split_once('=').ok_or(BLOCK)?;
    let v = v.trim();
    if line.len() > 128
        || line.trim_end_matches(['\r', '\n']).contains(['\r', '\n'])
        || !k
            .trim()
            .eq_ignore_ascii_case(if tool == "git" { "proxy" } else { key })
        || !(v.is_empty() && tool == "git"
            || v.strip_prefix("http://127.0.0.1:")
                .is_some_and(|p| p.parse::<u16>().is_ok_and(|n| n > 0 && n.to_string() == p)))
    {
        return Err(BLOCK.into());
    }
    Ok(v)
}
impl Point {
    fn from_change(h: &Path, c: &Change) -> Result<Self> {
        let (tool, key, name) = target(&c.label)?;
        if c.file != h.join(name) || !c.matches(false) {
            return Err(BLOCK.into());
        }
        let old = c.before.as_deref().unwrap_or_default();
        // Keep whole-line boundaries, not an arbitrary slice that might contain a secret.
        let common = old
            .split_inclusive('\n')
            .zip(c.after.split_inclusive('\n'))
            .take_while(|(a, b)| a == b)
            .map(|(a, _)| a.len())
            .sum::<usize>();
        let a = &old[common..];
        let b = &c.after[common..];
        let suffix = a
            .split_inclusive('\n')
            .rev()
            .zip(b.split_inclusive('\n').rev())
            .take_while(|(a, b)| a == b)
            .map(|(a, _)| a.len())
            .sum::<usize>();
        let prev = &a[..a.len() - suffix];
        let changed = &b[..b.len() - suffix];
        if !prev.is_empty() {
            local_line(prev, tool, key)?;
        }
        let next = local_line(changed.lines().last().ok_or(BLOCK)?, tool, key)?;
        if changed.len() > 256 {
            return Err(BLOCK.into());
        }
        let point = Self {
            label: c.label.clone(),
            path: hash(c.file.as_os_str().as_encoded_bytes()),
            before: c.before.as_ref().map(|s| hash(s.as_bytes())),
            after: hash(c.after.as_bytes()),
            offset: common,
            len: changed.len(),
            old_line: prev.into(),
            next: next.into(),
        };
        Ok(point)
    }
    fn rebuild(&self, h: &Path) -> Result<Change> {
        let (tool, key, name) = target(&self.label)?;
        let file = h.join(name);
        if self.path != hash(file.as_os_str().as_encoded_bytes()) {
            return Err(BLOCK.into());
        }
        let after = read(&file)?.ok_or(BLOCK)?;
        if hash(after.as_bytes()) != self.after {
            return Err(BLOCK.into());
        }
        let end = self.offset.checked_add(self.len).ok_or(BLOCK)?;
        let old = format!(
            "{}{}{}",
            after.get(..self.offset).ok_or(BLOCK)?,
            self.old_line,
            after.get(end..).ok_or(BLOCK)?
        );
        if self
            .before
            .map_or(!old.is_empty(), |v| v != hash(old.as_bytes()))
        {
            return Err(BLOCK.into());
        }
        let c = Change {
            file,
            before: self.before.map(|_| old),
            after,
            label: self.label.clone(),
        };
        if Self::from_change(h, &c)? != *self {
            return Err(BLOCK.into());
        }
        // Require the original editor to reproduce the exact post-write bytes.
        let prev = c.before.as_deref().unwrap_or_default();
        let replay = if tool == "git" {
            git_edit(
                prev,
                &format!("http.https://{key}/.proxy"),
                Some(&self.next),
            )?
        } else {
            npm_edit(prev, key, Some(&self.next))?
        };
        if replay != c.after {
            return Err(BLOCK.into());
        }
        Ok(c)
    }
}
fn encode(p: &Point) -> Result<String> {
    let blob = protect(serde_json::to_vec(p).map_err(|_| BLOCK)?, true)?;
    Ok(blob.iter().map(|b| format!("{b:02x}")).collect())
}
fn load(h: &Path) -> Result<Option<Point>> {
    let Some(s) = guarded::read(&h.join(STORE)).map_err(|_| BLOCK)? else {
        return Ok(None);
    };
    Ok(Some(decode(&s)?))
}
fn decode(s: &str) -> Result<Point> {
    if s.len() > 16384 || !s.is_ascii() || s.len() % 2 != 0 {
        return Err(BLOCK.into());
    }
    let blob = (0..s.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&s[i..i + 2], 16).map_err(|_| BLOCK))
        .collect::<std::result::Result<Vec<_>, _>>()?;
    let p: Point = serde_json::from_slice(&protect(blob, false)?).map_err(|_| BLOCK)?;
    target(&p.label)?;
    Ok(p)
}
fn save(h: &Path, p: &Point) -> Result<()> {
    p.rebuild(h)?;
    let c = Change {
        file: h.join(STORE),
        before: None,
        after: encode(p)?,
        label: String::new(),
    };
    c.write(false)?;
    if !c.matches(false) || load(h)?.as_ref() != Some(p) {
        return Err(BLOCK.into());
    }
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    pub(super) fn fixture(home: &Path, git: bool, old: Option<&str>) -> Change {
        let (label, file, after) = if git {
            (
                "git · github.com",
                ".gitconfig",
                git_edit(
                    old.unwrap_or_default(),
                    "http.https://github.com/.proxy",
                    Some("http://127.0.0.1:7897"),
                )
                .unwrap(),
            )
        } else {
            (
                "npm · https-proxy",
                ".npmrc",
                npm_edit(
                    old.unwrap_or_default(),
                    "https-proxy",
                    Some("http://127.0.0.1:7897"),
                )
                .unwrap(),
            )
        };
        let file = home.join(file);
        if let Some(s) = old {
            fs::write(&file, s).unwrap()
        };
        let c = Change {
            file,
            before: old.map(str::to_owned),
            after,
            label: label.into(),
        };
        c.write(false).unwrap();
        c
    }
    #[test]
    fn restart_restores_only_original_bytes_and_protects_against_external_writers() {
        for git in [true, false] {
            for existing in [true, false] {
                let dir = tempfile::tempdir().unwrap();
                let h = dir.path();
                let orig = if git {
                    "[user]\r\n name = PRIVATE_MARKER\r\n[http \"https://github.com/\"]\r\n proxy = http://127.0.0.1:3128\r\n"
                } else {
                    "# PRIVATE_MARKER\r\nhttps-proxy=http://127.0.0.1:3128\r\n"
                };
                let c = fixture(h, git, existing.then_some(orig));
                let point = Point::from_change(h, &c).unwrap();
                assert!(!serde_json::to_string(&point)
                    .unwrap()
                    .contains("PRIVATE_MARKER"));
                save(h, &point).unwrap();
                assert!(save(h, &point).is_err());
                let text = fs::read_to_string(h.join(STORE)).unwrap();
                assert!(!text.contains("127.0.0.1") && !text.contains("PRIVATE_MARKER"));
                let restored = load(h).unwrap().unwrap();
                let change = restored.rebuild(h).unwrap();
                fs::write(&c.file, "# external").unwrap();
                assert!(restored.rebuild(h).is_err());
                assert!(change.write(true).is_err());
                assert_eq!(fs::read_to_string(&c.file).unwrap(), "# external");
                fs::write(&c.file, &c.after).unwrap();
                change.write(true).unwrap();
                assert_eq!(read(&c.file).unwrap(), c.before);
                assert!(restored.rebuild(h).is_err());
                fs::write(h.join(STORE), "broken").unwrap();
                assert!(load(h).is_err());
            }
        }
    }
    #[test]
    fn unsupported_edits_and_foreign_home_fail_closed() {
        let dir = tempfile::tempdir().unwrap();
        let h = dir.path();
        let mut c = fixture(h, false, Some("# keep\n"));
        let other = tempfile::tempdir().unwrap();
        fs::write(other.path().join(".npmrc"), &c.after).unwrap();
        assert!(Point::from_change(h, &c)
            .unwrap()
            .rebuild(other.path())
            .is_err());
        c.label = "npm · registry".into();
        assert!(Point::from_change(h, &c).is_err());
        c.label = "npm · https-proxy".into();
        c.before = Some("# secret\n".into());
        assert!(Point::from_change(h, &c).is_err());
    }
}
#[cfg(test)]
mod slot_tests {
    use super::*;
    #[test]
    fn scoped_action_requires_fresh_point_and_no_session_undo() {
        let temp = tempfile::tempdir().unwrap();
        let h = temp.path();
        let c = super::tests::fixture(
            h,
            false,
            Some("# PRIVATE_MARKER\nhttps-proxy=http://127.0.0.1:3128\n"),
        );
        let slot = Slot::inspect(h, Some(&c)).unwrap().unwrap();
        let public = serde_json::to_string(&slot).unwrap();
        assert!(
            !public.contains("PRIVATE_MARKER")
                && !public.contains("old_line")
                && !public.contains("offset")
        );
        assert_eq!(slot.state, "offer");
        assert!(!h.join(STORE).exists());
        assert!(slot.run(h, Some(&c), Action::Restore, None).is_err());
        slot.run(h, Some(&c), Action::Keep, None).unwrap();
        assert!(slot.run(h, Some(&c), Action::Keep, None).is_err());
        let session = Slot::inspect(h, Some(&c)).unwrap().unwrap();
        assert_eq!(session.state, "saved");
        assert!(session
            .run(h, Some(&c), Action::Restore, Some(&session.scope))
            .is_err());
        let restart = Slot::inspect(h, None).unwrap().unwrap();
        assert_eq!(restart.state, "ready");
        assert!(restart.run(h, None, Action::Restore, None).is_err());
        fs::write(&c.file, "external").unwrap();
        assert!(restart
            .run(h, None, Action::Restore, Some(&restart.scope))
            .is_err());
        let stale = Slot::inspect(h, None).unwrap().unwrap();
        assert_eq!(stale.state, "changed");
        stale.run(h, None, Action::Forget, None).unwrap();
        assert!(!h.join(STORE).exists());
        assert_eq!(read(&c.file).unwrap().unwrap(), "external");
    }
}
#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Action {
    Keep,
    Restore,
    Forget,
}
#[derive(Serialize, PartialEq, Eq)]
pub(crate) struct Slot {
    state: &'static str,
    label: String,
    from: String,
    to: Option<String>,
    scope: Scope,
    #[serde(skip)]
    point: Point,
    #[serde(skip)]
    sealed: Option<String>,
}
impl Slot {
    pub(crate) fn current(last: Option<&Change>) -> Result<Option<Self>> {
        Self::inspect(&home()?, last)
    }
    fn inspect(h: &Path, last: Option<&Change>) -> Result<Option<Self>> {
        let sealed = guarded::read(&h.join(STORE)).map_err(|_| BLOCK)?;
        let (point, state) = if let Some(p) = sealed.as_deref().map(decode).transpose()? {
            let (_, _, name) = target(&p.label)?;
            let path = h.join(name);
            if p.path != hash(path.as_os_str().as_encoded_bytes()) {
                return Err(BLOCK.into());
            }
            let matches = read(&path)?.is_some_and(|text| hash(text.as_bytes()) == p.after);
            (
                p,
                if !matches {
                    "changed"
                } else if last.is_some() {
                    "saved"
                } else {
                    "ready"
                },
            )
        } else if let Some(p) = last.and_then(|c| Point::from_change(h, c).ok()) {
            (p, "offer")
        } else {
            return Ok(None);
        };
        let (tool, key, _) = target(&point.label)?;
        let scope = Scope::current(tool, key)?;
        // Only expose canonical endpoints, never a decrypted string on its own.
        let to = if point.old_line.is_empty() {
            None
        } else {
            Some(local_line(&point.old_line, tool, key)?.to_owned())
        };
        let next = local_line(
            &format!(
                "{}={}",
                if tool == "git" { "proxy" } else { key },
                point.next
            ),
            tool,
            key,
        )?
        .to_owned();
        Ok(Some(Self {
            label: point.label.clone(),
            state,
            from: next,
            to,
            scope,
            point,
            sealed,
        }))
    }
    pub(crate) fn execute(
        &self,
        last: Option<&Change>,
        action: Action,
        scope: Option<&Scope>,
    ) -> Result<()> {
        self.run(&home()?, last, action, scope)
    }
    fn run(
        &self,
        h: &Path,
        last: Option<&Change>,
        action: Action,
        scope: Option<&Scope>,
    ) -> Result<()> {
        if Self::inspect(h, last)?.as_ref() != Some(self) {
            return Err(BLOCK.into());
        }
        let clear = || -> Result<()> {
            let c = Change {
                file: h.join(STORE),
                before: None,
                after: self.sealed.clone().ok_or(BLOCK)?,
                label: String::new(),
            };
            c.write(true)?;
            if !c.matches(true) {
                return Err(BLOCK.into());
            }
            Ok(())
        };
        match action {
            Action::Keep if self.state == "offer" => save(h, &self.point),
            Action::Forget if self.sealed.is_some() => clear(),
            Action::Restore if self.state == "ready" && scope == Some(&self.scope) => {
                let (tool, key, _) = target(&self.label)?;
                let c = self.point.rebuild(h)?;
                if file_for(tool)? != c.file {
                    return Err(BLOCK.into());
                }
                if tool == "git" {
                    guard_git(&c.file, &xdg_file(h), key)?;
                }
                if Self::inspect(h, last)?.as_ref() != Some(self) {
                    return Err(BLOCK.into());
                }
                c.write(true)?;
                if !c.matches(true) {
                    return Err(BLOCK.into());
                }
                // Never delete a concurrently replaced record. Failure to clean up leaves
                // a non-matching point; the completed file restoration still stands.
                let _ = clear();
                Ok(())
            }
            _ => Err(BLOCK.into()),
        }
    }
}
#[test]
fn restart_process() {
    const ID: &str = "config::recovery::restart_process";
    let Some(root) = env::var_os("FT_RECOVERY_TEST").map(PathBuf::from) else {
        for git in [true, false] {
            let dir = tempfile::tempdir().unwrap();
            let h = dir.path();
            let c = tests::fixture(
                h,
                git,
                Some(if git {
                    "[http \"https://github.com/\"]\n proxy = http://127.0.0.1:2211\n"
                } else {
                    "# keep\n"
                }),
            );
            Slot::inspect(h, Some(&c))
                .unwrap()
                .unwrap()
                .run(h, Some(&c), Action::Keep, None)
                .unwrap();
            let status = std::process::Command::new(env::current_exe().unwrap())
                .args(["--exact", ID])
                .env("FT_RECOVERY_TEST", h)
                .env("HOME", h)
                .env("USERPROFILE", h)
                .env("XDG_CONFIG_HOME", h.join(".config"))
                .env_remove("GIT_CONFIG_GLOBAL")
                .env_remove("NPM_CONFIG_USERCONFIG")
                .status()
                .unwrap();
            assert!(status.success());
            assert!(c.matches(true));
            assert!(!h.join(STORE).exists());
        }
        return;
    };
    assert_eq!(home().unwrap(), root);
    assert_eq!(root.parent(), Some(env::temp_dir().as_path()));
    let slot = Slot::current(None).unwrap().unwrap();
    assert_eq!(slot.state, "ready");
    slot.execute(None, Action::Restore, Some(&slot.scope))
        .unwrap();
}
