//! No paths, error strings, configuration or SVG markup accepted over IPC.
use serde::Deserialize;
use std::{io::Write, path::Path};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Report {
    english: bool,
    rounds: u8,
    tasks: Vec<Task>,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Task {
    id: String,
    groups: [Group; 2],
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Group {
    success: u8,
    ms: Option<u32>,
}

fn label(id: &str) -> Option<&'static str> {
    Some(match id {
        "github" => "GitHub · shallow clone",
        "gitlab" => "GitLab · shallow clone",
        "github-refs" => "GitHub · ls-remote",
        "gitlab-refs" => "GitLab · ls-remote",
        "claude" => "Claude Code · npm · install",
        "claude-mirror" => "Claude Code · npmmirror · install",
        "claude-upgrade" => "Claude Code · npm · 2.1.357 → 2.1.358",
        "claude-upgrade-mirror" => "Claude Code · npmmirror · 2.1.357 → 2.1.358",
        "codex" => "Codex · npm · install",
        "codex-mirror" => "Codex · npmmirror · install",
        "gemini" => "Gemini CLI · npm · install",
        "gemini-mirror" => "Gemini CLI · npmmirror · install",
        "pip" => "pip · NumPy wheel",
        "conda" => "Conda · curl · win-64 index",
        "pnpm-meta" => "pnpm · curl · npm metadata",
        "uv-meta" => "uv · curl · PyPI metadata",
        "cargo-index" => "Cargo · curl · serde index",
        _ => return None,
    })
}
fn render(report: &Report) -> Option<String> {
    let rounds = report.rounds;
    if !matches!(rounds, 1 | 3) || !(1..=2).contains(&report.tasks.len()) {
        return None;
    }
    let (title, paths, note, caption) = if report.english {
        (
            "Network Lab",
            ["Direct", "Proxy"],
            "Parameters only · Actual egress unknown · No ranking across tasks or artifacts",
            "Success count · Complete runs only · Median for 3 rounds · Scale per task",
        )
    } else {
        (
            "网络实验室",
            ["直连参数", "代理参数"],
            "仅对照参数 · 实际出口未知 · 不跨任务或产物排名",
            "成功次数 · 仅完整组显示耗时 · 三轮取中位数 · 各任务独立刻度",
        )
    };
    let height = 175 + report.tasks.len() * 154;
    let mut svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" width="900" height="{height}" viewBox="0 0 900 {height}">
<rect width="100%" height="100%" fill="#101414"/>
<g font-family="Segoe UI, Microsoft YaHei, sans-serif" font-size="17" fill="#edf5ef">
<text x="36" y="52" fill="#c4fb64" font-size="30" font-weight="bold">FuckTUN  /  {title}</text>
<text x="36" y="88" fill="#b2c6bf">{caption}</text>"##
    );
    for (i, task) in report.tasks.iter().enumerate() {
        let name = label(&task.id)?;
        let y = 110 + i * 154;
        svg.push_str(&format!(r##"<g transform="translate(36,{y})"><rect width="828" height="140" rx="13" fill="#1c2422"/><text x="20" y="32" font-weight="bold">{name}</text>"##));
        let scale = task
            .groups
            .iter()
            .filter_map(|g| g.ms)
            .max()
            .unwrap_or(1)
            .max(1);
        for (index, group) in task.groups.iter().enumerate() {
            let success = group.success;
            if success > rounds || (success == rounds) != group.ms.is_some() {
                return None;
            }
            let (time, width) = match group.ms {
                Some(ms @ 1..=120_000) => (format!("{:.3} s", ms as f64 / 1000.), ms * 455 / scale),
                None => ("—".to_owned(), 0),
                _ => return None,
            };
            let y = 52 + index * 40;
            let path = paths[index];
            let color = ["#63ccfa", "#c4fb64"][index];
            svg.push_str(&format!(r##"<g transform="translate(20,{y})"><text y="17">{path}</text><text x="110" y="17">{success}/{rounds}</text><rect x="175" y="5" width="455" height="12" rx="6" fill="#35403c"/><rect x="175" y="5" width="{width}" height="12" rx="6" fill="{color}"/><text x="785" y="17" text-anchor="end">{time}</text></g>"##));
        }
        svg.push_str("</g>");
    }
    svg.push_str(&format!(
        r##"<text x="36" y="{}" fill="#b2c6bf">{note}</text></g></svg>"##,
        height - 26
    ));
    Some(svg)
}
fn save(dir: &Path, svg: &str) -> Result<u8, ()> {
    let _pins = crate::sources::guarded::pin(dir)?.ok_or(())?;
    let mut tmp = tempfile::NamedTempFile::new_in(dir).map_err(|_| ())?;
    tmp.write_all(svg.as_bytes()).map_err(|_| ())?;
    tmp.as_file().sync_all().map_err(|_| ())?;
    for n in 1..=99 {
        let name = if n == 1 {
            "FuckTUN-lab.svg".to_owned()
        } else {
            format!("FuckTUN-lab-{n}.svg")
        };
        match tmp.persist_noclobber(dir.join(name)) {
            Ok(_) => return Ok(n),
            Err(e) if e.error.kind() == std::io::ErrorKind::AlreadyExists => tmp = e.file,
            Err(_) => return Err(()),
        }
    }
    Err(())
}
#[cfg(not(test))]
#[tauri::command]
pub async fn export_report(window: tauri::WebviewWindow, report: Report) -> Result<Option<u8>, ()> {
    let svg = render(&report).ok_or(())?;
    let owner = window.hwnd().map_err(|_| ())?.0 as usize;
    tauri::async_runtime::spawn_blocking(move || {
        let Some(dir) = crate::project::picker::select(owner, true).map_err(|_| ())? else {
            return Ok(None);
        };
        save(&dir, &svg).map(Some)
    })
    .await
    .map_err(|_| ())?
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn chart_only_uses_fixed_labels_and_valid_counts() {
        let raw = json!({"english":false,"rounds":3,"tasks":[{"id":"github-refs","groups":[{"success":3,"ms":1750},{"success":2,"ms":null}]}]});
        let svg = render(&serde_json::from_value(raw.clone()).unwrap()).unwrap();
        assert!(
            svg.contains("GitHub")
                && svg.contains("1.750 s")
                && svg.contains("2/3")
                && !svg.contains("<script")
        );
        for (key, val) in [
            ("success", json!(4)),
            ("ms", json!(0)),
            ("ms", json!(120001)),
            ("ms", json!(null)),
        ] {
            let mut bad = raw.clone();
            bad["tasks"][0]["groups"][0][key] = val;
            assert!(render(&serde_json::from_value(bad).unwrap()).is_none());
        }
        let mut bad = raw.clone();
        bad["tasks"][0]["id"] = json!("<script>private.invalid</script>");
        assert!(render(&serde_json::from_value(bad).unwrap()).is_none());
        let mut bad = raw;
        bad["path"] = json!("private.invalid");
        assert!(serde_json::from_value::<Report>(bad).is_err());
    }
    #[test]
    fn report_output_is_local_new_and_never_replaces_an_existing_file() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("FuckTUN-lab.svg");
        std::fs::write(&file, b"old").unwrap();
        assert_eq!(save(dir.path(), "<svg/>"), Ok(2));
        assert_eq!(std::fs::read(file).unwrap(), b"old");
        assert_eq!(
            std::fs::read(dir.path().join("FuckTUN-lab-2.svg")).unwrap(),
            b"<svg/>"
        );
        assert!(save(std::path::Path::new("relative"), "ignored").is_err());
    }
}
