use super::*;
use crate::sources::{MIRROR, NPM};
use serde_json::json;

const APP: &str = "@anthropic-ai/claude-code";
const PLATFORM: &str = "@anthropic-ai/claude-code-win32-x64";
const BEFORE: &str = "2.1.357";
const AFTER: &str = "2.1.358";
const LIMIT: Duration = Duration::from_secs(120);

fn install(path: &Path, version: &str) {
    let root = path.join("node_modules");
    for name in [APP, PLATFORM] {
        let dir = root.join(name);
        fs::create_dir_all(&dir).unwrap();
        let mut manifest = json!({"name":name,"version":version});
        if name == APP {
            manifest["optionalDependencies"] = json!({(PLATFORM):version});
        } else {
            fs::write(dir.join("claude.exe"), b"not executable").unwrap();
        }
        fs::write(dir.join("package.json"), manifest.to_string()).unwrap();
    }
    let lock = json!({"packages":{
        (format!("node_modules/{APP}")):{"version":version,"integrity":"sha512-main"},
        (format!("node_modules/{PLATFORM}")):{"version":version,"integrity":"sha512-platform",
          "resolved":"https://other.invalid/private"}
    }});
    fs::write(path.join("package-lock.json"), lock.to_string()).unwrap();
    fs::write(root.join(".package-lock.json"), lock.to_string()).unwrap();
}

#[test]
fn neither_lock_nor_main_placeholder_proves_a_working_platform_package() {
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path();
    let root = path.join("node_modules");
    let app = root.join(APP);
    let native = root.join(PLATFORM);
    fs::create_dir_all(app.join("bin")).unwrap();
    fs::write(app.join("bin/claude.exe"), b"placeholder").unwrap();
    install(path, AFTER);
    assert!(check_tree(path, AFTER).is_ok());
    assert!(check_tree(path, BEFORE).is_err());
    for file in [
        app.join("package.json"),
        native.join("package.json"),
        native.join("claude.exe"),
        root.join(".package-lock.json"),
    ] {
        fs::remove_file(&file).unwrap();
        assert!(check_tree(path, AFTER).is_err(), "missing {file:?}");
        install(path, AFTER);
    }
    fs::write(native.join("claude.exe"), []).unwrap();
    assert!(check_tree(path, AFTER).is_err());
    for (file, value) in [
        (
            app.join("package.json"),
            json!({"name":APP,"version":AFTER}),
        ),
        (
            app.join("package.json"),
            json!({"name":APP,"version":AFTER,"optionalDependencies":{(PLATFORM):BEFORE}}),
        ),
        (
            app.join("package.json"),
            json!({"name":"wrong","version":AFTER,"optionalDependencies":{(PLATFORM):AFTER}}),
        ),
        (
            native.join("package.json"),
            json!({"name":APP,"version":AFTER}),
        ),
        (
            native.join("package.json"),
            json!({"name":PLATFORM,"version":BEFORE}),
        ),
    ] {
        install(path, AFTER);
        fs::write(file, value.to_string()).unwrap();
        assert!(check_tree(path, AFTER).is_err(), "{value}");
    }
    let hidden = root.join(".package-lock.json");
    for entry in [
        json!(null),
        json!({"version":BEFORE,"integrity":"sha512-old"}),
        json!({"version":AFTER}),
    ] {
        install(path, AFTER);
        let mut lock: serde_json::Value =
            serde_json::from_slice(&fs::read(&hidden).unwrap()).unwrap();
        let packages = lock["packages"].as_object_mut().unwrap();
        let key = format!("node_modules/{PLATFORM}");
        packages.remove(&key);
        if !entry.is_null() {
            packages.insert(key, entry);
        }
        fs::write(&hidden, lock.to_string()).unwrap();
        assert!(check_tree(path, AFTER).is_err());
    }
}

fn fixture<'a>(path: &'a Path, registry: &'a str, proxy: &'a str) -> Npm<'a> {
    let cli = path.join("node_modules/npm/bin/npm-cli.js");
    fs::create_dir_all(cli.parent().unwrap()).unwrap();
    fs::write(cli, []).unwrap();
    let project = path.join("project");
    fs::create_dir(&project).unwrap();
    Npm {
        version: "10.9.8",
        node: path.join("node.exe"),
        path: project,
        registry,
        proxy,
    }
}

