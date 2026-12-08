use std::time::{Duration, Instant};
use sysinfo::{
    Pid, ProcessRefreshKind, ProcessStatus, ProcessesToUpdate, Signal, System, UpdateKind,
};

const PROTECTED: &[&str] = &[
    "init",
    "launchd",
    "kernel_task",
    "kthreadd",
    "sshd",
    "sshd-session",
    "login",
    "agetty",
    "getty",
    "dbus-daemon",
    "dbus-broker",
    "polkitd",
    "networkmanager",
    "wpa_supplicant",
    "xorg",
    "xwayland",
    "gnome-shell",
    "gnome-session-binary",
    "kwin_wayland",
    "kwin_x11",
    "plasmashell",
    "ksmserver",
    "sddm",
    "gdm",
    "gdm-session-worker",
    "lightdm",
    "mutter",
    "pipewire",
    "wireplumber",
    "pulseaudio",
    "windowserver",
    "loginwindow",
    "coreaudiod",
    "mdnsresponder",
    "configd",
    "csrss",
    "wininit",
    "winlogon",
    "services",
    "lsass",
    "svchost",
    "smss",
    "system",
    "registry",
    "dwm",
    "explorer",
    "spoolsv",
    "dockerd",
    "containerd",
    "docker-proxy",
    "com.docker.backend",
    "com.docker.vpnkit",
    "vpnkit",
    "cupsd",
    "avahi-daemon",
    "chronyd",
    "ntpd",
    "rpcbind",
    "cron",
    "crond",
    "rsyslogd",
    "firewalld",
    "accounts-daemon",
    "upowerd",
    "udisksd",
];

const PROTECTED_PREFIXES: &[&str] = &["systemd", "containerd-shim"];

const DATABASES: &[&str] = &[
    "postgres",
    "postmaster",
    "mysqld",
    "mariadbd",
    "mongod",
    "mongos",
    "redis-server",
    "valkey-server",
    "memcached",
    "clickhouse-server",
    "cockroach",
    "influxd",
    "etcd",
    "rethinkdb",
];

#[derive(Debug, Clone, PartialEq)]
pub struct ProcessFacts {
    pub pid: u32,
    pub name: String,
    pub parent: Option<u32>,
    pub uid: Option<String>,
}

#[derive(Debug, Clone)]
pub struct GuardContext {
    pub own_pid: u32,
    pub own_parent: Option<u32>,
    pub own_uid: Option<String>,
    pub allow_other_users: bool,
    pub allow_databases: bool,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Refusal {
    SystemPid,
    OwnApp,
    ParentOfApp,
    KernelThread,
    Protected,
    Database,
    OtherUser,
    UnknownOwner,
}

impl Refusal {
    pub fn reason(&self) -> &'static str {
        match self {
            Refusal::SystemPid => "it is a core system process",
            Refusal::OwnApp => "it is ZPortGuard itself",
            Refusal::ParentOfApp => "it started ZPortGuard",
            Refusal::KernelThread => "it is part of the kernel",
            Refusal::Protected => "it is a system or desktop service",
            Refusal::Database => "it is a database (allow databases in Settings, Safety)",
            Refusal::OtherUser => "it belongs to another user (allow this in Settings, Safety)",
            Refusal::UnknownOwner => "its owner could not be read",
        }
    }
}

pub fn base_name(name: &str) -> String {
    let lower = name.trim().to_ascii_lowercase();
    lower
        .strip_suffix(".exe")
        .map(str::to_string)
        .unwrap_or(lower)
}

pub fn check(facts: &ProcessFacts, ctx: &GuardContext) -> Result<(), Refusal> {
    if facts.pid <= 1 {
        return Err(Refusal::SystemPid);
    }
    if facts.pid == ctx.own_pid {
        return Err(Refusal::OwnApp);
    }
    if Some(facts.pid) == ctx.own_parent {
        return Err(Refusal::ParentOfApp);
    }
    if cfg!(target_os = "linux") && (facts.pid == 2 || facts.parent == Some(2)) {
        return Err(Refusal::KernelThread);
    }
    let name = base_name(&facts.name);
    if PROTECTED.contains(&name.as_str()) || PROTECTED_PREFIXES.iter().any(|p| name.starts_with(p))
    {
        return Err(Refusal::Protected);
    }
    if !ctx.allow_databases && DATABASES.contains(&name.as_str()) {
        return Err(Refusal::Database);
    }
    if !ctx.allow_other_users {
        match (&facts.uid, &ctx.own_uid) {
            (Some(theirs), Some(ours)) if theirs != ours => return Err(Refusal::OtherUser),
            (None, _) => return Err(Refusal::UnknownOwner),
            _ => {}
        }
    }
    Ok(())
}

