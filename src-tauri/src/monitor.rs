use crate::{
    config, guard, notifications, port_scanner, rules::RuleList, rules::RuleMatcher, tray,
};
use port_scanner::{HolderStatus, PortEntry, PortStatus, Protocol};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use sysinfo::System;
use tauri::{AppHandle, Emitter};
use tokio::time::{interval, Duration};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PortStatusEvent {
    pub entries: Vec<PortEntry>,
    pub has_conflict: bool,
    pub scanned_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConflictEvent {
    pub port: u16,
    pub pid: u32,
    pub process_name: String,
    pub process_path: Option<String>,
    pub process_cwd: Option<String>,
    pub auto_fixed: bool,
    pub protocol: String,
    pub ts: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrontendLogEvent {
    pub ts: String,
    pub port: u16,
    pub pid: Option<u32>,
    pub process_name: Option<String>,
    pub process_path: Option<String>,
    pub action: String,
    pub protocol: String,
}

pub type MonitorState = Arc<Mutex<bool>>;

#[derive(Clone)]
pub struct MonitorPaused(pub Arc<AtomicBool>);

pub fn new_state() -> MonitorState {
    Arc::new(Mutex::new(true))
}

pub fn new_paused_state() -> MonitorPaused {
    MonitorPaused(Arc::new(AtomicBool::new(false)))
}

#[derive(Clone)]
pub struct FrontendReady(pub Arc<AtomicBool>);

pub fn new_ready_state() -> FrontendReady {
    FrontendReady(Arc::new(AtomicBool::new(false)))
}

async fn wait_for_frontend(ready: &AtomicBool) {
    for _ in 0..100 {
        if ready.load(Ordering::Relaxed) {
            return;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    log::warn!("The main window did not report back within 10 s, watching starts anyway");
}

pub fn proto_str(p: &Protocol) -> String {
    match p {
        Protocol::Tcp => "tcp".into(),
        Protocol::Udp => "udp".into(),
    }
}

pub fn now() -> String {
    chrono::Utc::now().to_rfc3339()
}

pub fn emit_log(app: &AppHandle, event: FrontendLogEvent) {
    let _ = app.emit("log-event", event);
}

#[derive(Default)]
pub struct ConflictTracker {
    active: HashSet<(u16, u32)>,
    pending: HashSet<(u16, u32)>,
    refused: HashSet<(u16, u32)>,
    pulled: HashSet<(u16, u32)>,
}

impl ConflictTracker {
    pub fn update(&mut self, current: &[(u16, u32)]) -> Vec<(u16, u32)> {
        let now: HashSet<(u16, u32)> = current.iter().copied().collect();
        let started: Vec<(u16, u32)> = current
            .iter()
            .copied()
            .filter(|k| !self.active.contains(k))
            .collect();
        self.active = now.clone();
        self.pending.retain(|k| now.contains(k));
        self.refused.retain(|k| now.contains(k));
        self.pulled.retain(|k| now.contains(k));
        started
    }

    pub fn ask_once(&mut self, key: (u16, u32)) -> bool {
        self.pending.insert(key)
    }

    pub fn refuse_once(&mut self, key: (u16, u32)) -> bool {
        self.refused.insert(key)
    }

    pub fn pull_once(&mut self, key: (u16, u32)) -> bool {
        self.pulled.insert(key)
    }
}

fn conflict_event(entry: &PortEntry, h: &port_scanner::Holder, auto_fixed: bool) -> ConflictEvent {
    ConflictEvent {
        port: entry.port,
        pid: h.pid,
        process_name: h.process_name.clone().unwrap_or_else(|| "unknown".into()),
        process_path: h.process_path.clone(),
        process_cwd: h.process_cwd.clone(),
        auto_fixed,
        protocol: proto_str(&h.protocol),
        ts: now(),
    }
}

fn log_for(entry: &PortEntry, h: &port_scanner::Holder, action: &str) -> FrontendLogEvent {
    FrontendLogEvent {
        ts: now(),
        port: entry.port,
        pid: Some(h.pid),
        process_name: h.process_name.clone(),
        process_path: h.process_path.clone(),
        action: action.into(),
        protocol: proto_str(&h.protocol),
    }
}

pub fn status_event(entries: Vec<PortEntry>) -> PortStatusEvent {
    let has_conflict = entries.iter().any(|e| e.status == PortStatus::Conflict);
    PortStatusEvent {
        entries,
        has_conflict,
        scanned_at: now(),
    }
}

async fn tick_once(
    app: &AppHandle,
    settings: &config::Settings,
    sys: &mut System,
    matcher: &mut RuleMatcher,
    tracker: &mut ConflictTracker,
) {
    let entries = port_scanner::snapshot(settings, sys, matcher);
    let profile = config::active_profile(settings);
    let event = status_event(entries.clone());
    let conflicts = entries
        .iter()
        .filter(|e| e.status == PortStatus::Conflict)
        .count();
    let _ = app.emit("port-status-changed", &event);
    tray::update_tray_tooltip(app, conflicts);

    let current: Vec<(u16, u32)> = entries
        .iter()
        .flat_map(|e| {
            e.holders
                .iter()
                .filter(|h| h.status == HolderStatus::Conflict)
                .map(move |h| (e.port, h.pid))
        })
        .collect();
    let started: HashSet<(u16, u32)> = tracker.update(&current).into_iter().collect();
    let mut pulled_any = false;

    for entry in &entries {
        for h in entry
            .holders
            .iter()
            .filter(|h| h.status == HolderStatus::Conflict)
        {
            let key = (entry.port, h.pid);
            let name = h.process_name.clone().unwrap_or_else(|| "unknown".into());
            if started.contains(&key) {
                let _ = app.emit("conflict-detected", conflict_event(entry, h, false));
                notifications::notify_conflict(app, entry.port, &name, h.pid);
                emit_log(app, log_for(entry, h, "conflict_detected"));
            }
            if !profile.auto_fix.enabled {
                continue;
            }
            if let Some(reason) = &h.guard {
                if tracker.refuse_once(key) {
                    emit_log(app, log_for(entry, h, "refused"));
                    notifications::notify_refused(app, entry.port, &name, reason);
                }
                continue;
            }
            let blacklisted = h
                .rule
                .as_ref()
                .is_some_and(|r| r.list == RuleList::Blacklist);
            if !(blacklisted || !profile.auto_fix.require_confirmation) {
                if tracker.ask_once(key) {
                    let _ = app.emit(
                        "conflict-needs-confirmation",
                        conflict_event(entry, h, false),
                    );
                }
                continue;
            }
            if !tracker.pull_once(key) {
                continue;
            }
            let pid = h.pid;
            let other = settings.kill_other_users;
            let dbs = settings.kill_databases;
            let result =
                tauri::async_runtime::spawn_blocking(move || guard::kill_guarded(pid, other, dbs))
                    .await
                    .unwrap_or_else(|e| Err(e.to_string()));
            match result {
                Ok(_) => {
                    pulled_any = true;
                    let _ = app.emit("conflict-auto-fixed", conflict_event(entry, h, true));
                    emit_log(app, log_for(entry, h, "auto_killed"));
                    notifications::notify_auto_fixed(app, entry.port, &name, pid);
                    log::info!("Pulled {name} (PID {pid}) off port {}", entry.port);
                }
                Err(reason) => {
                    if tracker.refuse_once(key) {
                        emit_log(app, log_for(entry, h, "refused"));
                        notifications::notify_refused(app, entry.port, &name, &reason);
                    }
                    log::warn!("Could not pull PID {pid} off port {}: {reason}", entry.port);
                }
            }
        }
    }
    if pulled_any {
        let fresh = port_scanner::snapshot(settings, sys, matcher);
        let conflicts = fresh
            .iter()
            .filter(|e| e.status == PortStatus::Conflict)
            .count();
        let _ = app.emit("port-status-changed", status_event(fresh));
        tray::update_tray_tooltip(app, conflicts);
    }
}

pub async fn run_monitor(
    app: AppHandle,
    state: MonitorState,
    paused: Arc<AtomicBool>,
    ready: Arc<AtomicBool>,
) {
    wait_for_frontend(&ready).await;
    let mut settings = config::load();
    let mut last_interval_ms = settings.polling_interval_ms.max(250);
    let mut tick = interval(Duration::from_millis(last_interval_ms));
    let mut sys = System::new();
    let mut matcher = RuleMatcher::new();
    let mut tracker = ConflictTracker::default();
    let mut ticks: u32 = 0;

    loop {
        tick.tick().await;
        if let Ok(running) = state.lock() {
            if !*running {
                break;
            }
        }
        if paused.load(Ordering::Relaxed) {
            continue;
        }
        settings = config::load();
        let wanted = settings.polling_interval_ms.max(250);
        if wanted != last_interval_ms {
            last_interval_ms = wanted;
            tick = interval(Duration::from_millis(wanted));
        }
        ticks = ticks.wrapping_add(1);
        if ticks.is_multiple_of(600) {
            sys = System::new();
            matcher = RuleMatcher::new();
        }
        tick_once(&app, &settings, &mut sys, &mut matcher, &mut tracker).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_conflict_is_reported_once_until_it_clears() {
        let mut t = ConflictTracker::default();
        assert_eq!(t.update(&[(3000, 10)]), vec![(3000, 10)]);
        for _ in 0..5 {
            assert!(t.update(&[(3000, 10)]).is_empty());
        }
        assert!(t.update(&[]).is_empty());
        assert_eq!(t.update(&[(3000, 10)]), vec![(3000, 10)]);
    }

    #[test]
    fn two_held_ports_do_not_alternate() {
        let mut t = ConflictTracker::default();
        assert_eq!(t.update(&[(3000, 10), (8080, 11)]).len(), 2);
        for _ in 0..5 {
            assert!(t.update(&[(3000, 10), (8080, 11)]).is_empty());
        }
    }

    #[test]
    fn a_new_pid_on_the_same_port_is_a_new_conflict() {
        let mut t = ConflictTracker::default();
        t.update(&[(3000, 10)]);
        assert_eq!(t.update(&[(3000, 12)]), vec![(3000, 12)]);
    }

    #[test]
    fn confirmation_refusal_and_pull_happen_once_per_conflict() {
        let mut t = ConflictTracker::default();
        t.update(&[(3000, 10)]);
        assert!(t.ask_once((3000, 10)));
        assert!(!t.ask_once((3000, 10)));
        assert!(t.refuse_once((3000, 10)));
        assert!(!t.refuse_once((3000, 10)));
        assert!(t.pull_once((3000, 10)));
        assert!(!t.pull_once((3000, 10)));
        t.update(&[]);
        t.update(&[(3000, 10)]);
        assert!(t.ask_once((3000, 10)));
        assert!(t.pull_once((3000, 10)));
    }
}
