use std::{env, path::PathBuf};
// Discovery is read-only: never execute tool shims merely to populate the grid.
pub fn find(name: &str) -> Option<PathBuf> {
    env::split_paths(&env::var_os("PATH")?)
        .filter(|p| p.is_absolute())
        .map(|dir| dir.join(name))
        .find(|p| {
            p.is_file()
                && !p
                    .to_string_lossy()
                    .to_ascii_lowercase()
                    .contains("\\microsoft\\windowsapps\\")
        })
}
pub fn installed() -> Vec<&'static str> {
    [
        "git",
        "npm",
        "node",
        "python",
        "pip",
        "conda",
        "cargo",
        "uv",
        "poetry",
        "pdm",
        "pipx",
        "mamba",
        "micromamba",
        "pnpm",
        "yarn",
        "bun",
        "deno",
        "go",
        "mvn",
        "gradle",
        "dotnet",
        "nuget",
        "composer",
        "curl",
        "wget",
        "gh",
        "rustup",
        "flutter",
        "dart",
        "gem",
        "bundle",
        "claude",
        "codex",
        "gemini",
    ]
    .into_iter()
    .filter(|name| {
        ["exe", "cmd", "bat", "ps1"]
            .iter()
            .any(|ext| find(&format!("{name}.{ext}")).is_some())
    })
    .collect()
}
#[cfg(test)]
mod tests;
#[cfg(test)]
mod user_env_model;
