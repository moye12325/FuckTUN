use super::*;
use crate::config::{row, Change, Source};
use crate::sources::{MIRROR, NPM};
const A: &str = "http://127.0.0.1:7897";
const B: &str = "http://127.0.0.1:7898";
fn src(s: &str) -> Source {
    Source {
        rows: vec![],
        base: Some(s.into()),
        path: "unused".into(),
        error: String::new(),
    }
}
#[test]
fn declarations_distinguish_missing_global_and_explicit_empty() {
    let mut g = src("");
    let n = src(&format!("registry={MIRROR}\nhttps-proxy={A}"));
    g.rows = vec![row("*", A, false), row("gitlab.com", "", true)];
    let p = Plan::new(&g, &n, [false, false]);
    assert_eq!(
        p.rows.map(|r| (r.declared, r.reason)),
        [
            ("proxy", "global"),
            ("empty", "clean"),
            ("mirror", "detour")
        ]
    );
    let json = serde_json::to_string(&p).unwrap();
    assert!(!json.contains("127.") && !json.contains("7897"));
    g.rows = vec![row("github.com", A, true)];
    let p = Plan::new(&g, &src(""), [false, false]);
    assert_eq!(p.rows.map(|r| r.declared), ["proxy", "inherit", "default"]);
    let p = Plan::new(&g, &n, [true, true]);
    assert_eq!(p.rows.map(|r| r.reason), ["override"; 3]);
    assert_eq!(p.check(), ["blocked"; 3]);
}
#[test]
fn reject_conflicts_and_private_values_before_replay() {
    for (text, reason) in [
        ("registry=x\nregistry=y", "duplicate"),
        (";a\rregistry=x", "complex"),
        ("registry=https://sensitive.invalid/", "protected"),
        ("//sensitive.invalid/:_authToken=secret", "complex"),
        ("@sensitive:registry=x", "complex"),
        ("proxy=http://u:secret@a.invalid", "protected"),
        ("noproxy=sensitive.invalid", "protected"),
        (&format!("proxy={A}\nhttps-proxy={B}"), "mixed"),
    ] {
        let mut g = src("");
        g.rows = vec![row("sensitive.invalid", A, true)];
        let p = Plan::new(&g, &src(text), [false, false]);
        assert_eq!(p.rows[2].reason, reason, "{text}");
        assert_eq!(p.check(), ["blocked"; 3]);
        let s = serde_json::to_string(&p).unwrap();
        assert!(!s.contains("sensitive") && !s.contains("secret"));
    }
    let mut g = src("");
    g.rows = vec![row("github.com", A, true), row("github.com", A, true)];
    let p = Plan::new(
        &g,
        &src(&format!("registry={NPM}\nnoproxy=registry.npmjs.org")),
        [false, false],
    );
    assert_eq!(
        p.rows.map(|r| r.reason),
        ["duplicate", "duplicate", "excluded"]
    );
}
#[test]
fn recheck_bytes_on_write_undo_and_external_edits() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join(".npmrc");
    let c = Change {
        file: path.clone(),
        before: None,
        after: format!("registry={NPM}\r\n"),
        label: "fixture".into(),
    };
    assert!(!c.matches(false));
    c.write(false).unwrap();
    assert!(c.matches(false));
    assert!(!c.matches(true));
    let mut n = src(&c.after);
    n.path = path.clone();
    assert!(unchanged(&n));
    std::fs::write(&path, "external").unwrap();
    assert!(!unchanged(&n));
    assert!(!c.matches(false));
    assert!(c.write(true).is_err());
    std::fs::write(&path, &c.after).unwrap();
    c.write(true).unwrap();
    assert!(c.matches(true));
    assert!(!unchanged(&n));
}
#[test]
fn env_conflicts_are_case_insensitive_and_per_tool() {
    for key in ["https_proxy", "no_proxy", "ALL_PROXY"] {
        assert_eq!(overrides([key]), [true, true]);
    }
    assert_eq!(overrides(["git_config_count"]), [true, false]);
    assert_eq!(overrides(["npm_config_cafile"]), [false, true]);
    assert_eq!(overrides(["USERPROFILE"]), [false, false]);
}
#[test]
fn bare_proxy_is_not_interpreted_as_direct() {
    let tmp = tempfile::tempdir().unwrap();
    let path = tmp.path().join("config");
    std::fs::write(&path, "[http]\nproxy\n").unwrap();
    assert!(crate::config::git_list(&path).is_err());
}

#[test]
fn one_failed_query_cannot_erase_another_result() {
    assert_eq!(
        git_outcomes(Ok([Some(false), None])),
        ["mismatch", "unknown"]
    );
    assert_eq!(git_outcomes(Ok([None, Some(true)])), ["unknown", "match"]);
    assert_eq!(git_outcomes(Err(())), ["unknown"; 2]);
}
#[test]
fn lab_requires_explicit_routes_matching_the_scanned_entry() {
    let mut g = src("");
    g.rows = vec![row("*", A, false), row("gitlab.com", "", true)];
    let n = src(&format!("registry={MIRROR}\nhttps-proxy={A}"));
    let p = Plan::new(&g, &n, [false; 2]);
    assert_eq!(p.lab_routes(Some(7897)), ["proxy", "direct", "proxy"]);
    for port in [None, Some(7898)] {
        assert_eq!(p.lab_routes(port), ["unknown", "direct", "unknown"]);
    }
    let excluded = src(&format!(
        "registry={NPM}\nproxy={A}\nnoproxy=registry.npmjs.org"
    ));
    assert_eq!(
        Plan::new(&src(""), &excluded, [false; 2]).lab_routes(None),
        ["unknown", "unknown", "direct"]
    );
    assert_eq!(
        Plan::new(&g, &n, [true; 2]).lab_routes(Some(7897)),
        ["unknown"; 3]
    );
    g.rows.push(row("other", A, true));
    for text in [
        format!("proxy={A}"),
        format!("registry={NPM}"),
        format!("registry={NPM}\nproxy={A}\nhttps-proxy={B}"),
    ] {
        assert_eq!(
            Plan::new(&g, &src(&text), [false; 2]).lab_routes(Some(7897)),
            ["unknown"; 3]
        );
    }
}
