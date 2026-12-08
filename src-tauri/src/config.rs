use anyhow::Result;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

const CONFIG_FILE: &str = "zportguard-config.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Settings {
    #[serde(default = "default_schema_version")]
    pub schema_version: u32,
    pub ports: Vec<PortConfig>,
    pub profiles: Vec<Profile>,
    pub active_profile: String,
    pub polling_interval_ms: u64,
    pub autolaunch: bool,
    #[serde(default)]
    pub start_minimized: bool,
    #[serde(default)]
    pub kill_other_users: bool,
    #[serde(default)]
    pub kill_databases: bool,
    #[serde(default)]
    pub theme: Theme,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum Theme {
    #[default]
    System,
    Dark,
    Light,
}

fn default_schema_version() -> u32 {
    2
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum PortProtocol {
    Tcp,
    Udp,
    Both,
}

fn default_port_protocol() -> PortProtocol {
    PortProtocol::Tcp
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PortConfig {
    pub port: u16,
    pub label: Option<String>,
    pub project_name: Option<String>,
    pub project_path: Option<String>,
    #[serde(default = "default_port_protocol")]
    pub protocol: PortProtocol,
    #[serde(default)]
    pub expected_process: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub ports: Vec<u16>,
    #[serde(default)]
    pub auto_fix: AutoFixSettings,
    #[serde(default)]
    pub whitelist: Vec<RuleEntry>,
    #[serde(default)]
    pub blacklist: Vec<RuleEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AutoFixSettings {
    pub enabled: bool,
    pub require_confirmation: bool,
}

impl Default for AutoFixSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            require_confirmation: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum MatchType {
    Exact,
    Glob,
    Path,
}

fn default_match_type() -> MatchType {
    MatchType::Exact
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuleEntry {
    pub process_name: String,
    pub port: Option<u16>,
    pub note: Option<String>,
    #[serde(default = "default_match_type")]
    pub match_type: MatchType,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            schema_version: 2,
            ports: vec![
                PortConfig::new(3000, Some("Dev server".into()), PortProtocol::Tcp),
                PortConfig::new(5173, Some("Vite".into()), PortProtocol::Tcp),
                PortConfig::new(8080, Some("HTTP alt".into()), PortProtocol::Tcp),
            ],
            profiles: vec![Profile {
                id: "default".into(),
                name: "Default".into(),
                ports: vec![3000, 5173, 8080],
                auto_fix: AutoFixSettings::default(),
                whitelist: vec![],
                blacklist: vec![],
            }],
            active_profile: "default".into(),
            polling_interval_ms: 2000,
            autolaunch: false,
            start_minimized: false,
            kill_other_users: false,
            kill_databases: false,
            theme: Theme::System,
        }
    }
}

impl PortConfig {
    pub fn new(port: u16, label: Option<String>, protocol: PortProtocol) -> Self {
        Self {
            port,
            label,
            project_name: None,
            project_path: None,
            protocol,
            expected_process: None,
        }
    }
}

fn config_path() -> PathBuf {
    let dir = std::env::var_os("ZPORTGUARD_CONFIG_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            dirs_next::config_dir()
                .unwrap_or_else(|| PathBuf::from("."))
                .join("ZPortGuard")
        });
    dir.join(CONFIG_FILE)
}

fn backup_config(content: &str) {
    let path = config_path();
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let bak = path.with_file_name(format!("zportguard-config.json.bak-{}", ts));
    let _ = std::fs::write(bak, content);
}

fn migrate_v1_to_v2(val: &mut serde_json::Value) {
    let obj = match val.as_object_mut() {
        Some(o) => o,
        None => return,
    };

    let legacy_auto_fix = obj.remove("auto_fix").unwrap_or_else(|| {
        serde_json::json!({
            "enabled": false,
            "require_confirmation": true
        })
    });
    let legacy_whitelist = obj
        .remove("whitelist")
        .unwrap_or(serde_json::Value::Array(vec![]));
    let legacy_blacklist = obj
        .remove("blacklist")
        .unwrap_or(serde_json::Value::Array(vec![]));

    obj.remove("accent_color");

    let mut clean_auto_fix = legacy_auto_fix.clone();
    if let Some(af) = clean_auto_fix.as_object_mut() {
        af.remove("ignore_whitelisted");
    }

    if let Some(ports) = obj.get_mut("ports").and_then(|p| p.as_array_mut()) {
        for port in ports.iter_mut() {
            if let Some(p) = port.as_object_mut() {
                p.remove("auto_fix_override");
            }
        }
    }

    let port_numbers: Vec<serde_json::Value> = obj
        .get("ports")
        .and_then(|p| p.as_array())
        .map(|arr| arr.iter().filter_map(|p| p.get("port").cloned()).collect())
        .unwrap_or_default();

    let profiles_val = obj
        .entry("profiles")
        .or_insert(serde_json::Value::Array(vec![]));
    let profiles_arr = profiles_val.as_array_mut().unwrap();

    let mut seen: std::collections::HashSet<String> = std::collections::HashSet::new();
    profiles_arr.retain(|p| {
        let id = p
            .get("id")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        seen.insert(id)
    });

    if profiles_arr.is_empty() {
        profiles_arr.push(serde_json::json!({
            "id": "default",
            "name": "Default",
            "ports": port_numbers,
            "auto_fix": clean_auto_fix,
            "whitelist": legacy_whitelist,
            "blacklist": legacy_blacklist,
        }));
    } else {
        for profile in profiles_arr.iter_mut() {
            if let Some(p) = profile.as_object_mut() {
                p.entry("auto_fix").or_insert(clean_auto_fix.clone());
                p.entry("whitelist").or_insert(legacy_whitelist.clone());
                p.entry("blacklist").or_insert(legacy_blacklist.clone());

                if let Some(af) = p.get_mut("auto_fix").and_then(|v| v.as_object_mut()) {
                    af.remove("ignore_whitelisted");
                }
            }
        }
    }

    let first_id = obj
        .get("profiles")
        .and_then(|p| p.as_array())
        .and_then(|a| a.first())
        .and_then(|p| p.get("id"))
        .and_then(|v| v.as_str())
        .unwrap_or("default")
        .to_string();

    let active_valid = obj
        .get("active_profile")
        .and_then(|v| v.as_str())
        .map(|id| {
            obj.get("profiles")
                .and_then(|p| p.as_array())
                .map(|arr| {
                    arr.iter()
                        .any(|p| p.get("id").and_then(|v| v.as_str()) == Some(id))
                })
                .unwrap_or(false)
        })
        .unwrap_or(false);

    if !active_valid {
        obj.insert(
            "active_profile".to_string(),
            serde_json::Value::String(first_id),
        );
    }

    obj.insert("schema_version".to_string(), serde_json::json!(2));
}

pub fn load() -> Settings {
    let path = config_path();
    let content = match std::fs::read_to_string(&path) {
        Ok(c) => c,
        Err(_) => return Settings::default(),
    };

    let mut val: serde_json::Value = match serde_json::from_str(&content) {
        Ok(v) => v,
        Err(e) => {
            log::error!("Config JSON invalid: {e} — backing up and resetting to defaults");
            backup_config(&content);
            return Settings::default();
        }
    };

    let schema_version = val
        .get("schema_version")
        .and_then(|v| v.as_u64())
        .unwrap_or(1) as u32;
    let needs_migration = schema_version < 2;
    if needs_migration {
        migrate_v1_to_v2(&mut val);
    }

    match serde_json::from_value::<Settings>(val) {
        Ok(mut s) => {
            if !s.profiles.iter().any(|p| p.id == s.active_profile) {
                if let Some(first) = s.profiles.first() {
                    s.active_profile = first.id.clone();
                } else {
                    return Settings::default();
                }
            }

            if needs_migration {
                let _ = save(&s);
            }
            s
        }
        Err(e) => {
            log::error!("Config deserialization failed after migration: {e} — backing up");
            backup_config(&content);
            Settings::default()
        }
    }
}

pub fn save(settings: &Settings) -> Result<()> {
    let path = config_path();
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let json = serde_json::to_string_pretty(settings)?;
    std::fs::write(path, json)?;
    Ok(())
}

pub fn add_port_to_config(port: u16) -> Result<String> {
    let mut settings = load();
    add_port(
        &mut settings,
        PortConfig::new(port, None, PortProtocol::Tcp),
    );
    save(&settings)?;
    Ok(active_profile(&settings).name.clone())
}

pub fn add_port(settings: &mut Settings, cfg: PortConfig) -> bool {
    let port = cfg.port;
    let added = if settings.ports.iter().any(|p| p.port == port) {
        false
    } else {
        settings.ports.push(cfg);
        true
    };
    let active = settings.active_profile.clone();
    if let Some(profile) = settings.profiles.iter_mut().find(|p| p.id == active) {
        if !profile.ports.contains(&port) {
            profile.ports.push(port);
        }
    }
    added
}

pub fn remove_port(settings: &mut Settings, port: u16) {
    settings.ports.retain(|p| p.port != port);
    for profile in settings.profiles.iter_mut() {
        profile.ports.retain(|p| *p != port);
    }
}

pub fn validate(settings: &Settings) -> std::result::Result<(), String> {
    if settings.profiles.is_empty() {
        return Err("At least one profile is needed.".into());
    }
    if !settings
        .profiles
        .iter()
        .any(|p| p.id == settings.active_profile)
    {
        return Err(format!(
            "The active profile \"{}\" does not exist.",
            settings.active_profile
        ));
    }
    for profile in &settings.profiles {
        for rule in &profile.whitelist {
            crate::rules::validate_rule(rule, crate::rules::RuleList::Whitelist)?;
        }
        for rule in &profile.blacklist {
            crate::rules::validate_rule(rule, crate::rules::RuleList::Blacklist)?;
        }
    }
    Ok(())
}

pub fn active_profile(settings: &Settings) -> &Profile {
    settings
        .profiles
        .iter()
        .find(|p| p.id == settings.active_profile)
        .or_else(|| settings.profiles.first())
        .expect("settings always has at least one profile")
}

pub fn active_ports(settings: &Settings) -> Vec<u16> {
    settings
        .profiles
        .iter()
        .find(|p| p.id == settings.active_profile)
        .map(|p| p.ports.clone())
        .unwrap_or_default()
}

pub fn expand_home(path: &str) -> String {
    let trimmed = path.trim();
    if trimmed == "~" || trimmed.starts_with("~/") || trimmed.starts_with("~\\") {
        if let Some(home) = dirs_next::home_dir() {
            return format!("{}{}", home.to_string_lossy(), &trimmed[1..]);
        }
    }
    trimmed.to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn settings_with_profiles() -> Settings {
        let mut s = Settings::default();
        s.profiles.push(Profile {
            id: "work".into(),
            name: "Work".into(),
            ports: vec![8080, 9000],
            auto_fix: AutoFixSettings::default(),
            whitelist: vec![],
            blacklist: vec![],
        });
        s.ports.push(PortConfig::new(9000, None, PortProtocol::Tcp));
        s
    }

    #[test]
    fn removing_a_port_takes_it_out_of_every_profile() {
        let mut s = settings_with_profiles();
        remove_port(&mut s, 8080);
        assert!(!s.ports.iter().any(|p| p.port == 8080));
        assert!(s.profiles.iter().all(|p| !p.ports.contains(&8080)));
        s.active_profile = "work".into();
        assert_eq!(active_ports(&s), vec![9000]);
    }

    #[test]
    fn adding_a_port_puts_it_in_the_active_profile_even_on_default() {
        let mut s = Settings::default();
        assert_eq!(s.active_profile, "default");
        assert!(add_port(
            &mut s,
            PortConfig::new(4000, None, PortProtocol::Tcp)
        ));
        assert!(active_ports(&s).contains(&4000));
        s.active_profile = "default".into();
        assert!(!add_port(
            &mut s,
            PortConfig::new(4000, None, PortProtocol::Tcp)
        ));
        assert_eq!(s.ports.iter().filter(|p| p.port == 4000).count(), 1);
    }

    #[test]
    fn adding_a_known_port_to_another_profile_includes_it_there() {
        let mut s = settings_with_profiles();
        s.active_profile = "work".into();
        add_port(&mut s, PortConfig::new(3000, None, PortProtocol::Tcp));
        assert!(active_ports(&s).contains(&3000));
        assert_eq!(s.ports.iter().filter(|p| p.port == 3000).count(), 1);
    }

    #[test]
    fn validate_rejects_a_match_all_blacklist() {
        let mut s = Settings::default();
        s.profiles[0].blacklist.push(RuleEntry {
            process_name: "*".into(),
            port: None,
            note: None,
            match_type: MatchType::Glob,
        });
        assert!(validate(&s).is_err());
        s.profiles[0].blacklist[0].process_name = "python*".into();
        assert!(validate(&s).is_ok());
    }

    #[test]
    fn old_config_without_new_fields_still_loads() {
        let json = r#"{"schema_version":2,"ports":[{"port":3000,"label":null,"project_name":null,"project_path":null}],
            "profiles":[{"id":"default","name":"Default","ports":[3000]}],"active_profile":"default",
            "polling_interval_ms":2000,"autolaunch":false}"#;
        let s: Settings = serde_json::from_str(json).unwrap();
        assert!(!s.kill_other_users);
        assert!(!s.kill_databases);
        assert_eq!(s.theme, Theme::System);
        assert_eq!(s.ports[0].expected_process, None);
        assert_eq!(s.ports[0].protocol, PortProtocol::Tcp);
    }

    #[test]
    fn home_is_expanded() {
        if let Some(home) = dirs_next::home_dir() {
            assert_eq!(
                expand_home("~/code/app"),
                format!("{}/code/app", home.to_string_lossy())
            );
        }
        assert_eq!(expand_home("/srv/app"), "/srv/app");
    }
}
