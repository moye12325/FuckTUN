//! NuGet and the .NET CLI share Windows user settings, not necessarily restore results.
mod files;
#[cfg(test)]
mod tests;
mod xml;

use super::{entry, local, local_dir, Entry, Vars, PROXY_KEYS};
use std::path::{Path, PathBuf};

const PUBLIC: &str = "https://api.nuget.org/v3/index.json";
const SHARED: &str = "共享用户 NuGet.Config";
const COMPLEX: &str = "配置格式异常或含未支持的设置，请核对共享文件。";
const CREDENTIALS: &str = "检测到凭据相关配置，已隐藏共享源。";
const ENVIRONMENT: &str = "存在凭据、插件或还原配置环境变量，已隐藏共享源。";
type Check<T> = Result<T, &'static str>;

// The caller uppercases keys and keeps no values for these names.
pub(super) fn relevant(key: &str) -> bool {
    key.starts_with("NUGETPACKAGESOURCECREDENTIALS_")
        || key.starts_with("NUGET_CREDENTIALPROVIDER")
        || key.starts_with("ARTIFACTS_CREDENTIALPROVIDER_")
        || key.starts_with("VSS_NUGET_")
        || matches!(
            key,
            "NUGET_PLUGIN_PATHS"
                | "NUGET_NETCORE_PLUGIN_PATHS"
                | "NUGET_NETFX_PLUGIN_PATHS"
                | "NUGET_RESTORE_MSBUILD_ARGS"
                | "NUGET_API_KEY"
                | "NUGET_SYMBOL_API_KEY"
                | "NUGET_CONFIG_FILE"
                | "NUGET_CONFIG"
                | "NUGETCONFIG"
                | "NUGETCONFIGFILE"
                | "RESTORESOURCES"
                | "RESTORECONFIGFILE"
                | "RESTOREADDITIONALPROJECTSOURCES"
        )
}

pub(super) fn scan(env: &Vars) -> [Entry; 2] {
    let roaming = std::env::var_os("APPDATA").map(PathBuf::from);
    inspect(roaming.as_deref(), env)
}

fn inspect(roaming: Option<&Path>, env: &Vars) -> [Entry; 2] {
    let evidence = files::read(roaming, env.keys().any(|key| relevant(key)));
    let proxy_env = PROXY_KEYS.iter().any(|key| env.contains_key(*key));
    let row = |tool, purpose| {
        let mut e = match &evidence {
            Err(reason) => entry(tool, purpose, None, SHARED, reason).pending(),
            Ok(None) => entry(
                tool,
                purpose,
                None,
                "未发现用户文件",
                "未找到共享用户配置，不推断默认包源。",
            ),
            Ok(Some(settings)) => {
                let (endpoint, note) = match (settings.clear, settings.source) {
                    (true, true) => (
                        Some(PUBLIC),
                        "用户文件先清空继承的包源，再声明此源。未核对项目和命令行覆盖。",
                    ),
                    (false, true) => (
                        Some(PUBLIC),
                        "仅为共享用户声明，未核对计算机、项目和命令行覆盖。",
                    ),
                    (true, false) => (None, "用户文件仅清空继承的包源，未声明新源。"),
                    (false, false) => (None, "共享用户文件未声明包源，不推断默认源。"),
                };
                let mut e = entry(tool, purpose, endpoint, SHARED, note);
                e.route = match (settings.proxy, settings.exclude) {
                    (true, true) => Some("共享文件声明了本机代理及排除列表，未验证出站。"),
                    (true, false) => Some("共享文件声明了本机代理，未验证出站。"),
                    (false, true) => Some("共享文件声明了代理排除列表，未验证出站。"),
                    _ => None,
                };
                e
            }
        };
        if proxy_env {
            e.route = Some(if e.route.is_some() {
                "共享文件和进程环境均有代理或排除项，未验证出站。"
            } else {
                "进程环境含代理或排除项，未验证出站。"
            });
        }
        e
    };
    [row("nuget", "共享包源"), row("dotnet", "还原包源")]
}
