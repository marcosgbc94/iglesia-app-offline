use crate::error::AppResult;
use crate::models::{Alert, AlertInput};
use crate::services::alert_service;
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn list_alerts(
    state: State<'_, AppState>,
    include_deleted: Option<bool>,
) -> AppResult<Vec<Alert>> {
    let trash = include_deleted.unwrap_or(false);
    state.with_db(|conn| alert_service::list_alerts(conn, trash))
}

#[tauri::command]
pub async fn save_alert(state: State<'_, AppState>, input: AlertInput) -> AppResult<Alert> {
    state.with_session(|conn, user| alert_service::save_alert(conn, user, input))
}

#[tauri::command]
pub async fn delete_alert(state: State<'_, AppState>, alert_uuid: String) -> AppResult<()> {
    state.with_session(|conn, user| alert_service::delete_alert(conn, user, &alert_uuid))
}

#[tauri::command]
pub async fn restore_alert(state: State<'_, AppState>, alert_uuid: String) -> AppResult<Alert> {
    state.with_session(|conn, user| alert_service::restore_alert(conn, user, &alert_uuid))
}
