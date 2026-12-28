use super::*;
const A: &str = "http://127.0.0.1:1";
const B: &str = "http://127.0.0.1:65535";
const OFFICIAL: &str = "https://registry.npmjs.org/";
const MIRROR: &str = "https://registry.npmmirror.com/";
const LIST: &str = "registry.npmjs.org,registry.npmmirror.com";

#[test]
#[ignore = "requires verified CLI installation; synthetic snapshots only"]
fn git_cli_missing_and_empty() {
    assert_eq!(git(None, None, None), Ok([Some(true); 2]));
    assert_eq!(git(Some(""), None, None), Ok([Some(true); 2]));
    assert_eq!(git(None, Some(""), None), Ok([Some(true); 2]));
}

#[test]
#[ignore = "requires verified CLI installation; synthetic snapshots only"]
fn git_cli_site_precedence_and_fallback() {
    assert_eq!(git(Some(A), Some(B), None), Ok([Some(true); 2]));
    assert_eq!(git(Some(B), None, Some("")), Ok([Some(true); 2]));
    assert_eq!(git(None, Some(A), Some(B)), Ok([Some(true); 2]));
}

#[test]
#[ignore = "requires verified CLI installation; synthetic snapshots only"]
fn npm_cli_defaults_and_each_proxy_alone() {
    assert_eq!(npm(None, None, None, None), Ok(true));
    assert_eq!(npm(None, Some(A), None, None), Ok(true));
    assert_eq!(npm(Some(OFFICIAL), None, Some(B), None), Ok(true));
}

#[test]
#[ignore = "requires verified CLI installation; synthetic snapshots only"]
fn npm_cli_mirror_distinct_proxies_and_exclusions() {
    assert_eq!(npm(Some(MIRROR), Some(A), Some(B), Some(LIST)), Ok(true));
}

#[test]
fn refuse_untrusted_proxy_in_every_slot() {
    for bad in [
        "http://127.0.0.1:0",
        "http://127.0.0.1:65536",
        "http://127.0.0.1:+1",
        "http://127.0.0.1:1/",
        "http://127.0.0.1:",
        "https://127.0.0.1:80",
        "http://localhost:80",
        "http://127.0.0.2:80",
        "http://x@127.0.0.1:80",
        "http://127.0.0.1:1\n[include]\npath=x",
        "http://127.0.0.1:1\rproxy=",
        "http://127.0.0.1:1\0",
        "http://127.0.0.1:1 #",
        "${HOME}",
        "--help",
    ] {
        assert_eq!(git(Some(bad), None, None), Err(()));
        assert_eq!(git(None, Some(bad), None), Err(()));
        assert_eq!(git(None, None, Some(bad)), Err(()));
        assert_eq!(npm(None, Some(bad), None, None), Err(()));
        assert_eq!(npm(None, None, Some(bad), None), Err(()));
    }
    assert_eq!(npm(None, Some(""), None, None), Err(()));
    assert_eq!(npm(None, None, Some(""), None), Err(()));
}

#[test]
fn refuse_noncanonical_registry_and_complex_exclusions() {
    for bad in [
        "",
        "https://registry.npmjs.org",
        "https://registry.npmmirror.com",
        "https://registry.npmjs.org.invalid/",
        "https://registry.npmjs.org/\nproxy=",
        "https://example.invalid/",
        "http://registry.npmjs.org/",
        "${HOME}",
    ] {
        assert_eq!(npm(Some(bad), None, None, None), Err(()));
    }
    for bad in [
        "",
        "*",
        "1.2.3.4",
        "a.invalid",
        "registry.npmjs.org,a.invalid",
        "a.invalid:80",
        "a.invalid,",
        "a.invalid,,b.invalid",
        "a.invalid\r\nproxy=x",
        "a.invalid;",
        "a.invalid\0",
        "a.invalid#",
        "a.invalid, b.invalid",
        "a..invalid",
        "-a.invalid",
        "a-.invalid",
        "a_1.invalid",
        "例.invalid",
        "${HOME}",
        &format!("{}.invalid", "a".repeat(64)),
        &format!("{}invalid", "aaa.".repeat(63)),
        &format!("{}b.invalid", "a.invalid,".repeat(1000)),
    ] {
        assert_eq!(npm(None, None, None, Some(bad)), Err(()));
    }
}

