use super::*;
use serde_json::json;
use std::fs;

fn fixture() -> (tempfile::TempDir, PathBuf, PathBuf) {
    let dir = tempfile::tempdir().unwrap();
    let home = dir.path().join("fake-home");
    let root = dir.path().join("private-project");
    fs::create_dir(&home).unwrap();
    fs::create_dir(&root).unwrap();
    fs::write(
        home.join(".npmrc"),
        "registry=https://registry.npmjs.org/\r\nhttps-proxy=http://127.0.0.1:7890\r\n",
    )
    .unwrap();
    fs::write(
        root.join("package.json"),
        r#"{"scripts":{"install":"never-run"}}"#,
    )
    .unwrap();
    (dir, home, root)
}

#[test]
fn two_projects_share_only_user_declarations() {
    let (dir, home, a) = fixture();
    let b = dir.path().join("b");
    fs::create_dir(&b).unwrap();
    fs::write(b.join("package.json"), "{}").unwrap();
    let text =
        "; example\nregistry=https://registry.npmmirror.com\nnoproxy=localhost,.example.org\n";
    fs::write(a.join(".npmrc"), text).unwrap();
    let scan = |root: &Path| {
        serde_json::to_value(inspect(root, Some(&home), Environment::default()).unwrap()).unwrap()
    };
    let report = scan(&a);
    assert_eq!(
        report,
        json!({
          "project":{"status":"ok","registry":"mirror","proxy":false,"httpsProxy":false,"bypass":true},
          "user":{"status":"ok","registry":"official","proxy":false,"httpsProxy":true,"bypass":false},
          "environment":{"overrideConfig":false,"redirected":false,"route":false}
        })
    );
    assert_eq!(scan(&b)["project"]["registry"], "none");
    assert!(!b.join(".npmrc").exists());
    assert_eq!(fs::read_to_string(a.join(".npmrc")).unwrap(), text);
}
#[test]
fn private_and_ambiguous_inputs_yield_no_partial_values() {
    for extra in [
        "@team:registry=https://private.invalid/",
        "//private.invalid/:_authToken=CANARY",
        "proxy=http://secret@private.invalid",
        "registry=${SECRET}",
        "proxy=",
        "[private]",
        "registry=https://registry.npmjs.org/",
        "registry=https://private.invalid/",
        "# comment\rproxy=false",
        "noproxy=*",
    ] {
        let layer = parse(&format!("registry=https://registry.npmjs.org/\n{extra}"));
        assert_eq!(
            serde_json::to_value(layer).unwrap(),
            json!({"status":"protected","registry":"none","proxy":false,"httpsProxy":false,"bypass":false})
        );
    }
}
#[test]
fn environment_is_keys_only_and_redirect_skips_home() {
    let (_dir, home, a) = fixture();
    let env = Environment::from_keys([
        "npm_CONFIG_UserConfig",
        "NPM_CONFIG_REGISTRY",
        "httpS_Proxy",
        "CANARY",
    ]);
    let data = serde_json::to_value(inspect(&a, Some(&home), env).unwrap()).unwrap();
    assert_eq!(
        data["environment"],
        json!({"overrideConfig":true,"route":true,"redirected":true})
    );
    assert_eq!(data["user"]["status"], "redirected");
    assert!(!serde_json::to_string(&data).unwrap().contains("CANARY"));
}
#[test]
fn only_bounded_independent_projects_and_regular_files() {
    let (dir, home, root) = fixture();
    let read = |p: &Path| inspect(p, Some(&home), Environment::default());
    for p in [
        Path::new(r"\\host\share\project"),
        Path::new(r"\\?\C:\project"),
        Path::new(r"C:\"),
        Path::new(r"relative"),
        &root.join("..\\private-project"),
        &home,
    ] {
        assert!(read(p).is_err());
    }
    let rc = root.join(".npmrc");
    for bytes in [vec![b' '; LIMIT + 1], vec![0xff]] {
        fs::write(&rc, bytes).unwrap();
        assert_eq!(read(&root).unwrap().project.status, Status::Unreadable);
    }
    fs::remove_file(&rc).unwrap();
    fs::hard_link(home.join(".npmrc"), &rc).unwrap();
    assert_eq!(read(&root).unwrap().project.status, Status::Unreadable);
    let link = dir.path().join("junction");
    assert!(std::process::Command::new("cmd.exe")
        .args(["/d", "/c", "mklink", "/J"])
        .arg(&link)
        .arg(&root)
        .output()
        .unwrap()
        .status
        .success());
    assert!(read(&link).is_err());
    for manifest in ["[]", "{", r#"{"workspaces":["packages/*"]}"#] {
        fs::write(root.join("package.json"), manifest).unwrap();
        assert!(read(&root).is_err());
    }
}
#[test]
fn home_priority_and_same_root_do_not_double_count_user_file() {
    let (_dir, home, root) = fixture();
    assert_eq!(
        npm_home(Some(home.clone()), Some(root.clone())),
        Some(home.clone())
    );
    assert_eq!(
        npm_home(Some(PathBuf::new()), Some(root.clone())),
        Some(root.clone())
    );
    assert!(inspect(&root, Some(&root), Environment::default()).is_err());
    let env = Environment::from_keys(["HTTPS_PROXY"]);
    assert!(env.route && !env.override_config && !env.redirected);
}
