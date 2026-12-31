use super::*;
use serde_json::Value;

#[cfg(test)]
mod tests;

const OLD: &str = "2.1.357";
const NEW: &str = "2.1.358";
const NATIVE: &str = "@anthropic-ai/claude-code-win32-x64";

fn manifest(root: &Path, name: &str, version: &str) -> Result<Value> {
    let bytes = fs::read(root.join(name).join("package.json")).map_err(|_| "缺少已安装包信息")?;
    let info: Value = serde_json::from_slice(&bytes).map_err(|_| "已安装包信息无效")?;
    if info["name"] != name || info["version"] != version {
        return Err("已安装包名称或版本不符".into());
    }
    Ok(info)
}

pub(super) fn check_claude(path: &Path, version: &str, native: &str) -> Result<()> {
    let root = path.join("node_modules");
    let app = manifest(&root, CLAUDE, version)?;
    // Reject unknown layouts instead of silently weakening the platform check.
    if app["optionalDependencies"][native] != version {
        return Err("Windows 平台依赖声明不符".into());
    }
    manifest(&root, native, version)?;
    // With scripts disabled the main package's bin/claude.exe can be a placeholder.
    if !fs::symlink_metadata(root.join(native).join("claude.exe"))
        .is_ok_and(|m| m.is_file() && m.len() > 0)
    {
        return Err("Windows 平台可执行文件缺失或为空".into());
    }
    Ok(())
}

fn check_tree(path: &Path, version: &str) -> Result<String> {
    let root = path.join("node_modules");
    check_claude(path, version, NATIVE)?;
    // npm consumes the project lock on the next install. It also contains uninstalled
    // optional dependencies, so only the hidden lock is used for the digest.
    let project = fs::read(path.join("package-lock.json")).map_err(|_| "缺少项目锁")?;
    let project: Value = serde_json::from_slice(&project).map_err(|_| "项目锁无效")?;
    for name in [CLAUDE, NATIVE] {
        if project["packages"][format!("node_modules/{name}")]["version"] != version {
            return Err("项目锁与已安装版本不一致".into());
        }
    }
    let lock = fs::read(root.join(".package-lock.json")).map_err(|_| "缺少实际安装清单")?;
    let digest = installed_identity(&lock, &[(CLAUDE, version), (NATIVE, version)])?;
    Ok(format!("{version} · {digest}"))
}

pub(super) fn run(
    npm: &Npm<'_>,
    port: Option<u16>,
    limit: Duration,
    mut execute: impl FnMut(Command, &Path, Duration, &str) -> Result<u64>,
) -> Result<Sample> {
    if !cfg!(all(windows, target_arch = "x86_64")) {
        return Err("准备阶段：仅支持 Windows x64 升级实验".into());
    }
    let mut stage = |version: &str| -> Result<(u64, String, bool)> {
        check_cancel()?;
        if version == OLD {
            npm.init()?;
        }
        let cache = npm.path.join(format!("cache-{version}"));
        fs::create_dir(&cache).map_err(|_| "无法创建独立空缓存")?;
        let log = npm.path.join("request.log");
        let mut c = npm.command(&log, &cache)?;
        c.arg("--save-exact").arg(format!("{CLAUDE}@{version}"));
        let ms = execute(c, &log, limit, "Node.js / npm")?;
        // The last process wait can return success just past the polling deadline.
        if Duration::from_millis(ms) > limit {
            return Err("测速超时".into());
        }
        let identity = check_tree(&npm.path, version)?;
        check_cancel()?;
        Ok((ms, identity, npm.peer(&cache, port)))
    };
    let (setup_ms, start, setup_peer) = stage(OLD).map_err(|e| format!("准备阶段：{e}"))?;
    let (ms, commit, upgrade_peer) = stage(NEW).map_err(|e| format!("升级阶段：{e}"))?;
    Ok(Sample {
        npm: Some(npm.version),
        ms,
        bytes: 0,
        port,
        verified: setup_peer && upgrade_peer,
        commit,
        start: Some(start),
        setup_ms: Some(setup_ms),
    })
}
