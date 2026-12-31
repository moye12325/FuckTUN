//! Read only the local HTTP entry point. No extension or subscription access.
use serde::{Deserialize, Serialize};
use std::{
    env, fs,
    net::{SocketAddr, TcpStream},
    path::PathBuf,
    time::Duration,
};

#[derive(Deserialize)]
struct Runtime {
    #[serde(rename = "mixed-port")]
    port: u16,
}
#[derive(Serialize, Default)]
pub struct Info {
    pub(crate) port: Option<u16>,
    online: bool,
}
fn mixed_port(text: &str) -> Option<u16> {
    serde_yaml::from_str::<Runtime>(text)
        .ok()
        .map(|r| r.port)
        .filter(|p| *p > 0)
}
pub fn info() -> Info {
    let port = env::var_os("APPDATA")
        .map(PathBuf::from)
        .and_then(|dir| {
            fs::read_to_string(
                dir.join("io.github.clash-verge-rev.clash-verge-rev/clash-verge.yaml"),
            )
            .ok()
        })
        .and_then(|text| mixed_port(&text));
    let online = port.is_some_and(|p| {
        TcpStream::connect_timeout(
            &SocketAddr::from(([127, 0, 0, 1], p)),
            Duration::from_millis(300),
        )
        .is_ok()
    });
    Info { port, online }
}
#[test]
fn only_mixed_port_leaves_the_runtime_file() {
    assert_eq!(
        mixed_port("mixed-port: 7897\nproxy-groups: [{name: private}]\nrules: [private]"),
        Some(7897)
    );
    for invalid in [
        "",
        "port: 7897",
        "mixed-port: 0",
        "mixed-port: 65536",
        "mixed-port: 1\nmixed-port: 2",
    ] {
        assert_eq!(mixed_port(invalid), None);
    }
    assert_eq!(
        serde_json::to_value(Info::default()).unwrap(),
        serde_json::json!({"port":null,"online":false})
    );
}
