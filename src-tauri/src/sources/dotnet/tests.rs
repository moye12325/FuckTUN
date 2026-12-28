use super::*;
use std::{fs, path::Path, process::Command};
use tempfile::tempdir;

const PUBLIC: &str = "https://api.nuget.org/v3/index.json";
const ADD: &str =
    r#"<add key="ftprivate" value="https://api.nuget.org/v3/index.json" protocolVersion="3" />"#;
const MAIN: &str = "NuGet/NuGet.Config";

fn xml(items: &str, sections: &str) -> String {
    format!("<configuration><packageSources>{items}</packageSources>{sections}</configuration>")
}
fn put(root: &Path, content: impl AsRef<[u8]>) {
    fs::create_dir_all(root.join("NuGet")).unwrap();
    fs::write(root.join(MAIN), content).unwrap();
}
fn rows(root: Option<&Path>, env: &Vars) -> [Entry; 2] {
    let pair = inspect(root, env);
    assert_eq!(pair.len(), 2);
    assert_eq!((pair[0].tool, pair[1].tool), ("nuget", "dotnet"));
    let wire = serde_json::to_string(&pair).unwrap().to_lowercase();
    assert!(
        !wire.contains("ftprivate") && !wire.contains("invalid") && !wire.contains("127.0.0.1")
    );
    for e in &pair {
        assert!(!e.bypass && !e.switchable);
        assert_eq!(e.endpoint, pair[0].endpoint);
        assert_eq!(e.layer, pair[0].layer);
        assert_eq!(e.note, pair[0].note);
        assert_eq!(e.route, pair[0].route);
        assert_eq!(e.review, pair[0].review);
    }
    pair
}
fn file(content: impl AsRef<[u8]>) -> Entry {
    let tmp = tempdir().unwrap();
    put(tmp.path(), content);
    let [row, _] = rows(Some(tmp.path()), &Vars::new());
    row
}
fn hidden(e: &Entry) {
    assert!(e.review && e.endpoint.is_none(), "{e:?}");
}

