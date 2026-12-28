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

fn checkout(root: &Path, config: &str) {
    let dot = root.join(".git");
    fs::create_dir_all(&dot).unwrap();
    fs::write(dot.join("HEAD"), "ref: refs/heads/private-branch\n").unwrap();
    fs::write(dot.join("config"), config).unwrap();
}
const ORIGIN:&str="[core]\n repositoryformatversion = 0\n bare = false\n[remote \"origin\"]\n url = https://github.com/team/CANARY.git\n fetch = +refs/heads/*:refs/remotes/origin/*\n";
#[test]
fn ordinary_git_layers_do_not_leak_or_write() {
    let (_dir, home, root) = fixture();
    let config = format!("{ORIGIN}[http \"https://github.com/\"]\n proxy =\n");
    checkout(&root, &config);
    fs::write(home.join(".gitconfig"),"[user]\n name=CANARY\n[http]\n proxy=http://127.0.0.1:7890\n[http \"https://gitlab.com/\"]\n proxy=\n").unwrap();
    let scan = || {
        serde_json::to_value(inspect(&root, Some(&home), Environment::default()).unwrap()).unwrap()
    };
    let report = scan();
    assert_eq!(
        report["git"],
        json!({"origin":"github","project":{"general":"none","github":"empty","gitlab":"none"},"user":{"general":"local","github":"none","gitlab":"empty"},"environment":false})
    );
    assert_eq!(report["user"]["registry"], "official");
    for private in [
        "CANARY",
        "private-branch",
        "team",
        "127.0.0.1",
        "7890",
        "private-project",
    ] {
        assert!(!report.to_string().contains(private));
    }
    assert_eq!(
        fs::read_to_string(root.join(".git/config")).unwrap(),
        config
    );
    fs::remove_file(root.join("package.json")).unwrap();
    assert_eq!(scan()["npmUnavailable"], true);
    checkout(
        &root,
        &ORIGIN.replace("https://github.com/", "git@gitlab.com:"),
    );
    let report = scan();
    assert_eq!(report["git"]["origin"], "ssh");
    assert_eq!(report["git"]["user"]["general"], "unknown");
    checkout(&root, &ORIGIN.replace("github.com", "gitlab.com"));
    assert_eq!(scan()["git"]["origin"], "gitlab");
}
#[test]
fn unsafe_git_inputs_do_not_partially_classify_or_follow_links() {
    let (_dir, home, root) = fixture();
    let scan = |env| serde_json::to_value(inspect(&root, Some(&home), env).unwrap()).unwrap();
    for config in [
        ORIGIN.replace("github.com", "CANARY@github.com"),
        ORIGIN.replace("github.com", "github.com.private.invalid"),
        ORIGIN.replace("false", "true"),
        ORIGIN.replace("team", "../team"),
        ORIGIN.replace("team", "team?key"),
        format!("{ORIGIN} proxy =\n"),
        format!("{ORIGIN}[includeIf \"gitdir:~/\"]\n path=CANARY"),
        format!("{ORIGIN}[url \"CANARY\"]\n insteadOf=https://github.com/"),
        format!("{ORIGIN}[http]\n proxy=\n proxy=http://127.0.0.1:1"),
        format!("{ORIGIN}[http]\n proxy=http://CANARY"),
        format!("{ORIGIN}[extensions]\n worktreeConfig=true"),
        format!("{ORIGIN}url=https://gitlab.com/another/repo"),
        format!("{ORIGIN}[http \"https://github.com/team\"]\n proxy="),
    ] {
        checkout(&root, &config);
        let report = scan(Environment::default());
        assert_eq!(report["git"]["origin"], "unknown");
        assert!(!report.to_string().contains("CANARY"));
    }
    checkout(&root, ORIGIN);
    for key in [
        "Git_CONFIG_GLOBAL",
        "GIT_WORK_TREE",
        "XDG_CONFIG_HOME",
        "HTTPS_PROXY",
    ] {
        let r = scan(Environment::from_keys([key]));
        assert_eq!(r["git"]["environment"], true);
    }
    fs::write(home.join(".gitconfig"), "[include]\n path=CANARY").unwrap();
    assert_eq!(
        scan(Environment::default())["git"]["user"]["github"],
        "unknown"
    );
    fs::hard_link(root.join(".git/config"), home.join("linked")).unwrap();
    assert!(scan(Environment::default())["git"].is_null());
}
#[test]
fn gitfile_and_unbounded_metadata_are_not_followed() {
    let (_dir, home, root) = fixture();
    let scan = || {
        serde_json::to_value(inspect(&root, Some(&home), Environment::default()).unwrap()).unwrap()
    };
    fs::write(root.join(".git"), "gitdir: ../private").unwrap();
    assert!(scan()["git"].is_null());
    fs::remove_file(root.join(".git")).unwrap();
    checkout(&root, ORIGIN);
    fs::write(root.join(".git/HEAD"), vec![b' '; LIMIT + 1]).unwrap();
    assert!(scan()["git"].is_null());
}
