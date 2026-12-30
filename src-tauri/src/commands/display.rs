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
    let pin_required: bool = state.with_session(|conn, _| {
        let val: Option<String> = conn
            .query_row(
                "SELECT valor FROM parametros_sistema WHERE clave = 'control_remoto_pin_obligatorio'",
                [],
                |row| row.get(0),
            )
            .ok();
        Ok(val
            .map(|v| v.trim().eq_ignore_ascii_case("true"))
            .unwrap_or(false))
    })?;

    let clean_pin = pin
        .map(|p| p.trim().to_string())
        .filter(|p| !p.is_empty());

    if pin_required && clean_pin.is_none() {
        return Err(AppError::Validation(
            "El administrador requiere un PIN obligatorio para iniciar el Control Remoto LAN."
                .to_string(),
        ));
    }

    state
        .remote_server
        .start(app, port.unwrap_or(8765), clean_pin)
        .map_err(AppError::Internal)
}

#[tauri::command]
pub async fn stop_remote_server(state: State<'_, AppState>) -> AppResult<RemoteServerStatus> {
    state.with_session(|_, _| Ok(()))?;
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