pub fn refresh_kind() -> ProcessRefreshKind {
    ProcessRefreshKind::nothing()
        .with_user(UpdateKind::OnlyIfNotSet)
        .with_exe(UpdateKind::OnlyIfNotSet)
        .with_cwd(UpdateKind::Always)
}

pub fn context(sys: &mut System, allow_other_users: bool, allow_databases: bool) -> GuardContext {
    let own = sysinfo::get_current_pid().ok();
    if let Some(own) = own {
        sys.refresh_processes_specifics(ProcessesToUpdate::Some(&[own]), false, refresh_kind());
    }
    let own_proc = own.and_then(|p| sys.process(p));
    GuardContext {
        own_pid: own.map(|p| p.as_u32()).unwrap_or(0),
        own_parent: own_proc.and_then(|p| p.parent()).map(|p| p.as_u32()),
        own_uid: own_proc.and_then(|p| p.user_id()).map(|u| format!("{u:?}")),
        allow_other_users,
        allow_databases,
    }
}

pub fn facts(sys: &System, pid: u32) -> Option<ProcessFacts> {
    sys.process(Pid::from_u32(pid)).map(|p| ProcessFacts {
        pid,
        name: p.name().to_string_lossy().to_string(),
        parent: p.parent().map(|x| x.as_u32()),
        uid: p.user_id().map(|u| format!("{u:?}")),
    })
}

#[derive(Debug, Clone, PartialEq)]
pub struct KillOutcome {
    pub pid: u32,
    pub name: String,
    pub forced: bool,
}

fn gone(sys: &mut System, pid: Pid) -> bool {
    sys.refresh_processes_specifics(
        ProcessesToUpdate::Some(&[pid]),
        true,
        ProcessRefreshKind::nothing(),
    );
    match sys.process(pid) {
        None => true,
        Some(p) => matches!(p.status(), ProcessStatus::Zombie | ProcessStatus::Dead),
    }
}

