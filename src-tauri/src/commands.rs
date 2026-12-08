use crate::{
    config, guard,
    monitor::{self, FrontendLogEvent, FrontendReady, MonitorPaused, PortStatusEvent},
    port_scanner::{self, SocketMap},
    rules::{ProcessView, RuleList, RuleMatcher},
    tray,
};
use std::sync::atomic::Ordering;
use sysinfo::System;
use tauri::{AppHandle, Emitter, State};

fn saved(app: &AppHandle, settings: config::Settings) -> Result<config::Settings, String> {
    config::save(&settings).map_err(|e| e.to_string())?;
    let _ = app.emit("settings-changed", &settings);
    Ok(settings)
}

#[tauri::command]
pub fn get_port_status(ports: Vec<u16>) -> Vec<port_scanner::PortEntry> {
    let settings = config::load();
    port_scanner::snapshot_for(
        &settings,
        &ports,
        &mut System::new(),
        &mut RuleMatcher::new(),
    )
}

#[tauri::command]
pub fn get_watched_ports() -> PortStatusEvent {
    let settings = config::load();
    let entries = port_scanner::snapshot(&settings, &mut System::new(), &mut RuleMatcher::new());
    monitor::status_event(entries)
}

pub fn check_pull(
    settings: &config::Settings,
    map: &SocketMap,
    port: u16,
    pid: u32,
    name: &str,
    path: &str,
) -> Result<(), String> {
    if !map.holds(port, pid) {
        return Err(format!(
            "PID {pid} no longer holds port {port}. Nothing was stopped."
        ));
    }
    let profile = config::active_profile(settings);
    let view = ProcessView { port, name, path };
    if let Some(rule) =
        RuleMatcher::new().first_match(&profile.whitelist, RuleList::Whitelist, &view)
    {
        return Err(format!(
            "{name} is on the whitelist of {} (rule \"{}\"), so it was left running.",
            profile.name, rule.process_name
        ));
    }
    Ok(())
}

#[tauri::command]
pub async fn kill_port(port: u16, pid: u32, app: AppHandle) -> Result<String, String> {
    let settings = config::load();
    let map = SocketMap::read();
    let mut sys = System::new();
    port_scanner::refresh_for(&mut sys, &[pid]);
    let info = port_scanner::proc_info(&sys, pid).unwrap_or_default();
    let path = info.exe.clone().unwrap_or_default();
    check_pull(&settings, &map, port, pid, &info.name, &path)?;
    let other = settings.kill_other_users;
    let dbs = settings.kill_databases;
    let outcome =
        tauri::async_runtime::spawn_blocking(move || guard::kill_guarded(pid, other, dbs))
            .await
            .map_err(|e| e.to_string())??;
    let protocol = if map.tcp.get(&port).is_some_and(|s| s.pids.contains(&pid)) {
        "tcp"
    } else {
        "udp"
    };
    monitor::emit_log(
        &app,
        FrontendLogEvent {
            ts: monitor::now(),
            port,
            pid: Some(pid),
            process_name: Some(outcome.name.clone()),
            process_path: info.exe,
            action: "user_killed".into(),
            protocol: protocol.into(),
        },
    );
    Ok(format!(
        "Stopped {} (PID {pid}). Port {port} is free.",
        outcome.name
    ))
}

#[tauri::command]
pub fn get_settings() -> config::Settings {
    config::load()
}

#[tauri::command]
pub fn update_settings(settings: config::Settings, app: AppHandle) -> Result<(), String> {
    config::validate(&settings)?;
    saved(&app, settings).map(|_| ())
}

#[tauri::command]
pub fn add_port(
    port: u16,
    label: Option<String>,
    protocol: Option<config::PortProtocol>,
    app: AppHandle,
) -> Result<config::Settings, String> {
    if port == 0 {
        return Err("Port 0 cannot be watched.".into());
    }
    let mut settings = config::load();
    let label = label
        .map(|l| l.trim().to_string())
        .filter(|l| !l.is_empty());
    config::add_port(
        &mut settings,
        config::PortConfig::new(port, label, protocol.unwrap_or(config::PortProtocol::Tcp)),
    );
    saved(&app, settings)
}

#[tauri::command]
pub fn remove_port(port: u16, app: AppHandle) -> Result<config::Settings, String> {
    let mut settings = config::load();
    config::remove_port(&mut settings, port);
    saved(&app, settings)
}

#[tauri::command]
pub fn set_active_profile(profile_id: String, app: AppHandle) -> Result<config::Settings, String> {
    let mut settings = config::load();
    if !settings.profiles.iter().any(|p| p.id == profile_id) {
        return Err(format!("Profile '{profile_id}' was not found."));
    }
    settings.active_profile = profile_id;
    saved(&app, settings)
}

#[tauri::command]
pub fn set_auto_fix(
    profile_id: String,
    enabled: bool,
    require_confirmation: Option<bool>,
    app: AppHandle,
) -> Result<config::Settings, String> {
    let mut settings = config::load();
    let profile = settings
        .profiles
        .iter_mut()
        .find(|p| p.id == profile_id)
        .ok_or_else(|| format!("Profile '{profile_id}' was not found."))?;
    profile.auto_fix.enabled = enabled;
    if let Some(c) = require_confirmation {
        profile.auto_fix.require_confirmation = c;
    }
    saved(&app, settings)
}

