use crate::error::{AppError, AppResult};
use crate::models::MonitorDescriptor;
#[cfg(not(target_os = "windows"))]
use std::time::Duration;
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindowBuilder,
    WindowEvent,
};

pub const PROJECTOR_WINDOW_LABEL: &str = "projector";
pub const STAGE_WINDOW_LABEL: &str = "stage";

static DISPLAY_WINDOW_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

/// Lists all connected physical monitors for native Tauri multi-monitor projection.
pub fn list_available_monitors(app: &AppHandle) -> AppResult<Vec<MonitorDescriptor>> {
    let main_win = app
        .get_webview_window("main")
        .ok_or_else(|| AppError::Internal("Main operator window not found.".into()))?;

    let primary = main_win
        .primary_monitor()
        .map_err(|e| AppError::Internal(e.to_string()))?;
    let primary_geom = primary
        .as_ref()
        .map(|m| (m.position().x, m.position().y, m.size().width, m.size().height));

    let monitors = main_win
        .available_monitors()
        .map_err(|e| AppError::Internal(e.to_string()))?;

    let mut used_names: Vec<String> = Vec::new();
    Ok(monitors
        .into_iter()
        .enumerate()
        .map(|(idx, m)| {
            let raw_name = m
                .name()
                .cloned()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| format!("Pantalla {}", idx + 1));

            let name = if used_names.contains(&raw_name) {
                format!("{raw_name} ({})", idx + 1)
            } else {
                raw_name
            };
            used_names.push(name.clone());

            let geom = (m.position().x, m.position().y, m.size().width, m.size().height);
            let is_primary = match primary_geom {
                Some(pg) => pg == geom,
                None => m.position().x == 0 && m.position().y == 0,
            };

            MonitorDescriptor {
                name,
                width: m.size().width,
                height: m.size().height,
                x: m.position().x,
                y: m.position().y,
                scale_factor: m.scale_factor(),
                is_primary,
            }
        })
        .collect())
}

/// Opens or focuses the single shared External Projector or Stage Monitor window,
/// placing it accurately on the requested monitor using physical coordinates
/// (preventing Retina/HiDPI off-screen offset bugs on macOS) and entering fullscreen safely.
pub fn open_or_focus_display_window(
    app: &AppHandle,
    label: &str,
    title: &str,
    route_hash: &str,
    preferred_monitor: Option<&str>,
    fullscreen: bool,
) -> AppResult<()> {
    let _guard = DISPLAY_WINDOW_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let monitors = list_available_monitors(app).unwrap_or_default();
    let target_monitor = preferred_monitor
        .and_then(|name| monitors.iter().find(|m| m.name == name))
        .or_else(|| monitors.iter().find(|m| !m.is_primary))
        .or_else(|| monitors.first())
        .cloned();

    if let Some(existing) = app.get_webview_window(label) {
        // Exit fullscreen first so macOS allows moving the window to another monitor
        let _ = existing.set_fullscreen(false);
        if let Some(mon) = &target_monitor {
            place_window_on_monitor(&existing, mon);
        }
        let _ = existing.show();
        if let Some(mon) = &target_monitor {
            place_window_on_monitor(&existing, mon);
        }
        let _ = existing.set_focus();
        if fullscreen {
            schedule_fullscreen(app.clone(), label.to_string(), target_monitor.clone());
        }
        return Ok(());
    }

    let url = WebviewUrl::App(format!("index.html#{route_hash}").into());

    // Important for macOS: keep `decorations(true)` when entering native fullscreen,
    // otherwise AppKit ignores or misplaces borderless windows during fullscreen transitions.
    // Initialize directly on the target monitor's logical coordinates so the OS assigns
    // the right display immediately on creation.
    let mut builder = WebviewWindowBuilder::new(app, label, url)
        .title(title)
        .decorations(true)
        .resizable(true)
        .visible(false);

    if let Some(mon) = &target_monitor {
        let sf = if mon.scale_factor > 0.0 { mon.scale_factor } else { 1.0 };
        let logical_w = ((mon.width as f64) / sf - 40.0).max(800.0);
        let logical_h = ((mon.height as f64) / sf - 40.0).max(600.0);
        let logical_x = (mon.x as f64) / sf + 20.0;
        let logical_y = (mon.y as f64) / sf + 20.0;
        builder = builder
            .inner_size(logical_w, logical_h)
            .position(logical_x, logical_y);
    } else {
        builder = builder.inner_size(1280.0, 720.0);
    }

    let window = builder
        .build()
        .map_err(|e| AppError::Internal(format!("Failed to open {label} window: {e}")))?;

    let app_handle = app.clone();
    let closed_label = label.to_string();
    window.on_window_event(move |event| {
        if matches!(event, WindowEvent::CloseRequested { .. } | WindowEvent::Destroyed) {
            let status = (
                closed_label != PROJECTOR_WINDOW_LABEL
                    && is_display_window_open(&app_handle, PROJECTOR_WINDOW_LABEL),
                closed_label != STAGE_WINDOW_LABEL
                    && is_display_window_open(&app_handle, STAGE_WINDOW_LABEL),
            );
            let _ = app_handle.emit("display:windows-changed", status);
        }
    });

    if let Some(mon) = &target_monitor {
        place_window_on_monitor(&window, mon);
    }

    let _ = window.show();
    if let Some(mon) = &target_monitor {
        place_window_on_monitor(&window, mon);
    }
    let _ = window.set_focus();

    if fullscreen {
        schedule_fullscreen(app.clone(), label.to_string(), target_monitor.clone());
    }

    let _ = app.emit(
        "display:windows-changed",
        (
            is_display_window_open(app, PROJECTOR_WINDOW_LABEL),
            is_display_window_open(app, STAGE_WINDOW_LABEL),
        ),
    );

    Ok(())
}

