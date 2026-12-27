use super::*;
use std::{fs, path::Path};
fn set(key: &str, value: &str) -> Vars {
    Vars::from([(key.into(), value.into())])
}
fn hidden(row: &Entry) {
    assert!(row.endpoint.is_none() && !row.switchable && !row.bypass);
    assert!(!serde_json::to_string(row).unwrap().contains("ftprivate"));
}
fn write(root: &Path, name: &str, value: &str) {
    let path = root.join(name);
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, value).unwrap();
}
#[test]
fn go_transport_source_and_fallback_are_independent() {
    let d = tempfile::tempdir().unwrap();
    let root = Some(d.path());
    hidden(&inspect(root, root, &Vars::new())[0]);
    write(d.path(), "go/env", "GOPROXY=https://goproxy.cn,direct\n");
    let mut env = set("HTTPS_PROXY", "ftprivate");
    let [file, ..] = inspect(root, root, &env);
    assert_eq!(file.endpoint, Some("https://goproxy.cn/"));
    assert!(file.note.contains("404") && file.route.unwrap().contains("代理环境"));
    assert!(!serde_json::to_string(&file).unwrap().contains("ftprivate"));
    env.insert("GOPROXY".into(), "https://proxy.golang.org|direct".into());
    let [process, ..] = inspect(root, root, &env);
    assert_eq!(process.endpoint, Some("https://proxy.golang.org/"));
    assert!(process.note.contains("任意错误"));
    assert_eq!(process.layer, "进程 GOPROXY");
    assert!(!process.switchable && !process.bypass);
    for value in ["direct", "off"] {
        let [special, ..] = inspect(root, root, &set("GOPROXY", value));
        hidden(&special);
        assert!(special.note.contains(value));
    }
    hidden(&inspect(root, root, &set("GOENV", "off"))[0]);
}
#[test]
fn go_private_or_ambiguous_inputs_hide_the_entire_chain() {
    let d = tempfile::tempdir().unwrap();
    let root = Some(d.path());
    let good = "GOPROXY=https://proxy.golang.org";
    for value in [
        format!("{good},https://ftprivate.invalid"),
        format!("{good}\nGOPRIVATE=ftprivate"),
        format!("{good}\nGOPROXY=ftprivate"),
        format!("{good}.ftprivate"),
        "GOPROXY=https://ftprivate@proxy.golang.org".into(),
        format!("{good}\nGOAUTH=ftprivate"),
    ] {
        write(d.path(), "go/env", &value);
        hidden(&inspect(root, root, &Vars::new())[0]);
    }
    write(d.path(), "go/env", good);
    for key in [
        "GONOPROXY",
        "GONOSUMDB",
        "GOPRIVATE",
        "GOENV",
        "GOAUTH",
        "GOINSECURE",
    ] {
        hidden(&inspect(root, root, &set(key, "ftprivate"))[0]);
    }
}
const MIRROR:&str="<mirrors><mirror><id>central-copy</id><url>https://maven.aliyun.com/repository/public</url><mirrorOf>central</mirrorOf></mirror></mirrors>";
const PROXY:&str="<proxies><proxy><active>true</active><protocol>http</protocol><host>127.0.0.1</host><port>7897</port><nonProxyHosts>ftprivate|localhost</nonProxyHosts></proxy></proxies>";
#[test]
fn maven_distinguishes_mirror_scope_and_transport() {
    let xml = format!(
        r#"<?xml version="1.0"?><settings xmlns="http://maven.apache.org/SETTINGS/1.2.0">{MIRROR}{PROXY}</settings>"#
    );
    let m = maven(&xml);
    assert_eq!(
        m.endpoint,
        Some("https://maven.aliyun.com/repository/public/")
    );
    assert!(m.note.contains("central") && m.route.unwrap().contains("排除"));
    assert!(!serde_json::to_string(&m).unwrap().contains("ftprivate"));
    let disabled = maven(
        &xml.replace("true", "false")
            .replace("central</mirrorOf>", "*</mirrorOf>"),
    );
    assert!(disabled.route.unwrap().contains("未启用") && disabled.note.contains('*'));
}
#[test]
fn maven_rejects_ambiguous_xml_and_secrets() {
    for content in [
        format!("{MIRROR}{MIRROR}"),
        format!("{MIRROR}<servers><server><password>ftprivate</password></server></servers>"),
        format!("{MIRROR}<profiles/>"),
        MIRROR.replace("https://", "https://ftprivate@"),
        MIRROR.replace("central</mirrorOf>", "*,!ftprivate</mirrorOf>"),
        MIRROR.replace("</mirror>", "<url>ftprivate</url></mirror>"),
        format!("{MIRROR}<broken>"),
        format!("{MIRROR}<proxies><proxy><username>ftprivate</username></proxy></proxies>"),
        format!("{MIRROR}&ftprivate;"),
    ] {
        hidden(&maven(&format!("<settings>{content}</settings>")));
    }
    hidden(&maven(&format!(
        "<!DOCTYPE settings><settings>{MIRROR}</settings>"
    )));
}
const GRADLE:&str="systemProp.https.proxyHost=127.0.0.1\nsystemProp.https.proxyPort=7897\nsystemProp.http.nonProxyHosts=*.ftprivate|localhost";
#[test]
fn gradle_proxy_is_not_a_repository() {
    let g = gradle(GRADLE);
    hidden(&g);
    let route = g.route.unwrap();
    assert!(route.contains("HTTPS") && route.contains("排除"));
    for suffix in [
        "systemProp.https.proxyUser=ftprivate",
        "systemProp.http.proxyPassword=ftprivate",
        "systemProp.https.proxyPort=8000",
        "systemProp.http.proxyHost:ftprivate",
        "a=ftprivate\\",
        "systemProp.https.nonProxyHosts=ftprivate",
        "org.gradle.jvmargs=-Dhttp.proxyHost=ftprivate",
    ] {
        let bad = gradle(&format!("{GRADLE}\n{suffix}"));
        hidden(&bad);
        assert_eq!(bad.layer, "待核对");
    }
}
#[test]
fn jvm_redirects_never_fall_back_to_default_files() {
    let d = tempfile::tempdir().unwrap();
    let root = Some(d.path());
    write(
        d.path(),
        ".m2/settings.xml",
        &format!("<settings>{MIRROR}</settings>"),
    );
    write(d.path(), ".gradle/gradle.properties", GRADLE);
    let [_, m, g] = inspect(None, root, &Vars::new());
    assert!(m.endpoint.is_some() && g.route.is_some());
    for key in ["JAVA_TOOL_OPTIONS", "JDK_JAVA_OPTIONS", "_JAVA_OPTIONS"] {
        let [_, m, g] = inspect(None, root, &set(key, "ftprivate"));
        hidden(&m);
        hidden(&g);
        assert_eq!(g.layer, "待核对");
    }
    hidden(&inspect(None, root, &set("MAVEN_ARGS", "ftprivate"))[1]);
    assert_eq!(
        inspect(None, root, &set("GRADLE_USER_HOME", "ftprivate"))[2].layer,
        "待核对"
    );
}
#[test]
fn maven_distinct_ids_and_empty_fields() {
    let both = format!("<settings>{MIRROR}{PROXY}</settings>")
        .replace("<proxy>", "<proxy><id>ftprivate</id>");
    let row = maven(&both);
    assert!(row.endpoint.is_some());
    assert!(!serde_json::to_string(&row).unwrap().contains("ftprivate"));
    hidden(&maven(&both.replace("central-copy", "central")));
    hidden(&maven(&both.replace("ftprivate|localhost", "")));
}
