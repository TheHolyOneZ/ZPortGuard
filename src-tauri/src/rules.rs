use crate::config::{MatchType, RuleEntry};
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum RuleList {
    Whitelist,
    Blacklist,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct MatchedRule {
    pub list: RuleList,
    pub index: usize,
    pub process_name: String,
    pub match_type: MatchType,
    pub port: Option<u16>,
}

pub struct ProcessView<'a> {
    pub port: u16,
    pub name: &'a str,
    pub path: &'a str,
}

#[derive(Default)]
pub struct RuleMatcher {
    cache: HashMap<String, Regex>,
}

fn has_wildcard(pattern: &str) -> bool {
    pattern.contains('*') || pattern.contains('?')
}

fn glob_regex(pattern: &str) -> Regex {
    let mut re = String::from("(?i)^");
    for ch in pattern.chars() {
        match ch {
            '*' => re.push_str(".*"),
            '?' => re.push('.'),
            c => re.push_str(&regex::escape(&c.to_string())),
        }
    }
    re.push('$');
    Regex::new(&re).unwrap_or_else(|_| Regex::new("(?i)^$").expect("static regex"))
}

fn strip_exe(name: &str) -> &str {
    let lower = name.to_ascii_lowercase();
    if lower.ends_with(".exe") {
        &name[..name.len() - 4]
    } else {
        name
    }
}

fn normalize_path(path: &str) -> String {
    path.replace('\\', "/").trim_end_matches('/').to_lowercase()
}

pub fn matches_everything(rule: &RuleEntry) -> bool {
    let pattern = rule.process_name.trim();
    if pattern.is_empty() {
        return true;
    }
    match rule.match_type {
        MatchType::Exact => false,
        MatchType::Glob => pattern.chars().all(|c| c == '*' || c == '?'),
        MatchType::Path => {
            let bytes = pattern.as_bytes();
            let rest = if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
                &pattern[2..]
            } else {
                pattern
            };
            rest.chars()
                .all(|c| c == '*' || c == '?' || c == '/' || c == '\\' || c == '.')
        }
    }
}

pub fn validate_rule(rule: &RuleEntry, list: RuleList) -> Result<(), String> {
    if rule.process_name.trim().is_empty() {
        return Err("A rule needs a process name or path.".into());
    }
    if list == RuleList::Blacklist && matches_everything(rule) {
        return Err(format!(
            "The blacklist rule \"{}\" would match every process, so it was not saved.",
            rule.process_name
        ));
    }
    Ok(())
}

impl RuleMatcher {
    pub fn new() -> Self {
        Self::default()
    }

    fn glob(&mut self, pattern: &str) -> &Regex {
        self.cache
            .entry(pattern.to_string())
            .or_insert_with(|| glob_regex(pattern))
    }

    pub fn matches(&mut self, rule: &RuleEntry, view: &ProcessView) -> bool {
        if let Some(port) = rule.port {
            if port != view.port {
                return false;
            }
        }
        let pattern = rule.process_name.trim();
        if pattern.is_empty() {
            return false;
        }
        match rule.match_type {
            MatchType::Exact => {
                if view.name.is_empty() {
                    return false;
                }
                strip_exe(view.name).eq_ignore_ascii_case(strip_exe(pattern))
            }
            MatchType::Glob => {
                if view.name.is_empty() {
                    return false;
                }
                let re = self.glob(pattern).clone();
                re.is_match(view.name) || re.is_match(strip_exe(view.name))
            }
            MatchType::Path => {
                if view.path.is_empty() {
                    return false;
                }
                let path = normalize_path(view.path);
                if has_wildcard(pattern) {
                    let re = self.glob(&normalize_path(pattern)).clone();
                    re.is_match(&path)
                } else {
                    path == normalize_path(pattern)
                }
            }
        }
    }

