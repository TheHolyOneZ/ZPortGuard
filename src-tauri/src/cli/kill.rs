use crate::{commands, config, guard, port_scanner};

pub fn run(port: u16) -> i32 {
    let Some(entry) = port_scanner::get_port_entry(port) else {
        println!("Port {port} is not in use.");
        return 0;
    };
    if entry.holders.is_empty() {
        eprintln!("Port {port} is in use, but the process holding it cannot be seen. It probably belongs to another user.");
        return 1;
    }
    let settings = config::load();
    let map = port_scanner::SocketMap::read();
    let mut code = 0;
    for h in &entry.holders {
        let name = h.process_name.clone().unwrap_or_else(|| "unknown".into());
        let path = h.process_path.clone().unwrap_or_default();
        if let Err(e) = commands::check_pull(&settings, &map, port, h.pid, &name, &path) {
            eprintln!("{e}");
            code = 1;
            continue;
        }
        match guard::kill_guarded(h.pid, settings.kill_other_users, settings.kill_databases) {
            Ok(out) => println!("Stopped {} (PID {}) on port {port}.", out.name, out.pid),
            Err(e) => {
                eprintln!("{e}");
                code = 1;
            }
        }
    }
    code
}
