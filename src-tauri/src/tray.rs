use tauri::{
    image::Image,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager,
};
use tauri_plugin_positioner::{Position, WindowExt};

pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open ZPortGuard", true, None::<&str>)?;
    let quick = MenuItem::with_id(app, "quick", "Quick view", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "Quit ZPortGuard", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quick, &separator, &quit])?;

    #[cfg(target_os = "windows")]
    let icon = Image::from_bytes(include_bytes!("../icons/icon.ico")).unwrap();

    #[cfg(not(target_os = "windows"))]
    let icon = app
        .default_window_icon()
        .cloned()
        .unwrap_or_else(|| Image::from_bytes(include_bytes!("../icons/32x32.png")).unwrap());

    #[allow(unused_mut)]
    let mut builder = TrayIconBuilder::with_id("main")
        .icon(icon)
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("ZPortGuard: watching")
        .on_tray_icon_event(|tray, event| {
            tauri_plugin_positioner::on_tray_event(tray.app_handle(), &event);
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_quick_view(tray.app_handle());
            }
        })
        .on_menu_event(|app, event| match event.id.as_ref() {
            "quit" => app.exit(0),
            "open" => show_main(app, None),
            "quick" => toggle_quick_view(app),
            _ => {}
        });

    #[cfg(target_os = "macos")]
    {
        builder = builder.icon_as_template(true);
    }

    builder.build(app)?;
    Ok(())
}

pub fn show_main(app: &AppHandle, view: Option<String>) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
    if let Some(view) = view {
        let _ = app.emit_to("main", "zpg:navigate", view);
    }
}

fn toggle_quick_view(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("tray") {
        if win.is_visible().unwrap_or(false) {
            let _ = win.hide();
            return;
        }
        if win.move_window_constrained(Position::TrayCenter).is_err() {
            let _ = win.move_window(Position::TopRight);
        }
        let _ = win.show();
        let _ = win.set_focus();
    }
}

pub fn update_tray_tooltip(app: &AppHandle, conflict_count: usize) {
    if let Some(tray) = app.tray_by_id("main") {
        let tooltip = match conflict_count {
            0 => "ZPortGuard: no conflicts".to_string(),
            1 => "ZPortGuard: 1 port is taken".to_string(),
            n => format!("ZPortGuard: {n} ports are taken"),
        };
        let _ = tray.set_tooltip(Some(&tooltip));
    }
}
