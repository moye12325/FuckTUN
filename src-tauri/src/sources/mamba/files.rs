//! Only the independent file is read. Pin parent directories while checking
//! fixed relative names; opening a junction must never resolve its target.
use super::LIMIT;
use std::{
    fs::{File, OpenOptions},
    io::{ErrorKind, Read},
    os::windows::fs::{MetadataExt, OpenOptionsExt},
    path::{Component, Path, PathBuf, Prefix},
};

const REPARSE: u32 = 0x400;
const OPEN_REPARSE: u32 = 0x0020_0000;
const BACKUP_SEMANTICS: u32 = 0x0200_0000;

fn fixed_disk(path: &Path) -> bool {
    let Some(Component::Prefix(prefix)) = path.components().next() else {
        return false;
    };
    let Prefix::Disk(letter) = prefix.kind() else {
        return false;
    };
    #[link(name = "kernel32")]
    extern "system" {
        fn GetDriveTypeW(root: *const u16) -> u32;
    }
    let drive = [u16::from(letter), u16::from(b':'), u16::from(b'\\'), 0];
    // SAFETY: drive is a NUL-terminated UTF-16 drive root valid for this call.
    // Reject mapped network drives as well as UNC and device paths.
    path.is_absolute() && unsafe { GetDriveTypeW(drive.as_ptr()) == 3 } // DRIVE_FIXED
}

fn open(path: &Path, dir: bool) -> Result<Option<File>, ()> {
    let mut options = OpenOptions::new();
    options
        .read(true)
        .share_mode(3)
        .custom_flags(OPEN_REPARSE | BACKUP_SEMANTICS);
    if dir {
        options.access_mode(0); // metadata only, no FILE_SHARE_DELETE
    }
    let file = match options.open(path) {
        Ok(file) => file,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err(()),
    };
    let m = file.metadata().map_err(|_| ())?;
    if m.file_attributes() & REPARSE != 0
        || (dir && !m.is_dir())
        || (!dir && (!m.is_file() || m.len() > LIMIT))
    {
        return Err(());
    }
    Ok(Some(file))
}

fn profile(home: &Path) -> Result<Vec<File>, ()> {
    if !fixed_disk(home) {
        return Err(());
    }
    let mut held = Vec::new();
    let mut path = PathBuf::new();
    for part in home.components() {
        path.push(part);
        match part {
            Component::Prefix(_) | Component::RootDir => continue,
            Component::Normal(name)
                if name
                    .to_str()
                    .is_some_and(|s| !s.contains(':') && !s.ends_with(['.', ' '])) =>
            {
                ()
            }
            _ => return Err(()),
        }
        held.push(open(&path, true)?.ok_or(())?);
    }
    if held.is_empty() {
        return Err(());
    }
    Ok(held)
}

// Other files and fragment directories only block inference. Never enumerate them.
fn check_other(home: &Path, parts: &[&str], names: &[&str]) -> Result<(), ()> {
    let mut held = Vec::new();
    let mut dir = home.to_path_buf();
    for part in parts {
        dir.push(part);
        let Some(handle) = open(&dir, true)? else {
            return Ok(());
        };
        held.push(handle);
    }
    for name in names {
        match dir.join(name).symlink_metadata() {
            Err(e) if e.kind() == ErrorKind::NotFound => (),
            _ => return Err(()),
        }
    }
    Ok(())
}

pub(super) fn independent(home: &Path) -> Result<Option<String>, ()> {
    let _profile = profile(home)?;
    // Never reopen the Conda snapshot for content.
    match home.join(".condarc").symlink_metadata() {
        Ok(m) if m.is_file() && m.file_attributes() & REPARSE == 0 => (),
        Err(e) if e.kind() == ErrorKind::NotFound => (),
        _ => return Err(()),
    }
    for (family, hidden, names) in [
        ("conda", ".conda", [".condarc", "condarc", "condarc.d"]),
        ("mamba", ".mamba", [".mambarc", "mambarc", "mambarc.d"]),
    ] {
        check_other(home, &[hidden], &names)?;
        check_other(home, &[".config", family], &names)?;
        check_other(home, &["AppData", "Roaming", family], &names)?;
    }
    let Some(file) = open(&home.join(".mambarc"), false)? else {
        return Ok(None);
    };
    let mut text = String::new();
    file.take(LIMIT + 1)
        .read_to_string(&mut text)
        .map_err(|_| ())?;
    if text.len() as u64 > LIMIT || text.starts_with('\u{feff}') || text.contains('\0') {
        return Err(());
    }
    Ok(Some(text))
}
