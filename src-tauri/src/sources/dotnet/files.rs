use super::{local_dir, xml, Check, COMPLEX, ENVIRONMENT};
use std::{
    fs::{self, File, OpenOptions},
    io::{ErrorKind, Read},
    os::windows::fs::{MetadataExt, OpenOptionsExt},
    path::{Component, Path, Prefix},
};

const UNREADABLE: &str = "共享配置路径不安全或文件无法读取，请在本机核对。";
const ADDITIONAL: &str = "检测到附加配置目录中的项目，未合并共享包源。";
const MAX_BYTES: u64 = 256 * 1024;
const REPARSE_POINT: u32 = 0x400;
const OPEN_REPARSE_POINT: u32 = 0x0020_0000;
const BACKUP_SEMANTICS: u32 = 0x0200_0000;

fn fixed_drive(path: &Path) -> bool {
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
    let root = [letter as u16, b':' as u16, b'\\' as u16, 0];
    // SAFETY: root is a NUL-terminated UTF-16 drive root, valid for this synchronous call.
    // A drive-letter path alone does not exclude a mapped network drive.
    unsafe { GetDriveTypeW(root.as_ptr()) == 3 } // DRIVE_FIXED
}

// Open the link itself, never its target. Keep checked directories open without
// FILE_SHARE_DELETE until the read completes, rather than checking just NuGet/.
fn open(path: &Path, directory: bool) -> Check<Option<File>> {
    let mut options = OpenOptions::new();
    options
        .read(true)
        .share_mode(3)
        .custom_flags(OPEN_REPARSE_POINT | BACKUP_SEMANTICS);
    if directory {
        options.access_mode(0); // metadata only
    }
    let file = match options.open(path) {
        Ok(f) => f,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
        Err(_) => return Err(UNREADABLE),
    };
    let meta = file.metadata().map_err(|_| UNREADABLE)?;
    if meta.file_attributes() & REPARSE_POINT != 0
        || if directory {
            !meta.is_dir()
        } else {
            !meta.is_file() || meta.len() > MAX_BYTES
        }
    {
        return Err(UNREADABLE);
    }
    Ok(Some(file))
}

pub(super) fn read(root: Option<&Path>, guarded: bool) -> Check<Option<xml::Settings>> {
    if guarded {
        return Err(ENVIRONMENT);
    }
    let root = root
        .filter(|p| local_dir(p) && fixed_drive(p))
        .ok_or(UNREADABLE)?;
    if root.components().any(|c| matches!(c, Component::ParentDir)) {
        return Err(UNREADABLE);
    }
    let mut dir = root.to_path_buf();
    dir.push("NuGet");
    let mut checked = Vec::new();
    let mut path = std::path::PathBuf::new();
    for component in dir.components() {
        path.push(component);
        match component {
            Component::Prefix(_) | Component::RootDir => continue,
            Component::Normal(name)
                if name
                    .to_str()
                    .is_some_and(|s| !s.contains(':') && !s.ends_with(['.', ' '])) =>
            {
                ()
            }
            _ => return Err(UNREADABLE),
        }
        let Some(handle) = open(&path, true)? else {
            return Ok(None);
        };
        checked.push(handle);
    }
    let extra = dir.join("config");
    if let Some(_handle) = open(&extra, true)? {
        // Presence alone is sufficient. Never open an additional file or return its name.
        if fs::read_dir(&extra)
            .map_err(|_| UNREADABLE)?
            .next()
            .is_some()
        {
            return Err(ADDITIONAL);
        }
    }
    let Some(file) = open(&dir.join("NuGet.Config"), false)? else {
        return Ok(None);
    };
    let mut text = String::new();
    file.take(MAX_BYTES + 1)
        .read_to_string(&mut text)
        .map_err(|_| UNREADABLE)?;
    if text.len() as u64 > MAX_BYTES {
        return Err(COMPLEX);
    }
    xml::parse(text.strip_prefix('\u{feff}').unwrap_or(&text)).map(Some)
}
