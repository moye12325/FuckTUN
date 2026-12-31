#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod bench;
mod clash;
mod config;
mod doctor;
mod probe;
mod project;
mod report;
mod routes;
mod scope;
mod session;
use config::recovery::{Action, Slot};
use scope::Scope;
mod shell;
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
    recovery: Option<Slot>,
    snapshot: Option<Scan>,
    draft: Option<Vec<String>>,
    pending: Option<(Change, Request, Scope)>,
    undo: Vec<Change>,
    rev: u64,
    serial: u64,
}
static STATE: Mutex<Manager> = Mutex::new(Manager {
    recovery: None,
    snapshot: None,
    draft: None,
    pending: None,
    undo: vec![],
    rev: 0,
    serial: 0,
});
#[tauri::command]
fn scan() -> Result<serde_json::Value> {
    let mut m = STATE.lock().map_err(|_| "请重新启动")?;
    m.invalidate();
    let snapshot = Scan::get_with_draft(
        m.draft.clone(),
        m.rev,
        m.undo.iter().rev().map(|v| v.label.clone()).collect(),
    );
    let mut json = serde_json::to_value(&snapshot).map_err(|_| "无法读取结果")?;
    match Slot::current(m.undo.last()) {
        Ok(slot) => {
            json["recovery"] = serde_json::to_value(&slot).map_err(|_| "无法读取结果")?;
            m.recovery = slot;
        }
        Err(_) => json["recovery"] = serde_json::json!({"state":"blocked"}),
    }
    m.snapshot = Some(snapshot);
    Ok(json)
}
#[derive(serde::Serialize)]
struct Confirmation {
    #[serde(flatten)]
    view: Preview,
    scope: Scope,
    token: u64,
}
#[tauri::command]
fn preview(request: Request) -> Result<Confirmation> {
    let mut m = STATE.lock().map_err(|_| "请重启")?;
    m.pending = None;
    request.check_public_target()?;
    let (change, view) = m
        .snapshot
        .as_ref()
        .ok_or("请重新扫描")?
        .preview(request.clone())?;
    let token = m.stage(change, request)?;
    let scope = m.pending.as_ref().ok_or("请重新预览")?.2.clone();
    Ok(Confirmation { view, token, scope })
}
#[tauri::command]
fn apply(rev: u64, token: u64, scope: Option<Scope>) -> Result<bool> {
    let mut m = STATE.lock().map_err(|_| "请重启")?;
    let (c, t, authorized) = m.take_confirmed(rev, token)?;
    if scope.as_ref() != Some(&authorized) || authorized != t.scope()? {
        return Err("影响范围已变化或未授权，请重新预览。".into());
    }
    let (fresh, _) = m.snapshot.as_ref().ok_or("请重新扫描")?.preview(t)?;
    if c.before != fresh.before || c.after != fresh.after || c.file != fresh.file {
        return Err("预览已过期".into());
    }
    c.write(false)?;
    Ok(m.record(c))
}
#[cfg(not(test))]
#[tauri::command]
async fn import_direct(window: tauri::WebviewWindow, rev: u64) -> Result<bool> {
    let owner = window.hwnd().map_err(|_| "无法选择清单")?.0 as usize;
    // Do not hold the state mutex while the user is choosing a local file.
    tauri::async_runtime::spawn_blocking(move || {
        let Some(path) = project::picker::select(owner, false).map_err(|_| "无法选择清单")?
        else {
            return Ok(false);
        };
        let hosts = routes::import(&path)?;
        STATE
            .lock()
            .map_err(|_| "请重启")?
            .replace_draft(rev, Some(hosts))?;
        Ok(true)
    })
    .await
    .map_err(|_| "无法选择清单")?
}
#[tauri::command]
fn discard_direct(rev: u64) -> Result<()> {
    STATE.lock().map_err(|_| "请重启")?.replace_draft(rev, None)
}
impl Manager {
    fn replace_draft(&mut self, rev: u64, hosts: Option<Vec<String>>) -> Result<()> {
        if self.rev != rev || self.snapshot.is_none() {
            return Err("来源已变化，请重新扫描".into());
        }
        self.invalidate();
        self.draft = hosts;
        Ok(())
    }
    fn invalidate(&mut self) {
        self.pending = None;
        self.recovery = None;
        self.snapshot = None;
        self.rev += 1;
    }
    fn stage(&mut self, c: Change, req: Request) -> Result<u64> {
        c.validate()?;
        self.serial += 1;
        let scope = req.scope()?;
        self.pending = Some((c, req, scope));
        Ok(self.serial)
    }
    fn take_confirmed(&mut self, rev: u64, token: u64) -> Result<(Change, Request, Scope)> {
        if self.rev != rev || self.serial != token {
            return Err("快照或预览已过期，请重新预览。".into());
        }
        self.pending.take().ok_or("请重新预览".into())
    }
    fn undo_at(&mut self, rev: u64) -> Result<bool> {
        if self.rev != rev || self.snapshot.is_none() {
            return Err("请重新扫描，再确认撤销。".into());
        }
        self.revert()
    }
    fn record(&mut self, c: Change) -> bool {
        let matched = c.matches(false);
        if c.file.ends_with(routes::STORE) && matched {
            self.draft = None;
        }
        self.undo.push(c);
        if self.undo.len() > 20 {
            self.undo.remove(0);
        }
        self.invalidate();
        matched
    }
    fn revert(&mut self) -> Result<bool> {
        let c = self.undo.last().ok_or("没有可撤销的操作")?;
        c.write(true)?;
        let matched = c.matches(true);
        self.undo.pop();
        self.invalidate();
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
fn recovery(rev: u64, action: Action, scope: Option<Scope>) -> Result<()> {
    let mut m = STATE.lock().map_err(|_| "请重启")?;
    if m.rev != rev || m.snapshot.is_none() {
        return Err("请重新扫描".into());
    }
    let slot = m.recovery.take().ok_or("请重新扫描")?;
    let result = slot.execute(m.undo.last(), action, scope.as_ref());
    m.invalidate();
    result.map_err(|_| "请重新扫描".into())
}
#[tauri::command]
fn undo(rev: u64) -> Result<bool> {
    let mut m = STATE.lock().map_err(|_| "请重启")?;
    m.undo_at(rev)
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
fn lab_ticket(plan: Vec<(String, Option<u16>)>, approved: bool) -> Result<u32> {
    bench::ticket(plan, approved)
}
#[tauri::command]
async fn benchmark(id: String, port: Option<u16>, ticket: u32) -> Result<bench::Sample> {
    tauri::async_runtime::spawn_blocking(move || bench::run(&id, port, ticket))
        .await
        .map_err(|_| "测速任务中断")?
}
#[tauri::command]
async fn quick_probe(ids: Vec<String>, port: Option<u16>) -> Result<Vec<probe::ProbeRow>> {
    tauri::async_runtime::spawn_blocking(move || probe::run(&ids, port))
        .await
        .map_err(|_| "连通性检测中断")?
}
#[tauri::command]
fn cancel() {
    bench::cancel()
}
#[cfg(not(test))]
fn confirm_exit(window: &tauri::Window) -> bool {
    use windows::{
        core::w,
        Win32::{
            Foundation::HWND,
            UI::WindowsAndMessaging::{
                MessageBoxW, IDYES, MB_DEFBUTTON2, MB_ICONWARNING, MB_YESNO,
            },
        },
    };
    // The native manager owns undo, even after a failed rescan or page reload.
    // Drop its lock before entering a Windows modal message loop.
    if STATE.lock().is_ok_and(|m| m.undo.is_empty()) {
        return true;
    }
    let Ok(handle) = window.hwnd() else {
        return false;
    };
    // SAFETY: this window is the live owner of the close request. Both strings
    // are static, NUL terminated and contain no file names or configuration.
    let prompt = w!("退出将清空本次运行的撤销记录。已写入的设置和单独保存的恢复点会保留。确认退出？\n\nExit and discard undo history? Settings and separately saved recovery points will remain.");
    unsafe {
        MessageBoxW(
            Some(HWND(handle.0 as _)),
            prompt,
            w!("FuckTUN"),
            MB_YESNO | MB_ICONWARNING | MB_DEFBUTTON2,
        ) == IDYES
    }
}
#[cfg(not(test))]
fn main() {
    if let Some(code) = doctor::dispatch() {
        std::process::exit(code);
    }
    tauri::Builder::default()
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if !confirm_exit(window) {
                    api.prevent_close()
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            project::choose_project,
            report::export_report,
            import_direct,
            discard_direct,
            scan,
            preview,
            apply,
            undo,
            recovery,
            verify,
            lab_ticket,
            benchmark,
            quick_probe,
            cancel
        ])
        .run(tauri::generate_context!())
        .expect("FuckTUN startup");
}
#[test]
#[ignore = "read-only local detection"]
fn local_scan() {
    let v = scan().unwrap();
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
    assert_eq!(m.rev, 1);
    assert_eq!(m.undo.len(), 1);
    assert!(m.revert().is_err());
    assert_eq!(m.undo.len(), 1);
    assert_eq!(std::fs::read_to_string(&file).unwrap(), "external");
    std::fs::write(&file, "ok").unwrap();
    assert!(m.undo_at(0).is_err());
    assert!(m.undo_at(1).is_err());
    assert_eq!(m.revert(), Ok(true));
    assert_eq!(m.rev, 2);
    assert!(m.undo.is_empty());
    assert!(!file.exists());
}
#[test]
fn confirmation_cannot_apply_another_preview() {
    let mut m = Manager::default();
    let stage = |m: &mut Manager, name: &str| {
        let c = Change {
            file: name.into(),
            before: None,
            after: "ok".into(),
            label: name.to_string(),
        };
        let req = serde_json::from_value(
            serde_json::json!({"tool":"npm","key":"proxy","value":null,"rev":0}),
        )
        .unwrap();
        m.stage(c, req).unwrap()
    };
    let first = stage(&mut m, "a");
    let second = stage(&mut m, "b");
    assert_ne!(first, second);
    assert!(m.take_confirmed(0, first).is_err());
    assert!(m.take_confirmed(1, second).is_err());
    assert_eq!(m.take_confirmed(0, second).unwrap().0.label, "b");
    assert!(m.take_confirmed(0, second).is_err());
}