#[test]
fn exact_in_place_upgrade_with_independent_caches_and_timings() {
    for (registry, port, proxy) in [
        (NPM, None, ""),
        (MIRROR, Some(8888), "http://127.0.0.1:8888"),
    ] {
        let temp = tempfile::tempdir().unwrap();
        let npm = fixture(temp.path(), registry, proxy);
        let path = &npm.path;
        let mut calls = 0;
        let sample = run(&npm, port, LIMIT, |cmd, _, limit, _| {
            calls += 1;
            let version = if calls == 1 { BEFORE } else { AFTER };
            assert_eq!(cmd.get_current_dir(), Some(path.as_path()));
            assert_eq!(cmd.get_program(), npm.node);
            assert_eq!(limit, LIMIT);
            let args: Vec<_> = cmd.get_args().map(|s| s.to_str().unwrap()).collect();
            for arg in [
                "install",
                "--ignore-scripts",
                "--include=optional",
                "--bin-links=false",
                "--save-exact",
                "--package-lock=true",
                "--global=false",
                &format!("--registry={registry}"),
                &format!("{APP}@{version}"),
            ] {
                assert!(args.contains(&arg), "{arg}");
            }
            let env = |key: &str| {
                cmd.get_envs()
                    .find(|(k, _)| k.eq_ignore_ascii_case(key))
                    .and_then(|(_, v)| v)
            };
            assert_eq!(env("HOME"), Some(path.as_os_str()));
            assert_eq!(env("FT_REGISTRY").unwrap(), registry);
            assert_eq!(env("FT_PROXY").unwrap(), proxy);
            assert_eq!(env("FT_NPM_VERSION").unwrap(), "10.9.8");
            assert_eq!(
                fs::read(path.join("registry-guard.cjs")).unwrap(),
                include_bytes!("../registry-guard.cjs")
            );
            if port.is_some() {
                for key in [
                    "HTTP_PROXY",
                    "HTTPS_PROXY",
                    "npm_config_proxy",
                    "npm_config_https_proxy",
                ] {
                    assert_eq!(env(key).unwrap(), proxy);
                }
            } else {
                assert_eq!(env("NO_PROXY").unwrap(), "*");
                assert!(env("npm_config_proxy").is_none());
            }
            let cache = Path::new(env("npm_config_cache").unwrap());
            assert!(cache.starts_with(path) && cache.read_dir().unwrap().next().is_none());
            fs::write(cache.join("marker"), []).unwrap();
            if calls == 2 {
                assert!(path.join("package-lock.json").is_file());
                check_tree(path, BEFORE).unwrap();
            }
            install(path, version);
            Ok(if calls == 1 { 500 } else { 23 })
        })
        .unwrap();
        assert_eq!(calls, 2);
        let result = serde_json::to_value(sample).unwrap();
        assert_eq!(
            result["start"].as_str().unwrap().len(),
            format!("{BEFORE} · ").len() + 64
        );
        assert!(result["start"].as_str().unwrap().starts_with("2.1.357 · "));
        assert_eq!(result["commit"], check_tree(path, AFTER).unwrap());
        assert_eq!(result["ms"], 23);
        assert_eq!(result["setup_ms"], 500);
        assert_eq!(result["port"], json!(port));
        assert_eq!(result["verified"], false);
        assert_eq!(result["npm"], "10.9.8");
        assert!(!result.to_string().contains("private"));
    }
}

#[test]
fn failures_are_scoped_redacted_and_do_not_fall_through() {
    for (fail_at, stage) in [(1, "准备"), (2, "升级")] {
        for reason in ["已取消", "测速超时", "损坏"] {
            let temp = tempfile::tempdir().unwrap();
            let npm = fixture(temp.path(), NPM, "");
            let mut calls = 0;
            let error = run(&npm, None, LIMIT, |_, _, _, _| {
                calls += 1;
                if calls == fail_at && reason != "损坏" {
                    return Err(reason.into());
                }
                install(&npm.path, if calls == 1 { BEFORE } else { AFTER });
                if calls == fail_at {
                    fs::write(
                        npm.path
                            .join("node_modules")
                            .join(PLATFORM)
                            .join("package.json"),
                        "https://private.invalid/secret",
                    )
                    .unwrap();
                }
                Ok(1)
            })
            .unwrap_err();
            assert_eq!(calls, fail_at);
            assert!(error.starts_with(stage), "{error}");
            assert!(
                !error.contains("private") && !error.contains("secret") && !error.contains("\\")
            );
            if reason != "损坏" {
                assert!(error.contains(reason));
            }
        }
    }
}

