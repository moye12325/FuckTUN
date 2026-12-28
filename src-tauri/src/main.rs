#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod bench;
mod clash;
mod config;
mod session;
mod sources;
mod tools;
use config::{Change, Preview, Request, Scan};
use std::{os::windows::process::CommandExt, process::Command, sync::Mutex};
type Result<T> = std::result::Result<T, String>;
fn cmd(name: &str) -> Command {
    let mut c = Command::new(name);
    c.creation_flags(0x08000000);
    c
}
#[derive(Default)]
struct Manager {
    snapshot: Option<Scan>,
    pending: Option<(Change, Request)>,
    undo: Vec<Change>,
    rev: u64,
}
static STATE: Mutex<Manager> = Mutex::new(Manager {
    snapshot: None,
    pending: None,
    undo: vec![],
    rev: 0,
});
#[tauri::command]
fn scan() -> Result<serde_json::Value> {
    let mut m = STATE.lock().map_err(|_| "请重新启动")?;
    m.rev += 1;
    m.pending = None;
    let snapshot = Scan::get(
        m.rev,
        m.undo.iter().rev().map(|v| v.label.clone()).collect(),
    );
    let json = serde_json::to_value(&snapshot).map_err(|_| "无法读取结果")?;
    m.snapshot = Some(snapshot);
    Ok(json)
}
#[tauri::command]
fn hit(host: String) -> Result<Option<String>> {
    let m = STATE.lock().map_err(|_| "请重启")?;
    Ok(m.snapshot.as_ref().and_then(|s| s.info.hit(&host)))
}
#[tauri::command]
fn preview(request: Request) -> Result<Preview> {
    let mut m = STATE.lock().map_err(|_| "请重启")?;
    m.pending = None;
    let (change, view) = m
        .snapshot
        .as_ref()
        .ok_or("请重新扫描")?
        .preview(request.clone())?;
    m.pending = Some((change, request));
    Ok(view)
}
#[tauri::command]
fn apply(rev: u64) -> Result<bool> {
    let mut m = STATE.lock().map_err(|_| "请重启")?;
    if m.rev != rev {
        return Err("快照已过期".into());
    }
    let (c, t) = m.pending.take().ok_or("请重新预览")?;
    let (fresh, _) = m.snapshot.as_ref().ok_or("请重新扫描")?.preview(t)?;
    if c.after != fresh.after || c.file != fresh.file {
        return Err("预览已过期".into());
    }
    c.write(false)?;
    Ok(m.record(c))
}
impl Manager {
    fn record(&mut self, c: Change) -> bool {
        let matched = c.matches(false);
        self.undo.push(c);
        if self.undo.len() > 20 {
            self.undo.remove(0);
        }
        self.snapshot = None;
        matched
    }
    fn revert(&mut self) -> Result<bool> {
        let c = self.undo.last().ok_or("没有可撤销的操作")?;
        c.write(true)?;
        let matched = c.matches(true);
        self.undo.pop();
        self.pending = None;
        self.snapshot = None;
        Ok(matched)
    }
    fn replay_plan(&self, rev: u64) -> Result<config::evidence::Plan> {
        self.snapshot
            .as_ref()
            .filter(|s| s.rev == rev && self.rev == rev)
            .ok_or("快照已过期，请重新扫描。")?
            .replay_plan()
    }
}
#[tauri::command]
fn undo(rev: u64) -> Result<bool> {
    let mut m = STATE.lock().map_err(|_| "请重启")?;
    if m.rev != rev {
        return Err("请刷新".into());
    }
    m.revert()
}
#[tauri::command]
async fn verify(rev: u64) -> Result<[&'static str; 3]> {
    tauri::async_runtime::spawn_blocking(move || {
        static VERIFY: Mutex<()> = Mutex::new(());
        let _guard = VERIFY.try_lock().map_err(|_| "工具复核正在进行中。")?;
        let prepare = || STATE.lock().map_err(|_| "请重启")?.replay_plan(rev);
        let result = prepare()?.check();
        prepare()?;
        Ok(result)
    })
    .await
    .map_err(|_| "工具复核中断。")?
}
#[tauri::command]
fn lab_ticket() -> u32 {
    bench::ticket()
}
#[tauri::command]
async fn benchmark(id: String, port: Option<u16>, ticket: u32) -> Result<bench::Sample> {
    tauri::async_runtime::spawn_blocking(move || bench::run(&id, port, ticket))
        .await
        .map_err(|_| "测速任务中断")?
}
#[tauri::command]
fn cancel() {
    bench::cancel()
}
#[cfg(not(test))]
fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            scan,
            hit,
            preview,
            apply,
            undo,
            verify,
            lab_ticket,
            benchmark,
            cancel,
            session::terminal
        ])
        .run(tauri::generate_context!())
        .expect("FuckTUN startup");
}
#[test]
#[ignore = "read-only local detection"]
fn local_scan() {
    let v = scan().unwrap();
    println!(
        "git={} npm={} port={} groups={} prepend={} rules={} error={}",
        v["git"]["error"],
        v["npm"]["error"],
        v["info"]["port"],
        v["info"]["groups"].as_array().unwrap().len(),
        v["clash"]["rows"].as_array().unwrap().len(),
        v["info"]["count"],
        v["clash"]["error"]
    );
    assert!(v["info"]["port"].is_number());
    assert!(v["git"].get("base").is_none());
}

#[test]
fn no_replay_after_invalidation_or_without_a_scan() {
    let m = Manager {
        rev: 2,
        ..Manager::default()
    };
    assert!(m.replay_plan(1).is_err());
    assert!(m.replay_plan(2).is_err());
}
#[test]
fn external_edit_after_write_keeps_undo_but_cannot_overwrite() {
    let temp = tempfile::tempdir().unwrap();
    let file = temp.path().join("fixture");
    let c = Change {
        file: file.clone(),
        before: None,
        after: "ok".into(),
        label: "test".into(),
    };
    c.write(false).unwrap();
    std::fs::write(&file, "external").unwrap();
    let mut m = Manager::default();
    assert!(!m.record(c));
    assert_eq!(m.undo.len(), 1);
    assert!(m.revert().is_err());
    assert_eq!(m.undo.len(), 1);
    assert_eq!(std::fs::read_to_string(&file).unwrap(), "external");
    std::fs::write(&file, "ok").unwrap();
    assert_eq!(m.revert(), Ok(true));
    assert!(m.undo.is_empty());
    assert!(!file.exists());
}
