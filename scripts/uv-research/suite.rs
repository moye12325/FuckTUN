// Isolated harness; run.ps1 pins and extracts these product definitions without building the app.
mod config {
    use std::{
        fs,
        io::Write,
        path::{Path, PathBuf},
    };
    type Result<T> = std::result::Result<T, String>;
    include!(concat!(env!("UV_LAB_ROOT"), "/change.rs"));
}
mod uv;
use config::Change;
use std::{
    fs,
    path::{Path, PathBuf},
};
use uv::*;
const PY: &str = "[[index]]\nurl=\"https://pypi.org/simple/\"\ndefault=true\n";
const TN: &str = concat!(
    "[[index]]\r\nname = \"main\"\r\n",
    "url\t= \"https://pypi.tuna.tsinghua.edu.cn/simple/\"\r\ndefault = true",
);
const REV: u64 = 7;
const FIRST: Stamp = Stamp {
    volume: 1,
    id: 8,
    generation: 1,
};
fn clean<'a>(file: &'a Path, bytes: &'a [u8]) -> Snapshot<'a> {
    Snapshot {
        guarded: true,
        roaming: file.parent().and_then(Path::parent),
        file: Some(file),
        stamp: Some(FIRST),
        bytes: Some(bytes),
        system: Layer::Absent,
        project: Layer::Absent,
        other: Layer::Absent,
        env_keys: Some(&["SystemRoot"]),
        version: Some("0.12.8"),
    }
}
fn base() -> Snapshot<'static> {
    clean(
        Path::new(concat!(
            env!("UV_LAB_ROOT"),
            r"\synthetic\roaming\uv\uv.toml"
        )),
        PY.as_bytes(),
    )
}
fn blocked(s: Snapshot<'_>, why: Stop) {
    assert_eq!(preview(REV, s, Index::Tuna).err(), Some(why));
}
#[test]
fn reject_layers_and_incomplete_evidence() {
    let s = base();
    for x in [Layer::Present, Layer::Unknown] {
        blocked(Snapshot { system: x, ..s }, Stop::Layers);
        blocked(Snapshot { project: x, ..s }, Stop::Layers);
        blocked(Snapshot { other: x, ..s }, Stop::Layers);
    }
    for bad in [
        Snapshot { file: None, ..s },
        Snapshot {
            file: Some(Path::new(concat!(
                env!("UV_LAB_ROOT"),
                r"\synthetic\roaming\uv/uv.toml"
            ))),
            ..s
        },
        Snapshot { stamp: None, ..s },
        Snapshot { bytes: None, ..s },
        Snapshot { roaming: None, ..s },
        Snapshot {
            roaming: Some(Path::new(concat!(env!("UV_LAB_ROOT"), r"\other"))),
            ..s
        },
        Snapshot {
            stamp: Some(Stamp { id: 0, ..FIRST }),
            ..s
        },
    ] {
        blocked(bad, Stop::File);
    }
    for v in [None, Some("0.12.9"), Some("0.12.8 ")] {
        blocked(Snapshot { version: v, ..s }, Stop::Version);
    }
    blocked(
        Snapshot {
            env_keys: None,
            ..s
        },
        Stop::Environment,
    );
}
#[test]
fn no_proxy_or_env_action() {
    for key in [
        "HTTP_PROXY",
        "https_proxy",
        "ALL_PROXY",
        "NO_PROXY",
        "Proxy",
        "custom_proxy",
    ] {
        blocked(
            Snapshot {
                env_keys: Some(&[key]),
                ..base()
            },
            Stop::Proxy,
        );
    }
    for key in [
        "uv_default_index",
        "UV_CONFIG_FILE",
        "Uv_Index_Main_Password",
        "UV_FUTURE",
        "PIP_INDEX_URL",
        "PIP_CONFIG_FILE",
        "PYTHONHOME",
        "WIN_PD_OVERRIDE_APPDATA",
        "XDG_CONFIG_HOME",
        "CONDA_PREFIX",
        "virtual_env",
        "NETRC",
        "",
        " UV_INDEX",
        "A=B",
    ] {
        blocked(
            Snapshot {
                env_keys: Some(&[key]),
                ..base()
            },
            Stop::Environment,
        );
    }
}
#[test]
fn reject_non_single_or_non_literal() {
    for bad in [
        format!("{PY}{PY}"),
        format!("{PY}[pip]\n"),
        format!("{PY}explicit=true"),
        format!("{PY}#extra"),
        format!("{PY}default=true"),
        PY.replace("default=true", ""),
        PY.replace("true", "false"),
        PY.replace("pypi.org", "private.invalid"),
        PY.replace("https://", "https://sample:placeholder@"),
        PY.replace("simple/", "simple"),
        PY.replace("url=", "name=\"private\"\nurl="),
        PY.replace("url=", "url=\"${HOST}\"\nurl="),
        "index-url=\"https://pypi.org/simple/\"".into(),
        "x".repeat(1025),
    ] {
        blocked(
            Snapshot {
                bytes: Some(bad.as_bytes()),
                ..base()
            },
            Stop::Unsupported,
        );
    }
    assert_eq!(
        preview(REV, base(), Index::PyPi).err(),
        Some(Stop::Unsupported)
    );
}
fn sealed(vars: impl IntoIterator<Item = (std::ffi::OsString, std::ffi::OsString)>) -> bool {
    let root = env!("UV_LAB_ROOT");
    let mut expected = std::collections::BTreeMap::from([
        ("SYSTEMROOT", env!("SystemRoot")),
        ("PATH", env!("UV_LAB_PATH")),
        ("TEMP", root),
        ("TMP", root),
        ("TMPDIR", root),
        ("HOME", root),
        ("USERPROFILE", root),
        ("APPDATA", root),
        ("LOCALAPPDATA", root),
        ("PROGRAMDATA", root),
    ]);
    for (key, value) in vars {
        let Some(key) = key.to_str() else {
            return false;
        };
        let Some(want) = expected.remove(key.to_ascii_uppercase().as_str()) else {
            return false;
        };
        if value != want {
            return false;
        }
    }
    expected.is_empty()
}