#[test]
fn git_strict_zero_or_one_record() {
    assert_eq!(git_matches(1, "", None), Ok(true));
    assert_eq!(git_matches(1, "", Some("")), Ok(false));
    assert_eq!(git_matches(0, "\0", None), Ok(false));
    assert_eq!(git_matches(0, &format!("{A}\0"), Some(B)), Ok(false));
    for (code, text) in [
        (0, ""),
        (0, A),
        (0, "\0\0"),
        (0, "bad\0"),
        (1, "\0"),
        (128, ""),
    ] {
        assert_eq!(git_matches(code, text, None), Err(()));
    }
}

#[test]
fn npm_strict_order_all_four_values_and_terminator() {
    let text = format!("registry={MIRROR}\nproxy={A}\nhttps-proxy={B}\nnoproxy={LIST}\n");
    let expected = [Some(MIRROR), Some(A), Some(B), Some(LIST)];
    assert_eq!(npm_matches(&text.replace('\n', "\r\n"), expected), Ok(true));
    for key in 0..4 {
        let mut other = expected;
        other[key] = None;
        assert_eq!(npm_matches(&text, other), Ok(false));
    }
    for bad in [
        text.trim_end().to_string(),
        text.replace("proxy=", "other="),
        format!("{text}\n"),
        text.replace("https-proxy=", "proxy="),
        text.replace(A, ""),
        text.replace(LIST, "*"),
        text.replace(MIRROR, "undefined"),
        text.replace(B, "bad\0"),
    ] {
        assert_eq!(npm_matches(&bad, [None; 4]), Err(()));
    }
}

// The test binary doubles as a harmless fixture. No shell or script.
#[test]
fn fixture() {
    if let Ok(mode) = std::env::var("REPLAY_TEST_CHILD") {
        match mode.as_str() {
            "wait" => std::thread::sleep(std::time::Duration::from_secs(20)),
            "noise" => eprint!("diagnostic"),
            "long" => print!("{}", "a".repeat(8193)),
            _ => (),
        }
    }
}

#[test]
fn fail_closed_on_timeout_noise_and_long_output() {
    use std::time::{Duration, Instant};
    for mode in ["clean", "noise", "long", "wait"] {
        let mut cmd = std::process::Command::new(std::env::current_exe().unwrap());
        cmd.env_clear()
            .env("SystemRoot", r"C:\Windows")
            // The test executable dynamically loads WebView2Loader from Cargo's target dir.
            // Only this self-fixture needs the extra search path; never pass it to a CLI.
            .env(
                "PATH",
                std::env::current_exe()
                    .unwrap()
                    .parent()
                    .unwrap()
                    .parent()
                    .unwrap(),
            )
            .env("REPLAY_TEST_CHILD", mode)
            .args([
                "--exact",
                "config::evidence::replay::tests::fixture",
                "--nocapture",
            ])
            .stdin(std::process::Stdio::null());
        let start = Instant::now();
        let limit = if mode == "wait" {
            Duration::from_millis(150)
        } else {
            Duration::from_secs(4)
        };
        let result = execute(&mut cmd, limit);
        if mode == "clean" {
            let (status, text) = result.unwrap();
            assert_eq!(status, 0);
            assert!(text.contains("1 passed"));
        } else {
            assert!(result.is_err(), "{mode}");
        }
        assert!(start.elapsed() < Duration::from_secs(6));
    }
}

#[test]
#[ignore = "requires verified CLI installation; synthetic snapshots only"]
fn git_isolated_repo_and_wrong_version_fail_closed() {
    let result = isolated(|root| {
        git_fixture(root)?;
        let mut cmd = git_command(root);
        let repo = root.join("fixture.git");
        let pinned = cmd
            .get_envs()
            .any(|(k, v)| k == "GIT_DIR" && v == Some(repo.as_os_str()));
        if !pinned || !repo.join("HEAD").is_file() || !repo.join("config").is_file() {
            return Err(());
        }
        assert_eq!(version(&mut cmd, "git version 0.0.0"), Err(()));
        Ok(())
    });
    assert_eq!(result, Ok(()));
}
