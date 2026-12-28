//! Mamba 2.x and Micromamba share libmamba's rc search, not a new writer.
#[cfg(test)]
mod tests;

mod files;
use super::{entry, public, Entry, Source, Vars, MAIN, MAIN_MIRROR, PROXY_KEYS};
use std::{
    env,
    path::{Path, PathBuf},
};

const FORGE: &str = "https://conda.anaconda.org/conda-forge/";
const PURPOSE: &str = "2.x · 渠道候选";
const LIMIT: u64 = 256 * 1024;

pub(super) fn relevant(key: &str) -> bool {
    matches!(key, "CONDARC" | "MAMBARC") || key.starts_with("MAMBA_") || key.starts_with("CONDA_")
}

fn environment(vars: &Vars) -> Option<&'static str> {
    let has = |keys: &[&str]| keys.iter().any(|k| vars.contains_key(*k));
    if has(&["CONDARC", "MAMBARC"]) {
        Some("检测到配置重定向，未跟随自定义路径。")
    } else if has(&["CONDA_PREFIX", "CONDA_DEFAULT_ENV", "MAMBA_DEFAULT_ENV"]) {
        Some("检测到活动环境线索，未读取环境内的配置。")
    } else if has(&["MAMBA_TARGET_PREFIX", "CONDA_TARGET_PREFIX"]) {
        Some("检测到目标环境设置，未读取目标目录。")
    } else if has(&["MAMBA_ROOT_PREFIX", "CONDA_ROOT_PREFIX"]) {
        Some("检测到根目录设置，未读取根前缀配置。")
    } else if has(&["MAMBA_PROXY_SERVERS", "CONDA_PROXY_SERVERS"]) {
        Some("检测到工具代理覆盖，地址已隐藏，请在实际终端核对。")
    } else if vars.keys().any(|k| relevant(k)) {
        Some("检测到 Conda 或 Mamba 环境变量，可能覆盖用户声明。")
    } else {
        None
    }
}

enum Evidence {
    Missing,
    Shared(&'static str),
    Independent(&'static str),
    Protected(&'static str, &'static str),
    Proxy,
}

fn channel(text: &str, shared: bool) -> Evidence {
    use Evidence::*;
    let layer = if shared {
        ".condarc 待核对"
    } else {
        ".mambarc 待核对"
    };
    let complex = Protected(layer, "配置复杂、含其他设置或格式异常，未推断渠道。");
    // Do not silently strip libmamba's #!final / #!top / #!bottom directives,
    // YAML tags, anchors or interpolation before checking the allowlist.
    if text.len() as u64 > LIMIT || text.contains(['!', '&', '*', '$', '|', '>', '\\']) {
        return complex;
    }
    let Ok(root) = serde_yaml::from_str::<serde_yaml::Mapping>(text) else {
        return complex;
    };
    if root.contains_key("proxy_servers") {
        return Proxy;
    }
    if root.len() != 1 || !root.contains_key("channels") {
        return complex;
    }
    let Some(list) = root["channels"].as_sequence() else {
        return complex;
    };
    let [one] = list.as_slice() else {
        return Protected(layer, "渠道列表为空或存在多个渠道，不推断单一地址。");
    };
    let Some(url) = one
        .as_str()
        .and_then(|s| public(s, &[MAIN, MAIN_MIRROR, FORGE]))
    else {
        return Protected(layer, "渠道集合、别名或非白名单地址，未展开或展示原值。");
    };
    if shared {
        Shared(url)
    } else {
        Independent(url)
    }
}

fn evidence(c: &Source, vars: &Vars, home: Option<&Path>, xdg: Option<&Path>) -> Evidence {
    use Evidence::*;
    if let Some(note) = environment(vars) {
        return Protected("环境待核对", note);
    }
    let Some(home) = home.filter(|h| c.error.is_empty() && c.path == h.join(".condarc")) else {
        return Protected("待核对", "Conda 快照不可用或存在其他配置，未推断渠道。");
    };
    if xdg.is_some_and(|path| path != home.join(".config")) {
        return Protected("待核对", "检测到配置目录重定向，未跟随自定义路径。");
    }
    let Ok(mamba) = files::independent(home) else {
        return Protected(
            "待核对",
            "存在其他配置、路径不安全或文件不可读，未推断渠道。",
        );
    };
    let declared = |s: &&str| !s.trim().is_empty();
    match (
        c.base.as_deref().filter(declared),
        mamba.as_deref().filter(declared),
    ) {
        (None, None) => Missing,
        (Some(text), None) => channel(text, true),
        (None, Some(text)) => channel(text, false),
        (Some(_), Some(_)) => Protected(
            "多份配置",
            ".condarc 与 .mambarc 并存，渠道可能合并，未推断优先级。",
        ),
    }
}

fn inspect(c: &Source, vars: &Vars, home: Option<&Path>, xdg: Option<&Path>) -> [Entry; 2] {
    use Evidence::*;
    let result = evidence(c, vars, home, xdg);
    let proxy_env = PROXY_KEYS.iter().any(|k| vars.contains_key(*k));
    ["mamba", "micromamba"].map(|tool| {
        let mut row = match result {
            Missing => entry(
                tool,
                PURPOSE,
                None,
                "未发现用户声明",
                "未发现明确的用户渠道，不推断默认源。",
            ),
            Shared(url) => entry(
                tool, PURPOSE, Some(url), "共享 .condarc",
                "与 Conda 共享用户声明；修改 Conda 可能影响本工具。其他配置层和命令参数未核实。",
            ),
            Independent(url) => entry(
                tool, PURPOSE, Some(url), "独立 .mambarc",
                "独立于 Conda 用户文件，Mamba 和 Micromamba 都可能读取。其他配置层和命令参数未核实。",
            ),
            Protected(layer, note) => entry(tool, PURPOSE, None, layer, note).pending(),
            Proxy => entry(
                tool,
                PURPOSE,
                None,
                "代理待核对",
                "配置含代理设置，地址已隐藏。",
            )
            .pending(),
        };
        row.route = if matches!(result, Proxy) && proxy_env {
            Some("文件和进程环境均有代理或排除项，未核实实际出站。")
        } else if matches!(result, Proxy) {
            Some("检测到代理声明，未核实实际出站。")
        } else if proxy_env {
            Some("检测到代理环境或排除项，未核实实际出站。")
        } else {
            None
        };
        row
    })
}

pub(super) fn scan(c: &Source, vars: &Vars) -> [Entry; 2] {
    let home = env::var_os("USERPROFILE").map(PathBuf::from);
    let xdg = env::var_os("XDG_CONFIG_HOME").map(PathBuf::from);
    inspect(c, vars, home.as_deref(), xdg.as_deref())
}