fn checked_workspace() -> PathBuf {
    let root = Path::new(env!("UV_LAB_ROOT"));
    assert!(root.is_absolute() && sealed(std::env::vars_os()));
    assert!(std::env::current_dir().unwrap().as_os_str() == root.as_os_str());
    assert!(std::env::current_exe().unwrap().as_os_str() == root.join("suite.exe").as_os_str());
    root.to_owned()
}

// The compiler receives an explicit scratch directory, not an ambient temp path.
#[test]
fn runtime_is_sealed_before_file_io() {
    checked_workspace();
    let mut keys: Vec<_> = std::env::vars_os().collect();
    keys.push(("UV_CONFIG_FILE".into(), "synthetic".into()));
    assert!(!sealed(keys));
    let mut keys: Vec<_> = std::env::vars_os().collect();
    keys.retain(|(k, _)| k != "TEMP");
    assert!(!sealed(keys));
}

// Test-only backend. Stamps are controlled inputs, not a Windows file-ID implementation.
#[derive(Default, PartialEq)]
enum Fault {
    #[default]
    None,
    LateEdit,
    Failed,
    WrongReceipt,
    AfterEdit,
    AfterLayer,
}
struct Lab {
    root: tempfile::TempDir,
    file: PathBuf,
    stamp: Stamp,
    bytes: Vec<u8>,
    keys: &'static [&'static str],
    system: Layer,
    fault: Fault,
    writes: u32,
}
impl Lab {
    fn new(input: &str) -> Self {
        let here = checked_workspace();
        let root = tempfile::tempdir_in(here).unwrap();
        let file = root.path().join("APPDATA").join("uv").join("uv.toml");
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(&file, input).unwrap();
        fs::create_dir_all(root.path().join("APPDATA/pip")).unwrap();
        for path in ["pip.ini", "APPDATA/pip/pip.ini"] {
            fs::write(root.path().join(path), b"sentinel").unwrap();
        }
        Self {
            root,
            file,
            stamp: FIRST,
            bytes: vec![],
            keys: &[],
            system: Layer::Absent,
            fault: Fault::None,
            writes: 0,
        }
    }
    fn assert_pip_untouched(&self) {
        for path in ["pip.ini", "APPDATA/pip/pip.ini"] {
            assert!(fs::read(self.root.path().join(path)).unwrap() == b"sentinel");
        }
    }
    fn plan(&mut self, to: Index) -> Pending {
        preview(REV, self.snapshot().unwrap(), to).unwrap()
    }
    fn read(&self) -> Vec<u8> {
        fs::read(&self.file).unwrap()
    }
}
impl Backend for Lab {
    fn snapshot(&mut self) -> Result<Snapshot<'_>, Stop> {
        self.bytes = self.read();
        Ok(Snapshot {
            stamp: Some(self.stamp),
            system: self.system,
            env_keys: Some(self.keys),
            ..clean(&self.file, &self.bytes)
        })
    }
    fn replace(&mut self, c: &Change, undo: bool, expected: Stamp) -> Result<Stamp, Stop> {
        assert_eq!(expected, self.stamp);
        assert!(c.file == self.file);
        assert!(c.before.is_some());
        assert_eq!(c.label, "uv · 默认索引");
        if self.fault == Fault::Failed {
            return Err(Stop::Unconfirmed);
        }
        if self.fault == Fault::LateEdit {
            fs::write(&self.file, b"external").unwrap();
        }
        c.write(undo).map_err(|_| Stop::Unconfirmed)?;
        assert!(c.matches(undo));
        self.writes += 1;
        self.stamp.id += 1;
        self.stamp.generation += 1;
        if self.fault == Fault::AfterEdit {
            fs::write(&self.file, b"external").unwrap();
        }
        if self.fault == Fault::AfterLayer {
            self.system = Layer::Present;
        }
        Ok(if self.fault == Fault::WrongReceipt {
            expected
        } else {
            self.stamp
        })
    }
}
#[test]
fn default_backend_is_read_only() {
    struct Read;
    impl Backend for Read {
        fn snapshot(&mut self) -> Result<Snapshot<'_>, Stop> {
            Ok(base())
        }
    }
    assert_eq!(
        preview(REV, base(), Index::Tuna)
            .unwrap()
            .apply(REV, &mut Read)
            .err(),
        Some(Stop::ReadOnly)
    );
}
#[test]
fn stale_rev_identity_bytes_environment_and_layer_block_before_write() {
    for i in 0..7 {
        let mut b = Lab::new(PY);
        let p = b.plan(Index::Tuna);
        match i {
            0 => (),
            1 => b.stamp.id += 1,
            2 => b.stamp.generation += 1,
            3 => fs::write(&b.file, b"external").unwrap(),
            4 => b.keys = &["UV_CONFIG_FILE"],
            5 => b.system = Layer::Unknown,
            _ => b.keys = &["NO_PROXY"],
        }
        let old = b.read();
        assert!(p.apply(if i == 0 { REV + 1 } else { REV }, &mut b).is_err());
        assert_eq!(b.writes, 0);
        assert!(old == b.read());
    }
    let mut a = Lab::new(PY);
    let mut b = Lab::new(PY);
    assert!(a.plan(Index::Tuna).apply(REV, &mut b).is_err());
    assert_eq!(b.writes, 0);
}
#[test]
fn recheck_undo_even_if_same_contents() {
    for i in 0..7 {
        let mut b = Lab::new(PY);
        let u = b.plan(Index::Tuna).apply(REV, &mut b).unwrap();
        match i {
            0 => b.stamp.id += 1,
            1 => b.stamp.generation += 1,
            2 => fs::write(&b.file, b"external").unwrap(),
            3 => b.system = Layer::Present,
            4 => b.keys = &["UV_INDEX"],
            5 => b.keys = &["HTTP_PROXY"],
            _ => b.fault = Fault::LateEdit,
        }
        let old = b.read();
        assert!(u.revert(&mut b).is_err());
        assert_eq!(b.writes, 1);
        if i == 6 {
            assert!(b.read() == b"external")
        } else {
            assert!(old == b.read())
        }
    }
}
#[test]
fn no_receipt_on_failure_or_ambiguous_commit() {
    for fault in [
        Fault::Failed,
        Fault::LateEdit,
        Fault::AfterEdit,
        Fault::WrongReceipt,
        Fault::AfterLayer,
    ] {
        let mut b = Lab::new(PY);
        b.fault = fault;
        assert_eq!(
            b.plan(Index::Tuna).apply(REV, &mut b).err(),
            Some(Stop::Unconfirmed)
        );
        if b.fault == Fault::LateEdit || b.fault == Fault::AfterEdit {
            assert!(b.read() == b"external")
        }
    }
}
#[test]
fn switch_only_url_and_exact_undo() {
    for (input, from, to) in [
        (PY, Index::PyPi, Index::Tuna),
        (TN, Index::Tuna, Index::PyPi),
    ] {
        let mut b = Lab::new(input);
        let p = b.plan(to);
        assert_eq!(p.endpoints(), (from, to));
        let u = p.apply(REV, &mut b).unwrap();
        assert!(b.read() == input.replace(from.url(), to.url()).as_bytes());
        u.revert(&mut b).unwrap();
        assert!(b.read() == input.as_bytes());
        assert_eq!(b.writes, 2);
        b.assert_pip_untouched();
        assert_eq!(fs::read_dir(b.file.parent().unwrap()).unwrap().count(), 1);
    }
}