    pub fn first_match(
        &mut self,
        rules: &[RuleEntry],
        list: RuleList,
        view: &ProcessView,
    ) -> Option<MatchedRule> {
        rules.iter().enumerate().find_map(|(index, rule)| {
            if list == RuleList::Blacklist && matches_everything(rule) {
                return None;
            }
            if self.matches(rule, view) {
                Some(MatchedRule {
                    list,
                    index,
                    process_name: rule.process_name.clone(),
                    match_type: rule.match_type.clone(),
                    port: rule.port,
                })
            } else {
                None
            }
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn rule(name: &str, match_type: MatchType, port: Option<u16>) -> RuleEntry {
        RuleEntry {
            process_name: name.into(),
            port,
            note: None,
            match_type,
        }
    }

    fn view<'a>(port: u16, name: &'a str, path: &'a str) -> ProcessView<'a> {
        ProcessView { port, name, path }
    }

    #[test]
    fn exact_ignores_case_and_exe_suffix() {
        let mut m = RuleMatcher::new();
        let r = rule("node", MatchType::Exact, None);
        assert!(m.matches(&r, &view(3000, "node", "/usr/bin/node")));
        assert!(m.matches(&r, &view(3000, "Node", "")));
        assert!(m.matches(&r, &view(3000, "node.exe", "C:\\node\\node.exe")));
        assert!(!m.matches(&r, &view(3000, "nodemon", "")));
        assert!(!m.matches(&r, &view(3000, "", "")));
    }

    #[test]
    fn glob_is_anchored_and_case_insensitive() {
        let mut m = RuleMatcher::new();
        let r = rule("python*", MatchType::Glob, None);
        assert!(m.matches(&r, &view(1, "python3", "")));
        assert!(m.matches(&r, &view(1, "Python3.11", "")));
        assert!(!m.matches(&r, &view(1, "my-python", "")));
        let q = rule("python?", MatchType::Glob, None);
        assert!(m.matches(&q, &view(1, "python3", "")));
        assert!(!m.matches(&q, &view(1, "python3.11", "")));
    }

    #[test]
    fn path_matches_full_path_not_a_substring() {
        let mut m = RuleMatcher::new();
        let r = rule("/usr", MatchType::Path, None);
        assert!(!m.matches(&r, &view(1, "node", "/usr/bin/node")));
        let full = rule("/usr/bin/node", MatchType::Path, None);
        assert!(m.matches(&full, &view(1, "node", "/usr/bin/node")));
        assert!(!m.matches(&full, &view(1, "node", "/usr/bin/nodejs")));
        let glob = rule("/usr/bin/python*", MatchType::Path, None);
        assert!(m.matches(&glob, &view(1, "python3", "/usr/bin/python3.11")));
        assert!(!m.matches(&glob, &view(1, "python3", "/opt/bin/python3")));
        let win = rule("C:\\Tools\\*", MatchType::Path, None);
        assert!(m.matches(&win, &view(1, "x", "c:\\tools\\x.exe")));
    }

    #[test]
    fn port_scope_limits_a_rule() {
        let mut m = RuleMatcher::new();
        let r = rule("node", MatchType::Exact, Some(3000));
        assert!(m.matches(&r, &view(3000, "node", "")));
        assert!(!m.matches(&r, &view(5173, "node", "")));
    }

    #[test]
    fn blacklist_rejects_rules_that_match_everything() {
        for p in ["*", "", " ", "**", "?*"] {
            assert!(
                validate_rule(&rule(p, MatchType::Glob, None), RuleList::Blacklist).is_err(),
                "{p}"
            );
        }
        for p in ["/", "/*", "*", "C:\\*"] {
            assert!(
                validate_rule(&rule(p, MatchType::Path, None), RuleList::Blacklist).is_err(),
                "{p}"
            );
        }
        assert!(validate_rule(&rule("*", MatchType::Glob, None), RuleList::Whitelist).is_ok());
        assert!(validate_rule(&rule("node*", MatchType::Glob, None), RuleList::Blacklist).is_ok());
        assert!(validate_rule(&rule("*", MatchType::Exact, None), RuleList::Blacklist).is_ok());
    }

    #[test]
    fn match_all_blacklist_rules_are_skipped_even_if_saved_by_hand() {
        let mut m = RuleMatcher::new();
        let rules = vec![rule("*", MatchType::Glob, None)];
        assert!(m
            .first_match(
                &rules,
                RuleList::Blacklist,
                &view(1, "sshd", "/usr/bin/sshd")
            )
            .is_none());
        assert!(m
            .first_match(
                &rules,
                RuleList::Whitelist,
                &view(1, "sshd", "/usr/bin/sshd")
            )
            .is_some());
    }
}
