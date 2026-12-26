use crate::error::AppResult;
use crate::models::{Alert, AlertInput};
use crate::services::alert_service;
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn list_alerts(state: State<'_, AppState>) -> AppResult<Vec<Alert>> {
    state.with_db(alert_service::list_alerts)
}

#[tauri::command]
pub async fn save_alert(state: State<'_, AppState>, input: AlertInput) -> AppResult<Alert> {
    state.with_session(|conn, user| alert_service::save_alert(conn, user, input))
}

#[tauri::command]
pub async fn delete_alert(state: State<'_, AppState>, alert_uuid: String) -> AppResult<()> {
    state.with_session(|conn, user| alert_service::delete_alert(conn, user, &alert_uuid))
}
