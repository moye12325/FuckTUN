//! Backend only. No ambient environment, path discovery, serialization or CLI.
use crate::config::Change;
use std::path::Path;
#[path = "kernel.rs"]
mod kernel;
pub use kernel::Index;
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Stop {
    ReadOnly,
    File,
    Layers,
    Version,
    Environment,
    Proxy,
    Unsupported,
    Changed,
    Unconfirmed,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Layer {
    Absent,
    Present,
    Unknown,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Stamp {
    pub volume: u64,
    pub id: u128,
    pub generation: u64,
}
#[derive(Clone, Copy)]
pub struct Snapshot<'a> {
    /// Backend has verified that guarded same-volume replacement is available.
    pub guarded: bool,
    pub roaming: Option<&'a Path>,
    pub file: Option<&'a Path>,
    pub stamp: Option<Stamp>,
    pub bytes: Option<&'a [u8]>,
    pub system: Layer,
    pub project: Layer,
    pub other: Layer,
    pub env_keys: Option<&'a [&'a str]>,
    pub version: Option<&'a str>,
}
/// Trusted backend under the Manager lock. Re-attest the whole context on each call.
/// Only override replace if you can guard identity, bytes, layers and metadata through
/// publication. Return the staged object's stamp, never just stat the current path.
pub trait Backend {
    fn snapshot(&mut self) -> Result<Snapshot<'_>, Stop>;
    fn replace(&mut self, _change: &Change, _undo: bool, _expected: Stamp) -> Result<Stamp, Stop> {
        Err(Stop::ReadOnly)
    }
}
// No Clone/Serialize: handles are consumed, and untrusted callers never see a Change.
pub struct Pending {
    rev: u64,
    stamp: Stamp,
    plan: kernel::Plan,
}
pub struct Undo {
    stamp: Stamp,
    plan: kernel::Plan,
    change: Change,
}
struct Checked<'a> {
    evidence: kernel::Evidence<'a>,
    file: &'a Path,
    stamp: Stamp,
    bytes: &'a [u8],
}
impl<'a> Snapshot<'a> {
    fn check(self) -> Result<Checked<'a>, Stop> {
        if !self.guarded {
            return Err(Stop::ReadOnly);
        }
        if self.version != Some("0.12.8") {
            return Err(Stop::Version);
        }
        if [self.system, self.project, self.other]
            .iter()
            .any(|l| *l != Layer::Absent)
        {
            return Err(Stop::Layers);
        }
        let keys = self.env_keys.ok_or(Stop::Environment)?;
        for key in keys {
            let upper = key.to_ascii_uppercase();
            if upper == "PROXY" || upper.ends_with("_PROXY") {
                return Err(Stop::Proxy);
            }
            if key.trim() != *key || upper == "NETRC" {
                return Err(Stop::Environment);
            }
        }
        kernel::environment(keys).map_err(|_| Stop::Environment)?;
        let file = self.file.ok_or(Stop::File)?;
        let expected = self.roaming.ok_or(Stop::File)?.join("uv").join("uv.toml");
        if file.as_os_str() != expected.as_os_str() {
            return Err(Stop::File);
        }
        let stamp = self
            .stamp
            .filter(|s| s.volume != 0 && s.id != 0 && s.generation != 0)
            .ok_or(Stop::File)?;
        let evidence = kernel::Evidence {
            verified_user_file: Some(file),
            system_absent: true,
            env_keys: Some(keys),
            uv_version: self.version,
        };
        Ok(Checked {
            evidence,
            file,
            stamp,
            bytes: self.bytes.ok_or(Stop::File)?,
        })
    }
}
/// Returns (declared, offered), never proof of discovery, routing or install behavior.
pub fn assess(s: Snapshot<'_>) -> Result<(Index, Index), Stop> {
    let c = s.check()?;
    // Eligibility includes constructing and revalidating the destination snapshot.
    [Index::PyPi, Index::Tuna]
        .into_iter()
        .find_map(|to| kernel::preview(c.evidence, c.bytes, to).ok())
        .map(|plan| plan.endpoints())
        .ok_or(Stop::Unsupported)
}
/// From a backend scan only. Never infer a target from an IPC URL or pip settings.
pub fn preview(rev: u64, s: Snapshot<'_>, to: Index) -> Result<Pending, Stop> {
    let c = s.check()?;
    let plan = kernel::preview(c.evidence, c.bytes, to).map_err(|_| Stop::Unsupported)?;
    Ok(Pending {
        rev,
        stamp: c.stamp,
        plan,
    })
}
impl Pending {
    pub fn endpoints(&self) -> (Index, Index) {
        self.plan.endpoints()
    }
    /// Pass the current manager revision, not an unchecked revision from the UI.
    pub fn apply(self, current_rev: u64, b: &mut impl Backend) -> Result<Undo, Stop> {
        if current_rev != self.rev {
            return Err(Stop::Changed);
        }
        let c = b.snapshot()?.check()?;
        if c.stamp != self.stamp {
            return Err(Stop::Changed);
        }
        let after = self
            .plan
            .apply(c.evidence, c.bytes)
            .map_err(|_| Stop::Changed)?;
        let text = |bytes: &[u8]| {
            std::str::from_utf8(bytes)
                .map(str::to_owned)
                .map_err(|_| Stop::Unsupported)
        };
        let change = Change {
            file: c.file.to_owned(),
            before: Some(text(c.bytes)?),
            after: text(after)?,
            label: "uv · 默认索引".into(),
        };
        let stamp = commit(b, &change, &self.plan, false, self.stamp)?;
        Ok(Undo {
            stamp,
            plan: self.plan,
            change,
        })
    }
}
impl Undo {
    /// Only the current, authorized top of the manager's history may be consumed.
    pub fn revert(self, b: &mut impl Backend) -> Result<(), Stop> {
        let c = b.snapshot()?.check()?;
        if c.stamp != self.stamp {
            return Err(Stop::Changed);
        }
        self.plan
            .undo(c.evidence, c.bytes)
            .map_err(|_| Stop::Changed)?;
        commit(b, &self.change, &self.plan, true, self.stamp).map(|_| ())
    }
}
fn commit(
    b: &mut impl Backend,
    change: &Change,
    plan: &kernel::Plan,
    undo: bool,
    old: Stamp,
) -> Result<Stamp, Stop> {
    let receipt = b.replace(change, undo, old).map_err(|e| match e {
        Stop::ReadOnly => Stop::ReadOnly, // backend guarantees no mutation
        _ => Stop::Unconfirmed,
    })?;
    // A published same-volume temporary file must be a different object.
    let c = b
        .snapshot()
        .and_then(Snapshot::check)
        .map_err(|_| Stop::Unconfirmed)?;
    if receipt.volume != old.volume || receipt.id == old.id || c.stamp != receipt {
        return Err(Stop::Unconfirmed);
    }
    // Validate the exact opposite precondition, not merely a parsed endpoint.
    let check = if undo {
        plan.apply(c.evidence, c.bytes)
    } else {
        plan.undo(c.evidence, c.bytes)
    };
    check.map_err(|_| Stop::Unconfirmed)?;
    Ok(receipt)
}
