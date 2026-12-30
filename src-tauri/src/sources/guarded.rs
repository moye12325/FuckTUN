//! Read-only Windows source helpers. Keep ancestors pinned while reading a fixed filename.
use std::{
    fs::{File, OpenOptions},
    io::{ErrorKind, Read},
    os::windows::fs::{MetadataExt, OpenOptionsExt},
    path::{Component, Path, PathBuf, Prefix},
};

pub(super) const REPARSE: u32 = 0x400;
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

pub(super) fn open(path: &Path, dir: bool, limit: u64) -> Result<Option<File>, ()> {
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
        || (!dir && (!m.is_file() || m.len() > limit))
    {
        return Err(());
    }
    Ok(Some(file))
}

pub(crate) fn pin(home: &Path) -> Result<Option<Vec<File>>, ()> {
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
        let Some(handle) = open(&path, true, 0)? else {
            return Ok(None);
        };
        held.push(handle);
    }
    if held.is_empty() {
        return Err(());
    }
    Ok(Some(held))
}

pub(crate) fn read(path: &Path) -> Result<Option<String>, ()> {
    const LIMIT: u64 = 4 * 1024 * 1024;
    let Some(_parents) = pin(path.parent().ok_or(())?)? else {
        return Ok(None);
    };
    let Some(file) = open(path, false, LIMIT)? else {
        return Ok(None);
    };
    use std::os::windows::io::AsRawHandle;
    use windows::Win32::{
        Foundation::HANDLE,
        Storage::FileSystem::{GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION},
    };
    let mut info = BY_HANDLE_FILE_INFORMATION::default();
    // SAFETY: query the open file, not a second resolution of its path.
    unsafe { GetFileInformationByHandle(HANDLE(file.as_raw_handle()), &mut info) }
        .map_err(|_| ())?;
    if info.nNumberOfLinks != 1 {
        return Err(());
    }
    let mut text = String::new();
    file.take(LIMIT + 1)
        .read_to_string(&mut text)
        .map_err(|_| ())?;
    if text.len() as u64 > LIMIT || text.starts_with('\u{feff}') || text.contains('\0') {
        return Err(());
    }
    Ok(Some(text))
}
