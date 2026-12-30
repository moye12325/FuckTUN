use std::{ffi::OsString, os::windows::ffi::OsStringExt, path::PathBuf};
use windows::{
    core::{Result, HRESULT},
    Win32::{
        Foundation::{ERROR_CANCELLED, HWND},
        System::Com::*,
        UI::Shell::*,
    },
};

pub(crate) fn select(owner: usize, folder: bool) -> Result<Option<PathBuf>> {
    // SAFETY: initialize and balance COM on this worker. All shell objects
    // are dropped on this thread before uninitializing, including on cancel.
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()?;
        let result = (|| {
            let dialog: IFileOpenDialog =
                CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)?;
            let mode = if folder {
                FOS_PICKFOLDERS
            } else {
                FOS_FILEMUSTEXIST
            };
            dialog.SetOptions(
                dialog.GetOptions()?
                    | mode
                    | FOS_FORCEFILESYSTEM
                    | FOS_NOCHANGEDIR
                    | FOS_DONTADDTORECENT
                    | FOS_PATHMUSTEXIST
                    | FOS_NODEREFERENCELINKS,
            )?;
            if let Err(error) = dialog.Show(Some(HWND(owner as _))) {
                if error.code() == HRESULT::from_win32(ERROR_CANCELLED.0) {
                    return Ok(None);
                }
                return Err(error);
            }
            let ptr = dialog.GetResult()?.GetDisplayName(SIGDN_FILESYSPATH)?;
            let path = OsString::from_wide(ptr.as_wide());
            CoTaskMemFree(Some(ptr.0.cast()));
            Ok(Some(PathBuf::from(path)))
        })();
        CoUninitialize();
        result
    }
}
