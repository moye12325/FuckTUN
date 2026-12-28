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
fn apply(rev: u64) -> Result<()> {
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
    m.undo.push(c);
    if m.undo.len() > 20 {
        m.undo.remove(0);
    }
    m.snapshot = None;
    Ok(())
}
#[tauri::command]
fn undo(rev: u64) -> Result<()> {
    let mut m = STATE.lock().map_err(|_| "请重启")?;
    if m.rev != rev {
        return Err("请刷新".into());
    }
    m.undo.last().ok_or("没有可撤销的操作")?.write(true)?;
    m.undo.pop();
    m.pending = None;
    m.snapshot = None;
    Ok(())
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
