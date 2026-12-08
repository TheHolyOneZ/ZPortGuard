use crate::config::{self, PortConfig, PortProtocol, Profile, Settings};
use crate::guard::{self, GuardContext};
use crate::rules::{MatchedRule, ProcessView, RuleList, RuleMatcher};
use netstat2::{get_sockets_info, AddressFamilyFlags, ProtocolFlags, ProtocolSocketInfo, TcpState};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap};
use sysinfo::{Pid, ProcessesToUpdate, System};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Protocol {
    Tcp,
    Udp,
}

fn default_protocol() -> Protocol {
    Protocol::Tcp
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum PortState {
    Clear,
    InUse,
    Unknown,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum PortStatus {
    Clear,
    Owned,
    Whitelisted,
    Conflict,
    Hidden,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum HolderStatus {
    Owned,
    Whitelisted,
    Conflict,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Holder {
    pub pid: u32,
    pub process_name: Option<String>,
    pub process_path: Option<String>,
    pub process_cwd: Option<String>,
    pub protocol: Protocol,
    pub status: HolderStatus,
    pub rule: Option<MatchedRule>,
    pub guard: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PortEntry {
    pub port: u16,
    pub pid: Option<u32>,
    pub process_name: Option<String>,
    pub process_path: Option<String>,
    pub process_cwd: Option<String>,
    pub state: PortState,
    #[serde(default = "default_protocol")]
    pub protocol: Protocol,
    #[serde(default = "default_status")]
    pub status: PortStatus,
    #[serde(default)]
    pub holders: Vec<Holder>,
}

fn default_status() -> PortStatus {
    PortStatus::Clear
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct Sockets {
    pub pids: BTreeSet<u32>,
    pub hidden: bool,
}

#[derive(Debug, Clone, Default)]
pub struct SocketMap {
    pub tcp: HashMap<u16, Sockets>,
    pub udp: HashMap<u16, Sockets>,
}

pub struct SocketRecord {
    pub protocol: Protocol,
    pub port: u16,
    pub listening: bool,
    pub pids: Vec<u32>,
}

impl SocketMap {
    pub fn from_records(records: impl IntoIterator<Item = SocketRecord>) -> Self {
        let mut map = SocketMap::default();
        for r in records {
            let target = match r.protocol {
                Protocol::Tcp if !r.listening => continue,
                Protocol::Tcp => &mut map.tcp,
                Protocol::Udp => &mut map.udp,
            };
            let slot = target.entry(r.port).or_default();
            if r.pids.is_empty() {
                slot.hidden = true;
            }
            slot.pids.extend(r.pids);
        }
        map
    }

    pub fn read() -> Self {
        let af = AddressFamilyFlags::IPV4 | AddressFamilyFlags::IPV6;
        let proto = ProtocolFlags::TCP | ProtocolFlags::UDP;
        match get_sockets_info(af, proto) {
            Ok(sockets) => {
                SocketMap::from_records(sockets.into_iter().map(
                    |si| match si.protocol_socket_info {
                        ProtocolSocketInfo::Tcp(tcp) => SocketRecord {
                            protocol: Protocol::Tcp,
                            port: tcp.local_port,
                            listening: tcp.state == TcpState::Listen,
                            pids: si.associated_pids,
                        },
                        ProtocolSocketInfo::Udp(udp) => SocketRecord {
                            protocol: Protocol::Udp,
                            port: udp.local_port,
                            listening: true,
                            pids: si.associated_pids,
                        },
                    },
                ))
            }
            Err(e) => {
                log::warn!("reading sockets failed: {e}");
                SocketMap::default()
            }
        }
    }

    pub fn for_port(&self, port: u16, protocol: &PortProtocol) -> Vec<(Protocol, &Sockets)> {
        let mut out = Vec::new();
        if matches!(protocol, PortProtocol::Tcp | PortProtocol::Both) {
            if let Some(s) = self.tcp.get(&port) {
                out.push((Protocol::Tcp, s));
            }
        }
        if matches!(protocol, PortProtocol::Udp | PortProtocol::Both) {
            if let Some(s) = self.udp.get(&port) {
                out.push((Protocol::Udp, s));
            }
        }
        out
    }

    pub fn pids_for(&self, ports: &[u16], settings: &Settings) -> Vec<u32> {
        let mut set = BTreeSet::new();
        for &port in ports {
            let proto = port_protocol(settings, port);
            for (_, s) in self.for_port(port, &proto) {
                set.extend(s.pids.iter().copied());
            }
        }
        set.into_iter().collect()
    }

    pub fn holds(&self, port: u16, pid: u32) -> bool {
        self.tcp.get(&port).is_some_and(|s| s.pids.contains(&pid))
            || self.udp.get(&port).is_some_and(|s| s.pids.contains(&pid))
    }
}

#[derive(Debug, Clone, Default)]
pub struct ProcInfo {
    pub name: String,
    pub exe: Option<String>,
    pub cwd: Option<String>,
    pub parent: Option<u32>,
    pub uid: Option<String>,
}

pub fn proc_info(sys: &System, pid: u32) -> Option<ProcInfo> {
    sys.process(Pid::from_u32(pid)).map(|p| ProcInfo {
        name: p.name().to_string_lossy().to_string(),
        exe: p.exe().map(|e| e.to_string_lossy().to_string()),
        cwd: p.cwd().map(|c| c.to_string_lossy().to_string()),
        parent: p.parent().map(|x| x.as_u32()),
        uid: p.user_id().map(|u| format!("{u:?}")),
    })
}

pub fn port_protocol(settings: &Settings, port: u16) -> PortProtocol {
    settings
        .ports
        .iter()
        .find(|p| p.port == port)
        .map(|p| p.protocol.clone())
        .unwrap_or(PortProtocol::Tcp)
}

fn norm(path: &str) -> String {
    path.replace('\\', "/").trim_end_matches('/').to_lowercase()
}

fn inside(path: &str, root: &str) -> bool {
    let p = norm(path);
    let r = norm(root);
    !r.is_empty() && (p == r || p.starts_with(&format!("{r}/")))
}

pub fn is_expected_owner(cfg: Option<&PortConfig>, info: &ProcInfo) -> bool {
    let Some(cfg) = cfg else { return false };
    if let Some(expected) = cfg
        .expected_process
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        if guard::base_name(&info.name) == guard::base_name(expected) {
            return true;
        }
    }
    if let Some(root) = cfg
        .project_path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        let root = config::expand_home(root);
        if info.cwd.as_deref().is_some_and(|c| inside(c, &root)) {
            return true;
        }
        if info.exe.as_deref().is_some_and(|e| inside(e, &root)) {
            return true;
        }
    }
    false
}

pub struct Evaluator<'a> {
    pub settings: &'a Settings,
    pub profile: &'a Profile,
    pub guard: &'a GuardContext,
    pub matcher: &'a mut RuleMatcher,
}

impl Evaluator<'_> {
    pub fn holder(
        &mut self,
        port: u16,
        pid: u32,
        protocol: Protocol,
        info: Option<ProcInfo>,
    ) -> Holder {
        let info = info.unwrap_or_default();
        let cfg = self.settings.ports.iter().find(|p| p.port == port);
        let path = info.exe.clone().unwrap_or_default();
        let view = ProcessView {
            port,
            name: &info.name,
            path: &path,
        };
        let white = self
            .matcher
            .first_match(&self.profile.whitelist, RuleList::Whitelist, &view);
        let black = self
            .matcher
            .first_match(&self.profile.blacklist, RuleList::Blacklist, &view);
        let status = if is_expected_owner(cfg, &info) {
            HolderStatus::Owned
        } else if white.is_some() {
            HolderStatus::Whitelisted
        } else {
            HolderStatus::Conflict
        };
        let facts = guard::ProcessFacts {
            pid,
            name: info.name.clone(),
            parent: info.parent,
            uid: info.uid.clone(),
        };
        let guard = guard::check(&facts, self.guard)
            .err()
            .map(|r| r.reason().to_string());
        Holder {
            pid,
            process_name: (!info.name.is_empty()).then(|| info.name.clone()),
            process_path: info.exe,
            process_cwd: info.cwd,
            protocol,
            status,
            rule: white.or(black),
            guard,
        }
    }

    pub fn entry(
        &mut self,
        port: u16,
        map: &SocketMap,
        lookup: &dyn Fn(u32) -> Option<ProcInfo>,
    ) -> PortEntry {
        let proto = port_protocol(self.settings, port);
        let sockets = map.for_port(port, &proto);
        let mut holders = Vec::new();
        let mut hidden = false;
        let mut first_proto = match proto {
            PortProtocol::Udp => Protocol::Udp,
            _ => Protocol::Tcp,
        };
        for (i, (p, s)) in sockets.iter().enumerate() {
            if i == 0 {
                first_proto = p.clone();
            }
            hidden |= s.hidden;
            for &pid in &s.pids {
                if holders.iter().any(|h: &Holder| h.pid == pid) {
                    continue;
                }
                holders.push(self.holder(port, pid, p.clone(), lookup(pid)));
            }
        }
        let status = if holders.iter().any(|h| h.status == HolderStatus::Conflict) {
            PortStatus::Conflict
        } else if holders.is_empty() && hidden {
            PortStatus::Hidden
        } else if holders.is_empty() {
            PortStatus::Clear
        } else if holders
            .iter()
            .any(|h| h.status == HolderStatus::Whitelisted)
        {
            PortStatus::Whitelisted
        } else {
            PortStatus::Owned
        };
        let primary = holders
            .iter()
            .find(|h| h.status == HolderStatus::Conflict)
            .or_else(|| holders.first())
            .cloned();
        PortEntry {
            port,
            pid: primary.as_ref().map(|h| h.pid),
            process_name: primary.as_ref().and_then(|h| h.process_name.clone()),
            process_path: primary.as_ref().and_then(|h| h.process_path.clone()),
            process_cwd: primary.as_ref().and_then(|h| h.process_cwd.clone()),
            state: match status {
                PortStatus::Clear => PortState::Clear,
                PortStatus::Hidden => PortState::Unknown,
                _ => PortState::InUse,
            },
            protocol: primary.map(|h| h.protocol).unwrap_or(first_proto),
            status,
            holders,
        }
    }
}

pub fn refresh_for(sys: &mut System, pids: &[u32]) {
    if pids.is_empty() {
        return;
    }
    let list: Vec<Pid> = pids.iter().map(|&p| Pid::from_u32(p)).collect();
    sys.refresh_processes_specifics(ProcessesToUpdate::Some(&list), true, guard::refresh_kind());
}

pub fn snapshot(
    settings: &Settings,
    sys: &mut System,
    matcher: &mut RuleMatcher,
) -> Vec<PortEntry> {
    snapshot_for(settings, &config::active_ports(settings), sys, matcher)
}

pub fn snapshot_for(
    settings: &Settings,
    ports: &[u16],
    sys: &mut System,
    matcher: &mut RuleMatcher,
) -> Vec<PortEntry> {
    let map = SocketMap::read();
    refresh_for(sys, &map.pids_for(ports, settings));
    let ctx = guard::context(sys, settings.kill_other_users, settings.kill_databases);
    let profile = config::active_profile(settings);
    let sys_ref: &System = sys;
    let lookup = |pid: u32| proc_info(sys_ref, pid);
    let mut ev = Evaluator {
        settings,
        profile,
        guard: &ctx,
        matcher,
    };
    ports
        .iter()
        .map(|&port| ev.entry(port, &map, &lookup))
        .collect()
}

pub fn get_port_entry(port: u16) -> Option<PortEntry> {
    let mut settings = config::load();
    if !settings.ports.iter().any(|p| p.port == port) {
        settings
            .ports
            .push(PortConfig::new(port, None, PortProtocol::Both));
    }
    let map = SocketMap::read();
    let mut sys = System::new();
    refresh_for(&mut sys, &map.pids_for(&[port], &settings));
    let ctx = guard::context(&mut sys, settings.kill_other_users, settings.kill_databases);
    let profile = config::active_profile(&settings).clone();
    let mut matcher = RuleMatcher::new();
    let lookup = |pid: u32| proc_info(&sys, pid);
    let mut ev = Evaluator {
        settings: &settings,
        profile: &profile,
        guard: &ctx,
        matcher: &mut matcher,
    };
    let entry = ev.entry(port, &map, &lookup);
    (entry.status != PortStatus::Clear).then_some(entry)
}

pub fn scan_all_active() -> Vec<PortEntry> {
    let map = SocketMap::read();
    let mut sys = System::new();
    let all: Vec<u32> = map
        .tcp
        .values()
        .chain(map.udp.values())
        .flat_map(|s| s.pids.iter().copied())
        .collect::<BTreeSet<_>>()
        .into_iter()
        .collect();
    refresh_for(&mut sys, &all);
    let mut rows = Vec::new();
    for (proto, table) in [(Protocol::Tcp, &map.tcp), (Protocol::Udp, &map.udp)] {
        let mut ports: Vec<_> = table.iter().collect();
        ports.sort_by_key(|(p, _)| **p);
        for (&port, sockets) in ports {
            if sockets.pids.is_empty() {
                rows.push(PortEntry {
                    port,
                    pid: None,
                    process_name: None,
                    process_path: None,
                    process_cwd: None,
                    state: PortState::Unknown,
                    protocol: proto.clone(),
                    status: PortStatus::Hidden,
                    holders: vec![],
                });
            }
            for &pid in &sockets.pids {
                let info = proc_info(&sys, pid);
                rows.push(PortEntry {
                    port,
                    pid: Some(pid),
                    process_name: info.as_ref().map(|i| i.name.clone()),
                    process_path: info.as_ref().and_then(|i| i.exe.clone()),
                    process_cwd: info.as_ref().and_then(|i| i.cwd.clone()),
                    state: PortState::InUse,
                    protocol: proto.clone(),
                    status: PortStatus::Conflict,
                    holders: vec![],
                });
            }
        }
    }
    rows
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{MatchType, RuleEntry};

    fn rec(protocol: Protocol, port: u16, listening: bool, pids: &[u32]) -> SocketRecord {
        SocketRecord {
            protocol,
            port,
            listening,
            pids: pids.to_vec(),
        }
    }

    fn ctx() -> GuardContext {
        GuardContext {
            own_pid: 1,
            own_parent: None,
            own_uid: Some("Uid(1000)".into()),
            allow_other_users: false,
            allow_databases: false,
        }
    }

    fn info(name: &str, exe: &str, cwd: &str) -> ProcInfo {
        ProcInfo {
            name: name.into(),
            exe: Some(exe.into()),
            cwd: Some(cwd.into()),
            parent: Some(77),
            uid: Some("Uid(1000)".into()),
        }
    }

    #[test]
    fn only_listening_tcp_sockets_count_and_all_pids_are_kept() {
        let map = SocketMap::from_records(vec![
            rec(Protocol::Tcp, 3000, true, &[10]),
            rec(Protocol::Tcp, 3000, true, &[11]),
            rec(Protocol::Tcp, 5173, false, &[12]),
            rec(Protocol::Udp, 5353, true, &[13]),
            rec(Protocol::Tcp, 8080, true, &[]),
        ]);
        assert_eq!(
            map.tcp[&3000].pids.iter().copied().collect::<Vec<_>>(),
            vec![10, 11]
        );
        assert!(!map.tcp.contains_key(&5173));
        assert!(map.udp.contains_key(&5353));
        assert!(map.tcp[&8080].hidden);
        assert!(map.holds(3000, 11));
        assert!(!map.holds(5173, 12));
    }

    fn eval(
        settings: &Settings,
        map: &SocketMap,
        procs: HashMap<u32, ProcInfo>,
        port: u16,
    ) -> PortEntry {
        let mut matcher = RuleMatcher::new();
        let profile = config::active_profile(settings).clone();
        let g = ctx();
        let lookup = move |pid: u32| procs.get(&pid).cloned();
        let mut ev = Evaluator {
            settings,
            profile: &profile,
            guard: &g,
            matcher: &mut matcher,
        };
        ev.entry(port, map, &lookup)
    }

    #[test]
    fn a_holder_working_in_the_project_folder_is_owned() {
        let mut s = Settings::default();
        s.ports[0].project_path = Some("/home/me/code/shop".into());
        let map = SocketMap::from_records(vec![rec(Protocol::Tcp, 3000, true, &[500])]);
        let procs = HashMap::from([(500, info("node", "/usr/bin/node", "/home/me/code/shop/web"))]);
        let e = eval(&s, &map, procs, 3000);
        assert_eq!(e.status, PortStatus::Owned);
        let other = HashMap::from([(500, info("node", "/usr/bin/node", "/home/me/code/shopping"))]);
        assert_eq!(eval(&s, &map, other, 3000).status, PortStatus::Conflict);
    }

    #[test]
    fn an_expected_process_name_is_owned() {
        let mut s = Settings::default();
        s.ports[1].expected_process = Some("vite".into());
        let map = SocketMap::from_records(vec![rec(Protocol::Tcp, 5173, true, &[501])]);
        let procs = HashMap::from([(501, info("vite", "/x/vite", "/tmp"))]);
        assert_eq!(eval(&s, &map, procs, 5173).status, PortStatus::Owned);
    }

    #[test]
    fn whitelist_and_blacklist_come_back_with_the_entry() {
        let mut s = Settings::default();
        s.profiles[0].whitelist.push(RuleEntry {
            process_name: "postgres".into(),
            port: None,
            note: None,
            match_type: MatchType::Exact,
        });
        s.profiles[0].blacklist.push(RuleEntry {
            process_name: "python*".into(),
            port: None,
            note: None,
            match_type: MatchType::Glob,
        });
        let map = SocketMap::from_records(vec![
            rec(Protocol::Tcp, 3000, true, &[600]),
            rec(Protocol::Tcp, 8080, true, &[601]),
        ]);
        let procs = HashMap::from([
            (600, info("postgres", "/usr/bin/postgres", "/")),
            (601, info("python3", "/usr/bin/python3", "/tmp")),
        ]);
        let a = eval(&s, &map, procs.clone(), 3000);
        assert_eq!(a.status, PortStatus::Whitelisted);
        assert_eq!(
            a.holders[0].rule.as_ref().unwrap().list,
            RuleList::Whitelist
        );
        let b = eval(&s, &map, procs, 8080);
        assert_eq!(b.status, PortStatus::Conflict);
        let rule = b.holders[0].rule.as_ref().unwrap();
        assert_eq!(rule.list, RuleList::Blacklist);
        assert_eq!(rule.process_name, "python*");
    }

    #[test]
    fn a_conflicting_holder_is_the_primary_one() {
        let mut s = Settings::default();
        s.ports[0].expected_process = Some("node".into());
        let map = SocketMap::from_records(vec![rec(Protocol::Tcp, 3000, true, &[700, 701])]);
        let procs = HashMap::from([
            (700, info("node", "/usr/bin/node", "/")),
            (701, info("ruby", "/usr/bin/ruby", "/")),
        ]);
        let e = eval(&s, &map, procs, 3000);
        assert_eq!(e.status, PortStatus::Conflict);
        assert_eq!(e.pid, Some(701));
        assert_eq!(e.holders.len(), 2);
    }

    #[test]
    fn hidden_and_clear_ports() {
        let s = Settings::default();
        let map = SocketMap::from_records(vec![rec(Protocol::Tcp, 3000, true, &[])]);
        assert_eq!(
            eval(&s, &map, HashMap::new(), 3000).status,
            PortStatus::Hidden
        );
        assert_eq!(
            eval(&s, &map, HashMap::new(), 8080).status,
            PortStatus::Clear
        );
    }

    #[test]
    fn protocol_setting_decides_which_sockets_count() {
        let mut s = Settings::default();
        let map = SocketMap::from_records(vec![rec(Protocol::Udp, 3000, true, &[800])]);
        let procs = HashMap::from([(800, info("dns", "/usr/bin/dns", "/"))]);
        assert_eq!(
            eval(&s, &map, procs.clone(), 3000).status,
            PortStatus::Clear
        );
        s.ports[0].protocol = PortProtocol::Both;
        let e = eval(&s, &map, procs, 3000);
        assert_eq!(e.status, PortStatus::Conflict);
        assert_eq!(e.protocol, Protocol::Udp);
    }

    #[test]
    fn guarded_holders_say_why() {
        let s = Settings::default();
        let map = SocketMap::from_records(vec![rec(Protocol::Tcp, 3000, true, &[900])]);
        let mut root = info("node", "/usr/bin/node", "/");
        root.uid = Some("Uid(0)".into());
        let e = eval(&s, &map, HashMap::from([(900, root)]), 3000);
        assert!(e.holders[0]
            .guard
            .as_deref()
            .unwrap()
            .contains("another user"));
    }
}
