use crate::error::AppResult;
use crate::services::log_service::{self, LogsInfo};
use crate::state::AppState;
use chrono::Utc;
use rusqlite::params;
use std::path::PathBuf;
use tauri::State;

#[tauri::command]
pub async fn write_app_log(
    state: State<'_, AppState>,
    level: String,
    module: String,
    message: String,
) -> AppResult<()> {
    let logs_dir = state.with_db(|conn| Ok(state.resolve_logs_dir(conn)))?;
    log_service::append_log(&logs_dir, &level, &module, &message)
}

#[tauri::command]
pub async fn get_logs_info(state: State<'_, AppState>, max_lines: Option<usize>) -> AppResult<LogsInfo> {
    let logs_dir = state.with_db(|conn| Ok(state.resolve_logs_dir(conn)))?;
    log_service::get_logs_info(&logs_dir, max_lines.unwrap_or(120))
}

#[tauri::command]
pub async fn set_logs_directory(
    state: State<'_, AppState>,
    directory: Option<String>,
) -> AppResult<LogsInfo> {
    state.with_admin(|conn, admin| {
        let clean = directory
            .map(|d| d.trim().to_string())
            .filter(|d| !d.is_empty());
        let val = clean.clone().unwrap_or_default();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE parametros_sistema SET valor = ?1, actualizado_en = ?2 WHERE clave = 'carpeta_logs'",
            params![val, now],
        )?;
        let target_dir = clean
            .map(PathBuf::from)
            .unwrap_or_else(|| state.default_logs_dir.clone());
        let _ = log_service::append_log(
            &target_dir,
            "AUDIT",
            "logs",
            &format!(
                "Carpeta de logs configurada por {} ({})",
                admin.display_name,
                target_dir.to_string_lossy()
            ),
        );
        log_service::get_logs_info(&target_dir, 120)
    })
}

#[tauri::command]
pub async fn open_logs_folder(state: State<'_, AppState>) -> AppResult<()> {
    let logs_dir = state.with_db(|conn| Ok(state.resolve_logs_dir(conn)))?;
    log_service::open_folder_in_os(&logs_dir)
}

#[tauri::command]
pub async fn clear_old_logs(state: State<'_, AppState>) -> AppResult<usize> {
    state.with_admin(|conn, admin| {
        let logs_dir = state.resolve_logs_dir(conn);
        let removed = log_service::clear_old_logs(&logs_dir)?;
        let _ = log_service::append_log(
            &logs_dir,
            "AUDIT",
            "logs",
            &format!(
                "{} eliminó {} archivo(s) de log antiguos",
                admin.display_name, removed
            ),
        );
        Ok(removed)
    })
}