#[tauri::command]
pub fn get_active_ports() -> Vec<u16> {
    config::active_ports(&config::load())
}

#[tauri::command]
pub fn update_port_project(
    port: u16,
    project_name: Option<String>,
    project_path: Option<String>,
    app: AppHandle,
) -> Result<config::Settings, String> {
    let mut settings = config::load();
    if let Some(p) = settings.ports.iter_mut().find(|p| p.port == port) {
        p.project_name = project_name;
        p.project_path = project_path;
    }
    saved(&app, settings)
}

#[tauri::command]
pub fn update_port_protocol(
    port: u16,
    protocol: config::PortProtocol,
    app: AppHandle,
) -> Result<config::Settings, String> {
    let mut settings = config::load();
    if let Some(p) = settings.ports.iter_mut().find(|p| p.port == port) {
        p.protocol = protocol;
    }
    saved(&app, settings)
}

#[tauri::command]
pub fn scan_all_active_ports() -> Vec<port_scanner::PortEntry> {
    port_scanner::scan_all_active()
}

#[tauri::command]
pub fn pause_monitor(state: State<'_, MonitorPaused>, app: AppHandle) {
    state.0.store(true, Ordering::Relaxed);
    let _ = app.emit("monitor-paused", true);
}

#[tauri::command]
pub fn resume_monitor(state: State<'_, MonitorPaused>, app: AppHandle) {
    state.0.store(false, Ordering::Relaxed);
    let _ = app.emit("monitor-paused", false);
}

#[tauri::command]
pub fn is_monitor_paused(state: State<'_, MonitorPaused>) -> bool {
    state.0.load(Ordering::Relaxed)
}

#[tauri::command]
pub fn frontend_ready(state: State<'_, FrontendReady>) {
    state.0.store(true, Ordering::Relaxed);
}

#[tauri::command]
pub fn open_main(view: Option<String>, app: AppHandle) {
    tray::show_main(&app, view);
}

#[tauri::command]
pub fn log_user_dismissed(
    port: u16,
    pid: u32,
    protocol: String,
    process_name: Option<String>,
    app: AppHandle,
) {
    monitor::emit_log(
        &app,
        FrontendLogEvent {
            ts: monitor::now(),
            port,
            pid: Some(pid),
            process_name,
            process_path: None,
            action: "dismissed".into(),
            protocol,
        },
    );
}

#[tauri::command]
pub fn debug_spawn_port_holder(port: u16, protocol: Option<String>) -> Result<u32, String> {
    if !cfg!(debug_assertions) {
        return Err("Debug tools only exist in development builds.".into());
    }
    let proto = protocol.as_deref().unwrap_or("tcp");
    let script = if proto == "udp" {
        format!(
            "import socket,time; s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); \
             s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1); \
             s.bind(('127.0.0.1',{port})); time.sleep(30)"
        )
    } else {
        format!(
            "import socket,time; s=socket.socket(socket.AF_INET,socket.SOCK_STREAM); \
             s.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1); \
             s.bind(('127.0.0.1',{port})); s.listen(1); time.sleep(30)"
        )
    };
    std::process::Command::new("python3")
        .args(["-c", &script])
        .spawn()
        .map(|child| child.id())
        .map_err(|e| format!("Could not start python3: {e}. Is python3 installed?"))
}

#[tauri::command]
pub fn debug_emit_log_event(app: AppHandle) -> Result<(), String> {
    if !cfg!(debug_assertions) {
        return Err("Debug tools only exist in development builds.".into());
    }
    monitor::emit_log(
        &app,
        FrontendLogEvent {
            ts: monitor::now(),
            port: 19999,
            pid: Some(99999),
            process_name: Some("debug-proc".into()),
            process_path: None,
            action: "conflict_detected".into(),
            protocol: "tcp".into(),
        },
    );
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{MatchType, RuleEntry};
    use crate::port_scanner::{Protocol, SocketRecord};

    fn map(port: u16, pid: u32) -> SocketMap {
        SocketMap::from_records(vec![SocketRecord {
            protocol: Protocol::Tcp,
            port,
            listening: true,
            pids: vec![pid],
        }])
    }

    #[test]
    fn pulling_a_pid_that_no_longer_holds_the_port_is_refused() {
        let s = config::Settings::default();
        let err = check_pull(&s, &map(3000, 222), 3000, 111, "node", "/usr/bin/node").unwrap_err();
        assert!(err.contains("no longer holds"), "{err}");
        assert!(check_pull(&s, &map(3000, 111), 3000, 111, "node", "/usr/bin/node").is_ok());
    }

    #[test]
    fn whitelisted_processes_are_not_pulled_by_hand_either() {
        let mut s = config::Settings::default();
        s.profiles[0].whitelist.push(RuleEntry {
            process_name: "node".into(),
            port: None,
            note: None,
            match_type: MatchType::Exact,
        });
        let err = check_pull(&s, &map(3000, 111), 3000, 111, "node", "/usr/bin/node").unwrap_err();
        assert!(err.contains("whitelist"), "{err}");
    }
}
