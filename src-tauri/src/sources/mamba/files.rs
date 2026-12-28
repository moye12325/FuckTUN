//! Only read the independent file, with a tighter byte limit than the JS and Python readers.
use super::super::guarded::{open, pin, REPARSE};
use super::LIMIT;
use std::{
    io::{ErrorKind, Read},
    os::windows::fs::MetadataExt,
    path::Path,
};

// Other files and fragment directories only block inference. Never enumerate them.
fn check_other(home: &Path, parts: &[&str], names: &[&str]) -> Result<(), ()> {
    let mut held = Vec::new();
    let mut dir = home.to_path_buf();
    for part in parts {
        dir.push(part);
        let Some(handle) = open(&dir, true, 0)? else {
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
    let _profile = pin(home)?.ok_or(())?;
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
    let Some(file) = open(&home.join(".mambarc"), false, LIMIT)? else {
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
