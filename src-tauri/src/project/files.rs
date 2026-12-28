use std::{
    fs::{File, OpenOptions},
    io::{ErrorKind, Read},
    os::windows::{
        fs::{MetadataExt, OpenOptionsExt},
        io::AsRawHandle,
    },
    path::{Component, Path, PathBuf, Prefix},
};
use windows::{
    core::PCWSTR,
    Win32::{
        Foundation::HANDLE,
        Storage::FileSystem::{
            GetDriveTypeW, GetFileInformationByHandle, BY_HANDLE_FILE_INFORMATION,
            FILE_ATTRIBUTE_REPARSE_POINT, FILE_FLAG_BACKUP_SEMANTICS, FILE_FLAG_OPEN_REPARSE_POINT,
        },
    },
};

// Keep each ancestor open without FILE_SHARE_DELETE throughout the snapshot.
pub(super) struct Directory {
    path: PathBuf,
    _guards: Vec<File>,
}
impl Directory {
    pub(super) fn open(path: &Path) -> Result<Self, ()> {
        let mut parts = path.components();
        let Some(Component::Prefix(prefix)) = parts.next() else {
            return Err(());
        };
        let Prefix::Disk(letter) = prefix.kind() else {
            return Err(());
        };
        if parts.next() != Some(Component::RootDir)
            || !(1..=128).contains(&parts.clone().count())
            || parts.any(|p| match p {
                Component::Normal(s) => s
                    .to_str()
                    .is_none_or(|s| s.contains(':') || s.ends_with([' ', '.'])),
                _ => true,
            })
        {
            return Err(());
        }
        let drive = [letter as u16, 58, 92, 0];
        // SAFETY: a live, NUL-terminated drive root. DRIVE_FIXED == 3.
        if unsafe { GetDriveTypeW(PCWSTR(drive.as_ptr())) } != 3 {
            return Err(());
        }
        let mut guards = Vec::new();
        for dir in path.ancestors().collect::<Vec<_>>().into_iter().rev() {
            let file = OpenOptions::new()
                .access_mode(0)
                .share_mode(3)
                .custom_flags((FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT).0)
                .open(dir)
                .map_err(|_| ())?;
            let meta = file.metadata().map_err(|_| ())?;
            if !meta.is_dir() || meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT.0 != 0 {
                return Err(());
            }
            guards.push(file);
        }
        Ok(Self {
            path: path.to_owned(),
            _guards: guards,
        })
    }
    pub(super) fn read(&self, name: &'static str) -> Result<Option<String>, ()> {
        let file = match OpenOptions::new()
            .read(true)
            .share_mode(1)
            .custom_flags(FILE_FLAG_OPEN_REPARSE_POINT.0)
            .open(self.path.join(name))
        {
            Ok(file) => file,
            Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
            Err(_) => return Err(()),
        };
        let meta = file.metadata().map_err(|_| ())?;
        if !meta.is_file()
            || meta.len() > super::LIMIT as u64
            || meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT.0 != 0
        {
            return Err(());
        }
        let mut info = BY_HANDLE_FILE_INFORMATION::default();
        // SAFETY: the borrowed handle remains valid for this synchronous call.
        unsafe { GetFileInformationByHandle(HANDLE(file.as_raw_handle()), &mut info) }
            .map_err(|_| ())?;
        if info.nNumberOfLinks != 1 {
            return Err(());
        }
        let mut text = String::new();
        file.take(super::LIMIT as u64 + 1)
            .read_to_string(&mut text)
            .map_err(|_| ())?;
        if text.len() > super::LIMIT {
            return Err(());
        }
        Ok(Some(text))
    }
}