#[test]
fn rejects_missing_project_lock_and_preexisting_cache_before_upgrade() {
    for damaged_lock in [true, false] {
        let temp = tempfile::tempdir().unwrap();
        let npm = fixture(temp.path(), NPM, "");
        let error = run(&npm, None, LIMIT, |_, _, _, _| {
            assert!(
                !npm.path.join("node_modules").exists(),
                "should not start upgrade"
            );
            install(&npm.path, BEFORE);
            if damaged_lock {
                fs::remove_file(npm.path.join("package-lock.json")).unwrap();
            } else {
                fs::create_dir(npm.path.join(format!("cache-{AFTER}"))).unwrap();
            }
            Ok(10)
        })
        .unwrap_err();
        assert!(error.starts_with(if damaged_lock { "准备" } else { "升级" }));
    }
}

#[test]
fn cold_install_uses_unpinned_package_and_no_project_lock() {
    let temp = tempfile::tempdir().unwrap();
    let npm = fixture(temp.path(), NPM, "");
    let sample = npm
        .cold(APP, None, LIMIT, |cmd, _, _, _| {
            assert_eq!(cmd.get_args().last().unwrap(), APP);
            assert!(!cmd.get_args().any(|s| s == "--save-exact"));
            let args: Vec<_> = cmd.get_args().collect();
            for flag in [
                "--workspaces=false",
                "--global=false",
                "--prefix",
                "--require",
                "--no-global-search-paths",
            ] {
                assert!(args.iter().any(|s| *s == flag), "{flag}");
            }
            assert!(args
                .windows(2)
                .any(|p| p[0] == "--prefix" && p[1] == npm.path));
            install(&npm.path, "1.0.0");
            fs::remove_file(npm.path.join("package-lock.json")).unwrap();
            Ok(10)
        })
        .unwrap();
    let lock = fs::read(npm.path.join("node_modules/.package-lock.json")).unwrap();
    let digest = npm_identity(&lock, APP, "1.0.0").unwrap();
    assert_eq!(
        serde_json::to_value(sample).unwrap(),
        json!({
            "npm":"10.9.8", "ms":10, "bytes":0, "port":null, "verified":false, "commit":format!("1.0.0 · {digest}")
        })
    );
}

#[test]
fn a_late_success_is_still_a_timeout() {
    let temp = tempfile::tempdir().unwrap();
    let npm = fixture(temp.path(), NPM, "");
    let error = run(&npm, None, LIMIT, |_, _, _, _| {
        install(&npm.path, BEFORE);
        Ok(120_001)
    })
    .unwrap_err();
    assert_eq!(error, "准备阶段：测速超时");
}

#[test]
fn cold_claude_requires_actual_platform_payload_and_lock_entry() {
    for missing in ["claude.exe", "entry", "declaration", "wrong name"] {
        let temp = tempfile::tempdir().unwrap();
        let npm = fixture(temp.path(), NPM, "");
        let result = npm.cold(APP, None, LIMIT, |_, _, _, _| {
            install(&npm.path, "1.0.0");
            let root = npm.path.join("node_modules");
            match missing {
                "claude.exe" => fs::remove_file(root.join(PLATFORM).join(missing)).unwrap(),
                "entry" => fs::write(
                    root.join(".package-lock.json"),
                    json!({"packages":{
                       (format!("node_modules/{APP}")):{"version":"1.0.0","integrity":"sha512-main"}
                    }})
                    .to_string(),
                )
                .unwrap(),
                "declaration" => fs::write(
                    root.join(APP).join("package.json"),
                    json!({"name":APP,"version":"1.0.0"}).to_string(),
                )
                .unwrap(),
                _ => fs::write(
                    root.join(PLATFORM).join("package.json"),
                    json!({"name":APP,"version":"1.0.0"}).to_string(),
                )
                .unwrap(),
            }
            Ok(14)
        });
        assert!(result.is_err(), "{missing}");
    }
}

#[test]
fn npm_requires_evidence_from_both_stages() {
    for (old, new, expected) in [
        ("1", "1", true),
        ("1", "", false),
        ("", "1", false),
        ("1", "11", false),
    ] {
        let temp = tempfile::tempdir().unwrap();
        let npm = fixture(temp.path(), NPM, "http://127.0.0.1:7897");
        let mut prep = true;
        let sample = run(&npm, Some(7897), LIMIT, |_, _, _, _| {
            let (version, marker) = if prep { (BEFORE, old) } else { (AFTER, new) };
            prep = false;
            install(&npm.path, version);
            if !marker.is_empty() {
                fs::write(npm.path.join(format!("cache-{version}/ft-peer")), marker).unwrap();
            }
            Ok(10)
        })
        .unwrap();
        assert_eq!(sample.verified, expected);
    }
}
