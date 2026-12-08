use crate::port_scanner;
use std::io::Write;

pub fn run() -> i32 {
    let ports = port_scanner::scan_all_active();
    let mut out = std::io::stdout().lock();
    if ports.is_empty() {
        let _ = writeln!(out, "No listening ports found.");
        return 0;
    }
    let _ = writeln!(
        out,
        "{:<8} {:<6} {:<8} {:<24} PATH",
        "PORT", "PROTO", "PID", "PROCESS"
    );
    let _ = writeln!(out, "{}", "-".repeat(80));
    for entry in &ports {
        let proto = match entry.protocol {
            port_scanner::Protocol::Tcp => "tcp",
            port_scanner::Protocol::Udp => "udp",
        };
        let pid = entry
            .pid
            .map(|p| p.to_string())
            .unwrap_or_else(|| "hidden".into());
        let line = writeln!(
            out,
            "{:<8} {:<6} {:<8} {:<24} {}",
            entry.port,
            proto,
            pid,
            entry.process_name.as_deref().unwrap_or("-"),
            entry.process_path.as_deref().unwrap_or("-"),
        );
        if line.is_err() {
            break;
        }
    }
    0
}
