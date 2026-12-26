use crate::domain::MonitorDescriptor;
use crate::error::{AppError, AppResult};
use crate::services::remote_server::RemoteServerStatus;
use crate::state::AppState;
use crate::windows::{self, PROJECTOR_WINDOW_LABEL, STAGE_WINDOW_LABEL};
use tauri::{AppHandle, Emitter, State};

#[tauri::command]
pub async fn list_monitors(app: AppHandle) -> AppResult<Vec<MonitorDescriptor>> {
    windows::list_available_monitors(&app)
}

#[tauri::command]
pub async fn open_projector_window(
    app: AppHandle,
    preferred_monitor: Option<String>,
    fullscreen: bool,
) -> AppResult<()> {
    let title = if cfg!(debug_assertions) {
        "Himnario [DEV] — Proyector Externo"
    } else {
        "Himnario — Proyector Externo"
    };
    windows::open_or_focus_display_window(
        &app,
        PROJECTOR_WINDOW_LABEL,
        title,
        "/projector",
        preferred_monitor.as_deref(),
        fullscreen,
    )
}

#[tauri::command]
pub async fn close_projector_window(app: AppHandle) -> AppResult<()> {
    windows::close_display_window(&app, PROJECTOR_WINDOW_LABEL)
}

#[tauri::command]
pub async fn open_stage_window(
    app: AppHandle,
    preferred_monitor: Option<String>,
    fullscreen: bool,
) -> AppResult<()> {
    let title = if cfg!(debug_assertions) {
        "Himnario [DEV] — Retorno de Escenario"
    } else {
        "Himnario — Retorno de Escenario"
    };
    windows::open_or_focus_display_window(
        &app,
        STAGE_WINDOW_LABEL,
        title,
        "/stage",
        preferred_monitor.as_deref(),
        fullscreen,
    )
}

#[tauri::command]
pub async fn close_stage_window(app: AppHandle) -> AppResult<()> {
    windows::close_display_window(&app, STAGE_WINDOW_LABEL)
}

#[tauri::command]
pub async fn get_display_windows_status(app: AppHandle) -> (bool, bool) {
    (
        windows::is_display_window_open(&app, PROJECTOR_WINDOW_LABEL),
        windows::is_display_window_open(&app, STAGE_WINDOW_LABEL),
    )
}

#[tauri::command]
pub async fn exit_current_window_fullscreen(window: tauri::WebviewWindow) -> AppResult<()> {
    let label = window.label();
    if label != PROJECTOR_WINDOW_LABEL && label != STAGE_WINDOW_LABEL {
        return Ok(());
    }
    if window.is_fullscreen().unwrap_or(false) {
        window
            .set_fullscreen(false)
            .map_err(|e| AppError::Internal(format!("Failed to exit fullscreen: {e}")))?;
    }
    Ok(())
}

#[tauri::command]
pub async fn broadcast_projection_state(
    app: AppHandle,
    state: State<'_, AppState>,
    payload: serde_json::Value,
) -> AppResult<()> {
    state.remote_server.update_payload(payload.clone());
    app.emit("projection:state-updated", payload)
        .map_err(|e| AppError::Internal(format!("Event emit failed: {e}")))?;
    Ok(())
}

#[tauri::command]
pub async fn start_remote_server(
    app: AppHandle,
    state: State<'_, AppState>,
    port: Option<u16>,
    pin: Option<String>,
) -> AppResult<RemoteServerStatus> {
    state
        .remote_server
        .start(app, port.unwrap_or(8765), pin)
        .map_err(AppError::Internal)
}

#[tauri::command]
pub async fn stop_remote_server(state: State<'_, AppState>) -> AppResult<RemoteServerStatus> {
    Ok(state.remote_server.stop())
}

#[tauri::command]
pub async fn get_remote_server_status(state: State<'_, AppState>) -> AppResult<RemoteServerStatus> {
    Ok(state.remote_server.status())
}

#[tauri::command]
pub async fn broadcast_scroll_sync(app: AppHandle, scroll_ratio: f64) -> AppResult<()> {
    app.emit("projection:scroll-sync", scroll_ratio)
        .map_err(|e| AppError::Internal(format!("Event emit failed: {e}")))?;
    Ok(())
}

#[tauri::command]
pub async fn exit_app(app: AppHandle) {
    app.exit(0);
}