fn wait_until_gone(sys: &mut System, pid: Pid, limit: Duration) -> bool {
    let start = Instant::now();
    loop {
        if gone(sys, pid) {
            return true;
        }
        if start.elapsed() >= limit {
            return false;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
}

pub fn kill_guarded(
    pid: u32,
    allow_other_users: bool,
    allow_databases: bool,
) -> Result<KillOutcome, String> {
    let mut sys = System::new();
    let ctx = context(&mut sys, allow_other_users, allow_databases);
    let spid = Pid::from_u32(pid);
    sys.refresh_processes_specifics(ProcessesToUpdate::Some(&[spid]), true, refresh_kind());
    let facts = facts(&sys, pid).ok_or_else(|| format!("PID {pid} is no longer running."))?;
    check(&facts, &ctx).map_err(|r| {
        format!(
            "{} (PID {pid}) was left running because {}.",
            facts.name,
            r.reason()
        )
    })?;

    let process = sys
        .process(spid)
        .ok_or_else(|| format!("PID {pid} is no longer running."))?;
    let asked = match process.kill_with(Signal::Term) {
        Some(true) => true,
        Some(false) => {
            return Err(format!(
                "{} (PID {pid}) could not be stopped. You may not have permission.",
                facts.name
            ))
        }
        None => false,
    };
    if asked && wait_until_gone(&mut sys, spid, Duration::from_millis(1500)) {
        return Ok(KillOutcome {
            pid,
            name: facts.name,
            forced: false,
        });
    }
    if let Some(process) = sys.process(spid) {
        let sent = process.kill_with(Signal::Kill).unwrap_or(false) || process.kill();
        if !sent {
            return Err(format!("{} (PID {pid}) could not be stopped.", facts.name));
        }
    }
    if wait_until_gone(&mut sys, spid, Duration::from_millis(1000)) {
        Ok(KillOutcome {
            pid,
            name: facts.name,
            forced: asked,
        })
    } else {
        Err(format!("{} (PID {pid}) is still running.", facts.name))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ctx() -> GuardContext {
        GuardContext {
            own_pid: 4242,
            own_parent: Some(4000),
            own_uid: Some("Uid(1000)".into()),
            allow_other_users: false,
            allow_databases: false,
        }
    }

    fn proc(pid: u32, name: &str, uid: &str) -> ProcessFacts {
        ProcessFacts {
            pid,
            name: name.into(),
            parent: Some(4000 + 1),
            uid: Some(uid.into()),
        }
    }

    #[test]
    fn refuses_pid_zero_and_one() {
        assert_eq!(
            check(&proc(1, "node", "Uid(1000)"), &ctx()),
            Err(Refusal::SystemPid)
        );
        assert_eq!(
            check(&proc(0, "node", "Uid(1000)"), &ctx()),
            Err(Refusal::SystemPid)
        );
    }

    #[test]
    fn refuses_own_pid_and_parent() {
        assert_eq!(
            check(&proc(4242, "zportguard", "Uid(1000)"), &ctx()),
            Err(Refusal::OwnApp)
        );
        assert_eq!(
            check(&proc(4000, "bash", "Uid(1000)"), &ctx()),
            Err(Refusal::ParentOfApp)
        );
    }

    #[test]
    fn refuses_protected_names() {
        for name in [
            "systemd",
            "systemd-resolved",
            "sshd",
            "svchost.exe",
            "LSASS.EXE",
            "dockerd",
            "launchd",
            "Xorg",
        ] {
            assert_eq!(
                check(&proc(900, name, "Uid(1000)"), &ctx()),
                Err(Refusal::Protected),
                "{name}"
            );
        }
        assert!(check(&proc(900, "node", "Uid(1000)"), &ctx()).is_ok());
    }

    #[test]
    fn databases_need_an_opt_in() {
        assert_eq!(
            check(&proc(900, "postgres", "Uid(1000)"), &ctx()),
            Err(Refusal::Database)
        );
        let mut c = ctx();
        c.allow_databases = true;
        assert!(check(&proc(900, "postgres", "Uid(1000)"), &c).is_ok());
    }

    #[test]
    fn other_users_need_an_opt_in() {
        assert_eq!(
            check(&proc(900, "node", "Uid(0)"), &ctx()),
            Err(Refusal::OtherUser)
        );
        assert_eq!(
            check(&proc(900, "node", "Uid(1001)"), &ctx()),
            Err(Refusal::OtherUser)
        );
        let mut unknown = proc(900, "node", "Uid(1000)");
        unknown.uid = None;
        assert_eq!(check(&unknown, &ctx()), Err(Refusal::UnknownOwner));
        let mut c = ctx();
        c.allow_other_users = true;
        assert!(check(&proc(900, "node", "Uid(0)"), &c).is_ok());
        assert_eq!(
            check(&proc(900, "sshd", "Uid(0)"), &c),
            Err(Refusal::Protected)
        );
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn kernel_threads_are_refused() {
        let mut k = proc(57, "kworker/0:1", "Uid(0)");
        k.parent = Some(2);
        assert_eq!(check(&k, &ctx()), Err(Refusal::KernelThread));
    }

    #[test]
    fn the_running_test_process_is_refused_for_real() {
        let own = sysinfo::get_current_pid().unwrap().as_u32();
        let err = kill_guarded(own, true, true).unwrap_err();
        assert!(err.contains("ZPortGuard itself"), "{err}");
    }

    #[cfg(unix)]
    #[test]
    fn a_child_process_is_stopped_with_term_first() {
        let mut child = std::process::Command::new("sleep")
            .arg("30")
            .spawn()
            .unwrap();
        let pid = child.id();
        let reaper = std::thread::spawn(move || child.wait().unwrap());
        let out = kill_guarded(pid, false, false).unwrap();
        assert_eq!(out.pid, pid);
        if cfg!(target_os = "linux") {
            assert!(!out.forced);
        }
        assert!(!reaper.join().unwrap().success());
    }
}
