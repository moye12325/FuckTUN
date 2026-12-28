use super::*;
use std::{fs, path::Path};

fn snapshot(home: &Path, text: Option<&str>) -> Source {
    Source {
        rows: vec![],
        error: String::new(),
        path: home.join(".condarc"),
        base: text.map(str::to_owned),
    }
}
fn check(rows: [Entry; 2], endpoint: Option<&str>, review: bool) -> Entry {
    assert_eq!(rows.each_ref().map(|r| r.tool), ["mamba", "micromamba"]);
    assert!(!serde_json::to_string(&rows).unwrap().contains("SENSITIVE"));
    for row in &rows {
        assert!(!row.switchable && !row.bypass);
        assert_eq!(row.purpose, "2.x · 渠道候选");
        assert_eq!((row.endpoint, row.review), (endpoint, review));
        assert_eq!(
            (row.layer, row.route, row.note),
            (rows[0].layer, rows[0].route, rows[0].note)
        );
    }
    let [first, _] = rows;
    first
}

#[test]
fn absent_is_not_a_default_and_shared_uses_only_the_snapshot() {
    let h = tempfile::tempdir().unwrap();
    let home = h.path();
    let env = Vars::new();
    let read = |text: Option<&str>| inspect(&snapshot(home, text), &env, Some(home), None);
    assert_eq!(check(read(None), None, false).layer, "未发现用户声明");
    fs::write(home.join(".condarc"), "channels: [SENSITIVE]").unwrap();
    let row = check(
        read(Some(&format!("channels:\n  - {MAIN}\n"))),
        Some(MAIN),
        false,
    );
    assert_eq!(row.layer, "共享 .condarc");
    assert!(row.note.contains("Conda"));
    assert_eq!(check(read(None), None, false).layer, "未发现用户声明");
}

#[test]
fn independent_and_shared_lists_are_not_overrides() {
    let h = tempfile::tempdir().unwrap();
    let home = h.path();
    let m = home.join(".mambarc");
    let text = format!("channels: ['{}']", MAIN_MIRROR.trim_end_matches('/'));
    fs::write(&m, &text).unwrap();
    let env = Vars::new();
    let read = |text: Option<&str>| {
        inspect(
            &snapshot(home, text),
            &env,
            Some(home),
            Some(&home.join(".config")),
        )
    };
    assert_eq!(
        check(read(None), Some(MAIN_MIRROR), false).layer,
        "独立 .mambarc"
    );
    for shared in [
        &text,
        &format!("channels: [{MAIN}]"),
        "channels: [SENSITIVE]",
    ] {
        assert_eq!(check(read(Some(shared)), None, true).layer, "多份配置");
    }
    assert_eq!(fs::read_to_string(m).unwrap(), text);
}

#[test]
fn aliases_credentials_yaml_and_private_targets_do_not_escape() {
    let h = tempfile::tempdir().unwrap();
    let home = h.path();
    let shared = format!("channels: [{MAIN}]");
    for bad in [
        "channels: [defaults]",
        "channels: [conda-forge]",
        "channels: []",
        "channels: [",
        "channels: [https://SENSITIVE@repo.anaconda.com/pkgs/main/]",
        "channels: [https://repo.anaconda.com.SENSITIVE/pkgs/main/]",
        "channels: [https://repo.anaconda.com:443/pkgs/main/]",
        "channels: ['${SENSITIVE}']",
        &format!("channels: [{MAIN}?SENSITIVE]"),
        &format!("channels: [{MAIN}, SENSITIVE]"),
        &format!("channels: [{MAIN}, {MAIN_MIRROR}]"),
        &format!("{shared}\nchannel_alias: SENSITIVE"),
        &format!("{shared}\ncustom_channels: {{}}"),
        &format!("{shared}\nssl_verify: false"),
        &format!("{shared}\nchannels: [SENSITIVE]"),
        &format!("{shared}\n---\n{shared}"),
        &format!("channels: [&SENSITIVE {MAIN}]"),
        &format!("{shared} #!final"),
    ] {
        check(
            inspect(&snapshot(home, Some(bad)), &Vars::new(), Some(home), None),
            None,
            true,
        );
    }
    let m = home.join(".mambarc");
    for bad in [b"channels: [SENSITIVE]".as_slice(), b"\xff", b"\0"] {
        fs::write(&m, bad).unwrap();
        for shared in [None, Some(shared.as_str())] {
            check(
                inspect(&snapshot(home, shared), &Vars::new(), Some(home), None),
                None,
                true,
            );
        }
    }
}

#[test]
fn proxy_evidence_does_not_decide_the_route() {
    let h = tempfile::tempdir().unwrap();
    let home = h.path();
    let url = "https://conda.anaconda.org/conda-forge/";
    let text = format!("channels: [{url}]");
    let read =
        |text: &str, vars: &Vars| inspect(&snapshot(home, Some(text)), vars, Some(home), None);
    for key in ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY"] {
        let env = Vars::from([(key.into(), "SENSITIVE".into())]);
        let row = check(read(&text, &env), Some(url), false);
        assert!(row.route.unwrap().contains("代理环境"));
    }
    let protected = format!("{text}\nproxy_servers:\n  https: https://SENSITIVE");
    let row = check(read(&protected, &Vars::new()), None, true);
    assert!(row.route.unwrap().contains("代理声明"));
    let vars = Vars::from([("HTTPS_PROXY".into(), "SENSITIVE".into())]);
    let both = check(read(&protected, &vars), None, true);
    assert!(both.route.unwrap().contains("文件和进程环境"));
}