#[test]
fn shared_single_literal_including_generated_utf8_config() {
    for content in [
        xml(ADD, ""),
        format!(
            "\u{feff}<?xml version=\"1.0\" encoding=\"utf-8\"?>\r\n<!--ftprivate-->\n{}",
            xml(ADD, "")
        ),
        xml(&format!("<add value='{PUBLIC}' key='nuget.org'/>"), ""),
    ] {
        let e = file(content);
        assert_eq!(e.endpoint, Some(PUBLIC));
        assert_eq!(e.layer, "共享用户 NuGet.Config");
        assert!(!e.review && e.note.contains("项目"));
    }
}
#[test]
fn missing_is_not_a_default_or_a_review() {
    let tmp = tempdir().unwrap();
    let [e, _] = rows(Some(tmp.path()), &Vars::new());
    assert!(!e.review && e.endpoint.is_none() && e.layer.contains("未发现"));
    assert!(!tmp.path().join("NuGet").exists());
}
#[test]
fn clear_is_not_an_implicit_default() {
    let only = file(xml("<clear/>", ""));
    assert!(only.endpoint.is_none() && only.note.contains("清空"));
    let e = file(xml(&format!("<clear/>\n{ADD}"), ""));
    assert_eq!(e.endpoint, Some(PUBLIC));
    assert!(!e.review && e.note.contains("清空"));
    for items in [
        format!("{ADD}<clear/>"),
        format!("<clear/><clear/>{ADD}"),
        format!("{ADD}{ADD}"),
    ] {
        hidden(&file(xml(&items, "")));
    }
}
#[test]
fn extra_file_alone_or_with_main_disables_inference() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let extra = root.join("NuGet/config");
    fs::create_dir_all(&extra).unwrap();
    let check = || rows(Some(root), &Vars::new());
    assert!(!check()[0].review);
    fs::write(extra.join("ftprivate.CoNfIg"), [0xff]).unwrap();
    hidden(&check()[0]);
    put(root, xml(&format!("<clear/>{ADD}"), ""));
    let [e, _] = check();
    hidden(&e);
    assert!(e.note.contains("附加"));
}
#[test]
fn disable_mapping_and_credentials_each_explain_protection() {
    for (section, reason) in [
        (
            r#"<disabledPackageSources><add key="ftprivate" value="true"/></disabledPackageSources>"#,
            "禁用",
        ),
        (
            r#"<packageSourceMapping><packageSource key="ftprivate"><package pattern="ftprivate.*"/></packageSource></packageSourceMapping>"#,
            "映射",
        ),
        (
            r#"<packageSourceCredentials><ftprivate><add key="ClearTextPassword" value="ftprivate"/></ftprivate></packageSourceCredentials>"#,
            "凭据",
        ),
        (
            r#"<apikeys><add key="ftprivate" value="ftprivate"/></apikeys>"#,
            "凭据",
        ),
        (
            r#"<config><add key="http_proxy.password" value="ftprivate"/></config>"#,
            "凭据",
        ),
    ] {
        let e = file(xml(ADD, section));
        hidden(&e);
        assert!(e.note.contains(reason));
    }
}
#[test]
fn exact_endpoint_or_nothing() {
    for url in [
        "https://api.nuget.org.invalid/v3/index.json",
        "http://api.nuget.org/v3/index.json",
        "https://api.nuget.org:443/v3/index.json",
        "https://ftprivate@api.nuget.org/v3/index.json",
        "https://api.nuget.org/v3/index.json/",
        "https://api.nuget.org/v3/index.json?ftprivate",
        "https://api.nuget.org/v3/index.json#ftprivate",
        "https://api.nuget.org/other/index.json",
        "%ftprivate%",
        "\\\\ftprivate\\feed",
        "https://api.nuget.org/v3/index&#46;json",
    ] {
        hidden(&file(xml(&ADD.replace(PUBLIC, url), "")));
    }
    for attr in [
        "protocolVersion='2'",
        "allowInsecureConnections='true'",
        "disableTLSCertificateValidation='true'",
        "ftprivate='1'",
    ] {
        hidden(&file(xml(&ADD.replace("protocolVersion=\"3\"", attr), "")));
    }
}
#[test]
fn proxy_is_only_route_evidence() {
    let section = r#"<config><add key="http_proxy" value="http://127.0.0.1:7897"/><add key="no_proxy" value="ftprivate.invalid"/></config>"#;
    let e = file(xml(ADD, section));
    assert_eq!(e.endpoint, Some(PUBLIC));
    assert!(e.route.unwrap().contains("排除") && !e.review);
    hidden(&file(xml(
        ADD,
        &section.replace("127.0.0.1", "ftprivate@127.0.0.1"),
    )));
    let tmp = tempdir().unwrap();
    put(tmp.path(), xml(ADD, ""));
    let env = Vars::from([("HTTPS_PROXY".into(), "ftprivate".into())]);
    let [e, _] = rows(Some(tmp.path()), &env);
    assert_eq!(e.endpoint, Some(PUBLIC));
    assert!(e.route.unwrap().contains("环境"));
}
#[test]
fn override_without_primary_file_still_needs_review() {
    let tmp = tempdir().unwrap();
    for name in ["RESTORECONFIGFILE", "NUGET_PLUGIN_PATHS", "RESTORESOURCES"] {
        let env = Vars::from([(name.into(), "ftprivate".into())]);
        for row in rows(Some(tmp.path()), &env) {
            hidden(&row);
            assert_eq!(row.note, ENVIRONMENT);
        }
    }
}
#[test]
fn env_names_guard_overrides_without_values() {
    let tmp = tempdir().unwrap();
    put(tmp.path(), xml(ADD, ""));
    for key in [
        "NUGETPACKAGESOURCECREDENTIALS_FTPRIVATE",
        "NUGET_PLUGIN_PATHS",
        "NUGET_CREDENTIALPROVIDERS_PATH",
        "VSS_NUGET_EXTERNAL_FEED_ENDPOINTS",
        "ARTIFACTS_CREDENTIALPROVIDER_FEED_ENDPOINTS",
        "RESTORESOURCES",
        "RESTORECONFIGFILE",
        "RESTOREADDITIONALPROJECTSOURCES",
        "NUGET_CONFIG_FILE",
        "NUGET_RESTORE_MSBUILD_ARGS",
        "NUGET_API_KEY",
        "NUGET_SYMBOL_API_KEY",
    ] {
        assert!(relevant(key));
        let env = Vars::from([(key.into(), String::new())]);
        hidden(&rows(Some(tmp.path()), &env)[0]);
    }
    assert!(!relevant("DOTNET_CLI_TELEMETRY_OPTOUT"));
}
#[test]
fn malformed_or_ambiguous_never_returns_a_partial_source() {
    let base = xml(ADD, "");
    for bad in [
        format!("{base}{base}"),
        format!("{base}ftprivate"),
        format!("<!DOCTYPE configuration>{base}"),
        format!("<?xml version='1.0' encoding='utf-16'?>{base}"),
        format!("<!--bad--comment-->{base}"),
        base.replace("</configuration>", ""),
        base.replace("</packageSources>", "</config>"),
        base.replace("<configuration>", "<configuration xmlns='ftprivate'>"),
        base.replace(" value=", "value="),
        base.replace(" value=", " key='ftprivate' value="),
        base.replace("ftprivate", "<ftprivate"),
        base.replace("ftprivate", "%ftprivate%"),
        xml(ADD, "<packageSources/>"),
        xml(ADD, "<auditSources/>"),
        xml(ADD, "<![CDATA[ftprivate]]>"),
        xml(ADD, "<?ftprivate?>"),
        xml(ADD, "\u{000b}"),
        xml(ADD, "&ftprivate;"),
        String::new(),
    ] {
        hidden(&file(bad));
    }
    hidden(&file([0xff, 0xfe]));
    hidden(&file(format!("{base}{}", " ".repeat(4_194_304))));
}
#[test]
fn reject_nonlocal_paths_and_nonfiles() {
    for path in [
        None,
        Some(Path::new("relative")),
        Some(Path::new(r"\\ftprivate.invalid\share")),
        Some(Path::new(r"C:\ftprivate\..\ftprivate")),
    ] {
        hidden(&rows(path, &Vars::new())[0]);
    }
    let tmp = tempdir().unwrap();
    fs::create_dir_all(tmp.path().join(MAIN)).unwrap();
    hidden(&rows(Some(tmp.path()), &Vars::new())[0]);
}
#[test]
fn never_follow_directory_junctions() {
    let tmp = tempdir().unwrap();
    let root = tmp.path();
    let target = root.join("ftprivate");
    put(&target, xml(ADD, ""));
    let extra = root.join("extra");
    put(&extra, xml(ADD, ""));
    for link in [
        root.join("roaming"),
        root.join("NuGet"),
        extra.join("NuGet/config"),
    ] {
        let status = Command::new("powershell.exe").args(["-NoProfile", "-NonInteractive", "-Command", "New-Item -ItemType Junction -Path $env:LINK -Target $env:TARGET -ErrorAction Stop | Out-Null"])
            .env("LINK", &link).env("TARGET", &target).status().unwrap();
        assert!(status.success());
        let roaming = if link.ends_with("roaming") {
            &link
        } else if link.ends_with("NuGet") {
            root
        } else {
            &extra
        };
        hidden(&rows(Some(roaming), &Vars::new())[0]);
    }
}