// Read only synthetic settings. CLI output is never forwarded, including on assertion failure.
fn settings(b: &Lab, version: bool, override_index: bool) -> String {
    use std::{
        io::Read,
        os::windows::process::CommandExt,
        process::{Command, Stdio},
        thread,
        time::{Duration, Instant},
    };
    fn capture(stream: impl Read + Send + 'static) -> thread::JoinHandle<Vec<u8>> {
        thread::spawn(move || {
            let mut buf = Vec::new();
            stream.take(65537).read_to_end(&mut buf).expect("read pipe");
            buf
        })
    }
    assert!(b.root.path().parent() == Some(checked_workspace().as_path()));
    assert!(b.file == b.root.path().join("APPDATA").join("uv").join("uv.toml"));
    let before = b.read();
    let root = b.root.path();
    let cwd = root.join("empty");
    fs::create_dir_all(&cwd).unwrap();
    let exe = Path::new(env!("UV_TEST_BINARY"));
    assert!(exe.is_absolute());
    let mut cmd = Command::new(exe);
    cmd.env_clear()
        .current_dir(&cwd)
        .creation_flags(0x08000000)
        .env("SystemRoot", env!("SystemRoot"))
        .env("PATH", env!("UV_LAB_PATH"))
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    for key in [
        "USERPROFILE",
        "HOME",
        "TEMP",
        "TMP",
        "APPDATA",
        "LOCALAPPDATA",
        "PROGRAMDATA",
        "XDG_CONFIG_HOME",
        "XDG_CACHE_HOME",
        "XDG_DATA_HOME",
        "UV_CACHE_DIR",
        "UV_PYTHON_INSTALL_DIR",
        "UV_TOOL_DIR",
    ] {
        let dir = root.join(key);
        fs::create_dir_all(&dir).unwrap();
        cmd.env(key, dir);
    }
    for (key, dir) in [
        ("APPDATA", "APPDATA"),
        ("LOCAL_APPDATA", "LOCALAPPDATA"),
        ("COMMON_APPDATA", "PROGRAMDATA"),
    ] {
        cmd.env(format!("WIN_PD_OVERRIDE_{key}"), root.join(dir));
    }
    cmd.args(["--offline", "--no-cache", "--no-python-downloads"]);
    if version {
        cmd.args(["--no-config", "--version"]);
    } else {
        cmd.arg("--config-file").arg(&b.file).args([
            "pip",
            "install",
            "--show-settings",
            "--dry-run",
            "sample",
        ]);
        if override_index {
            cmd.env("UV_DEFAULT_INDEX", Index::Tuna.url());
        }
    }
    let mut child = cmd.spawn().expect("local uv unavailable");
    let stdout = capture(child.stdout.take().unwrap());
    let stderr = capture(child.stderr.take().unwrap());
    let deadline = Instant::now() + Duration::from_secs(12);
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) if Instant::now() < deadline => thread::sleep(Duration::from_millis(10)),
            _ => {
                let _ = child.kill();
                let _ = child.wait();
                panic!("uv timeout or wait failed")
            }
        }
    };
    let output = stdout.join().unwrap();
    let errors = stderr.join().unwrap();
    assert!(
        status.success() && output.len() <= 65536 && errors.is_empty(),
        "uv CLI failure, size or warning"
    );
    assert!(b.read() == before && fs::read_dir(&cwd).unwrap().next().is_none());
    String::from_utf8(output).unwrap_or_else(|_| panic!("non-UTF8 settings"))
}
#[test]
fn real_cli_with_product_change_and_negative_controls() {
    let version = settings(&Lab::new(PY), true, false);
    let version = version.trim_end();
    assert!(
        version == "uv 0.12.8"
            || (version.starts_with("uv 0.12.8 (")
                && version.ends_with(')')
                && !version.contains(['\r', '\n']))
    );
    let check = |b: &Lab, expected: Index, default: bool| {
        b.assert_pip_untouched();
        let out = settings(b, false, false);
        b.assert_pip_untouched();
        let other = if expected == Index::Tuna {
            Index::PyPi
        } else {
            Index::Tuna
        };
        assert!(out.matches(expected.url()).count() == 1 && !out.contains(other.url()));
        let tail = out.split_once(expected.url()).unwrap().1;
        let flag = if default {
            "default: true,"
        } else {
            "default: false,"
        };
        assert!(tail.lines().take(12).any(|l| l.trim() == flag));
        assert_eq!(out.matches("default: true,").count(), usize::from(default));
    };
    for (input, from, to) in [
        (PY, Index::PyPi, Index::Tuna),
        (TN, Index::Tuna, Index::PyPi),
    ] {
        let mut b = Lab::new(input);
        check(&b, from, true);
        let u = b.plan(to).apply(REV, &mut b).unwrap();
        check(&b, to, true);
        u.revert(&mut b).unwrap();
        check(&b, from, true);
        assert!(b.read() == input.as_bytes());
    }
    let b = Lab::new(PY);
    let out = settings(&b, false, true);
    assert!(out.contains(Index::Tuna.url()) && out.contains(Index::PyPi.url()));
    check(
        &Lab::new(&PY.replace("default=true\n", "")),
        Index::PyPi,
        false,
    );
}

