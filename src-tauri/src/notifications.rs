use tauri::AppHandle;
use tauri_plugin_notification::NotificationExt;

fn show(app: &AppHandle, title: &str, body: &str) {
    let _ = app.notification().builder().title(title).body(body).show();
}

pub fn notify_conflict(app: &AppHandle, port: u16, process_name: &str, pid: u32) {
    show(
        app,
        &format!("Port {port} is taken"),
        &format!("{process_name} (PID {pid}) is holding it."),
    );
}

pub fn notify_auto_fixed(app: &AppHandle, port: u16, process_name: &str, pid: u32) {
    show(
        app,
        &format!("Port {port} is free again"),
        &format!("Stopped {process_name} (PID {pid})."),
    );
}

pub fn notify_refused(app: &AppHandle, port: u16, process_name: &str, reason: &str) {
    let body = if reason.contains(process_name) {
        reason.to_string()
    } else {
        format!("{process_name} was left running because {reason}.")
    };
    show(app, &format!("Port {port} is still taken"), &body);
}