#[test]
fn prefix_and_config_variables_are_presence_only() {
    let h = tempfile::tempdir().unwrap();
    let home = h.path();
    let c = snapshot(home, Some(&format!("channels: [{MAIN}]")));
    for (key, hint) in [
        ("CONDA_PREFIX", "活动环境"),
        ("CONDA_DEFAULT_ENV", "活动环境"),
        ("MAMBA_TARGET_PREFIX", "目标环境"),
        ("MAMBA_ROOT_PREFIX", "根目录"),
        ("MAMBARC", "重定向"),
        ("CONDARC", "重定向"),
        ("MAMBA_NO_RC", "覆盖"),
        ("CONDA_CHANNELS", "覆盖"),
        ("MAMBA_CHANNEL_ALIAS", "覆盖"),
        ("MAMBA_PROXY_SERVERS", "代理"),
        ("CONDA_PROXY_SERVERS", "代理"),
    ] {
        assert!(relevant(key), "{key}");
        let vars = Vars::from([(key.into(), "SENSITIVE".into())]);
        let row = check(inspect(&c, &vars, Some(home), None), None, true);
        assert!(row.note.contains(hint), "{key}");
    }
    assert!(!relevant("UNRELATED"));
}

#[test]
fn unsafe_or_incomplete_snapshots_do_not_fall_back() {
    let h = tempfile::tempdir().unwrap();
    let home = h.path();
    fs::write(home.join(".mambarc"), format!("channels: [{MAIN}]")).unwrap();
    let mut c = snapshot(home, None);
    let env = Vars::new();
    for dir in [
        None,
        Some(Path::new("relative")),
        Some(Path::new(r"\\SENSITIVE\share")),
        Some(Path::new(r"C:\SENSITIVE\..\home")),
    ] {
        let wrong = snapshot(dir.unwrap_or(home), None);
        check(inspect(&wrong, &env, dir, None), None, true);
    }
    check(
        inspect(&c, &env, Some(home), Some(Path::new(r"\\SENSITIVE\share"))),
        None,
        true,
    );
    c.error = "SENSITIVE".into();
    check(inspect(&c, &env, Some(home), None), None, true);
    c.error.clear();
    c.path = home.join("SENSITIVE");
    check(inspect(&c, &env, Some(home), None), None, true);
}

#[test]
fn other_rc_files_and_fragments_block_single_source_inference() {
    for path in [
        ".conda/condarc",
        ".config/conda/condarc.d",
        ".config/mamba/.mambarc",
        ".mamba/mambarc",
        ".mamba/mambarc.d",
        "AppData/Roaming/mamba/.mambarc",
        ".mambarc",
    ] {
        let h = tempfile::tempdir().unwrap();
        let home = h.path();
        fs::create_dir_all(home.join(path)).unwrap();
        let c = snapshot(home, Some(&format!("channels: [{MAIN}]")));
        check(inspect(&c, &Vars::new(), Some(home), None), None, true);
    }
}

#[test]
fn junction_in_profile_or_nested_config_is_not_followed() {
    let h = tempfile::tempdir().unwrap();
    let home = h.path();
    let target = home.join("SENSITIVE");
    fs::create_dir_all(target.join("profile")).unwrap();
    let link = home.join(".config");
    let status = std::process::Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", "New-Item -ItemType Junction -Path $env:LINK -Target $env:TARGET -ErrorAction Stop | Out-Null"])
        .env("LINK", &link).env("TARGET", &target).status().unwrap();
    assert!(status.success());
    for root in [home, &link.join("profile")] {
        let c = snapshot(root, Some(&format!("channels: [{MAIN}]")));
        check(inspect(&c, &Vars::new(), Some(root), None), None, true);
    }
}

#[test]
fn ambiguous_names_and_oversized_files_are_protected() {
    let h = tempfile::tempdir().unwrap();
    let home = h.path();
    fs::create_dir(home.join("profile")).unwrap();
    let text = format!("channels: [{MAIN}]");
    for name in ["profile.", "profile ", "profile:stream"] {
        let alias = home.join(name);
        let c = snapshot(&alias, Some(&text));
        check(inspect(&c, &Vars::new(), Some(&alias), None), None, true);
    }
    let large = format!("{text}\n#{}", " ".repeat(256 * 1024));
    check(
        inspect(
            &snapshot(home, Some(&large)),
            &Vars::new(),
            Some(home),
            None,
        ),
        None,
        true,
    );
    fs::write(home.join(".mambarc"), large).unwrap();
    check(
        inspect(&snapshot(home, None), &Vars::new(), Some(home), None),
        None,
        true,
    );
}

#[test]
fn private_rescan_replaces_public_labels_and_marks_review() {
    let h = tempfile::tempdir().unwrap();
    let home = h.path();
    let m = home.join(".mambarc");
    let read = || inspect(&snapshot(home, None), &Vars::new(), Some(home), None);
    fs::write(&m, format!("channels: [{MAIN}]")).unwrap();
    assert_eq!(check(read(), Some(MAIN), false).layer, "独立 .mambarc");
    fs::write(&m, "channels: [https://SENSITIVE.invalid/]").unwrap();
    assert_eq!(check(read(), None, true).layer, ".mambarc 待核对");
    let c = snapshot(home, Some("channels: [defaults]"));
    assert_eq!(
        check(inspect(&c, &Vars::new(), Some(home), None), None, true).layer,
        "多份配置"
    );
    fs::write(&m, "").unwrap();
    assert_eq!(
        check(inspect(&c, &Vars::new(), Some(home), None), None, true).layer,
        ".condarc 待核对"
    );
}