#[test]
fn eligibility_requires_guarded_publication() {
    let s = base();
    let blocked = Snapshot {
        guarded: false,
        ..s
    };
    assert_eq!(assess(blocked), Err(Stop::ReadOnly));
    assert_eq!(
        preview(REV, blocked, Index::Tuna).err(),
        Some(Stop::ReadOnly)
    );
    assert_eq!(assess(s), Ok((Index::PyPi, Index::Tuna)));
    assert_eq!(
        assess(Snapshot {
            bytes: Some(TN.as_bytes()),
            ..s
        }),
        Ok((Index::Tuna, Index::PyPi))
    );
    assert_eq!(
        assess(Snapshot {
            bytes: Some(b""),
            ..s
        }),
        Err(Stop::Unsupported)
    );
}
#[test]
fn competing_plans_and_restored_bytes_do_not_revive_an_old_token() {
    let mut b = Lab::new(PY);
    let first = b.plan(Index::Tuna);
    let stale = b.plan(Index::Tuna);
    let aba = b.plan(Index::Tuna);
    let u = first.apply(REV, &mut b).unwrap();
    assert_eq!(stale.apply(REV, &mut b).err(), Some(Stop::Changed));
    u.revert(&mut b).unwrap();
    assert!(b.read() == PY.as_bytes());
    assert_eq!(aba.apply(REV, &mut b).err(), Some(Stop::Changed));
    assert_eq!(b.writes, 2);
}
#[test]
fn undo_readback_mismatch_is_not_success() {
    let mut b = Lab::new(PY);
    let u = b.plan(Index::Tuna).apply(REV, &mut b).unwrap();
    b.fault = Fault::AfterEdit;
    assert_eq!(u.revert(&mut b), Err(Stop::Unconfirmed));
    assert!(b.read() == b"external");
}

// f935ea7: reject an unreadable result before publishing it, even in the lab.
#[test]
fn change_validation_preserves_the_synthetic_file() {
    let b = Lab::new(PY);
    for after in [
        "\0".to_owned(),
        "\u{feff}x".to_owned(),
        "x".repeat(4_194_305),
    ] {
        let change = Change {
            file: b.file.clone(),
            before: Some(PY.into()),
            after,
            label: "synthetic".into(),
        };
        assert!(change.validate().is_err());
        assert!(change.write(false).is_err());
        assert!(b.read() == PY.as_bytes());
    }
}