fn place_window_on_monitor(window: &tauri::WebviewWindow, mon: &MonitorDescriptor) {
    // Set position FIRST so the OS moves the window to the target monitor and adopts
    // its scale factor before sizing.
    let inset_w = mon.width.saturating_sub(40).max(800);
    let inset_h = mon.height.saturating_sub(40).max(600);
    let _ = window.set_position(PhysicalPosition::new(mon.x + 20, mon.y + 20));
    let _ = window.set_size(PhysicalSize::new(inset_w, inset_h));
}

fn schedule_fullscreen(app: AppHandle, label: String, target_monitor: Option<MonitorDescriptor>) {
    #[cfg(target_os = "windows")]
    {
        if let Some(win) = app.get_webview_window(&label) {
            if let Some(mon) = &target_monitor {
                place_window_on_monitor(&win, mon);
            }
            let _ = win.set_fullscreen(true);
        }
        if let Some(main_win) = app.get_webview_window("main") {
            let _ = main_win.set_focus();
        }
        return;
    }

    #[cfg(not(target_os = "windows"))]
    tauri::async_runtime::spawn(async move {
        // Brief settle for macOS WindowServer so fullscreen opens on the extended monitor
        tokio::time::sleep(Duration::from_millis(75)).await;
        if let Some(win) = app.get_webview_window(&label) {
            if let Some(mon) = &target_monitor {
                place_window_on_monitor(&win, mon);
            }
            let _ = win.set_fullscreen(true);
        }
        // Return OS focus to the operator window so hover states, focus rings, and shortcuts stay active
        tokio::time::sleep(Duration::from_millis(220)).await;
        if let Some(main_win) = app.get_webview_window("main") {
            let _ = main_win.set_focus();
        }
    });
}

pub fn close_display_window(app: &AppHandle, label: &str) -> AppResult<()> {
    let _guard = DISPLAY_WINDOW_LOCK
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    if let Some(window) = app.get_webview_window(label) {
        let was_fullscreen = window.is_fullscreen().unwrap_or(false);
        #[cfg(target_os = "macos")]
        if was_fullscreen {
            // On macOS, calling destroy()/close() synchronously right after set_fullscreen(false)
            // is ignored by WindowServer during the Space transition animation.
            // Exit fullscreen first, hide immediately, then destroy once the transition settles.
            let _ = window.set_fullscreen(false);
            let _ = window.hide();
            let app_clone = app.clone();
            let label_owned = label.to_string();
            tauri::async_runtime::spawn(async move {
                tokio::time::sleep(Duration::from_millis(650)).await;
                let _g = DISPLAY_WINDOW_LOCK
                    .lock()
                    .unwrap_or_else(|poisoned| poisoned.into_inner());
                if let Some(win) = app_clone.get_webview_window(&label_owned) {
                    if !win.is_visible().unwrap_or(false) {
                        if win.destroy().is_err() {
                            let _ = win.close();
                        }
                    }
                }
            });
        } else {
            let _ = window.hide();
            if window.destroy().is_err() {
                let _ = window.close();
            }
        }
        #[cfg(not(target_os = "macos"))]
        {
            if was_fullscreen {
                let _ = window.set_fullscreen(false);
            }
            let _ = window.hide();
            if window.destroy().is_err() {
                let _ = window.close();
            }
        }
    }
    let proj_open =
        label != PROJECTOR_WINDOW_LABEL && is_display_window_open(app, PROJECTOR_WINDOW_LABEL);
    let stage_open =
        label != STAGE_WINDOW_LABEL && is_display_window_open(app, STAGE_WINDOW_LABEL);
    let _ = app.emit("display:windows-changed", (proj_open, stage_open));
    Ok(())
}

pub fn is_display_window_open(app: &AppHandle, label: &str) -> bool {
    app.get_webview_window(label)
        .map(|w| w.is_visible().unwrap_or(false))
        .unwrap_or(false)
}
