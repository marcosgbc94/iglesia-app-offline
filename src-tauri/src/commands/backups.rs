use crate::error::AppResult;
use crate::services::backup_service;
use crate::state::AppState;
use crate::sync::{self, SyncStatusSummary};
use std::path::PathBuf;
use tauri::State;

#[tauri::command]
pub fn export_backup(
    state: State<'_, AppState>,
    output_path: String,
    include_media: bool,
) -> AppResult<u64> {
    state.with_admin(|conn, admin| {
        let media_dir = state.resolve_media_dir(conn, &admin.uuid);
        backup_service::export_backup_zip(
            conn,
            &state.db_path,
            &state.bibles_dir,
            &media_dir,
            &PathBuf::from(output_path),
            include_media,
        )
    })
}

#[tauri::command]
pub fn import_backup(state: State<'_, AppState>, input_path: String) -> AppResult<()> {
    state.with_admin(|conn, admin| {
        let media_dir = state.resolve_media_dir(conn, &admin.uuid);
        backup_service::import_backup_archive(
            &PathBuf::from(input_path),
            &state.db_path,
            &state.bibles_dir,
            &media_dir,
        )
    })
}

#[tauri::command]
pub fn get_sync_status(state: State<'_, AppState>) -> AppResult<SyncStatusSummary> {
    state.with_db(|conn| Ok(sync::get_sync_status_summary(conn)))
}

#[tauri::command]
pub fn check_database_integrity(state: State<'_, AppState>) -> AppResult<String> {
    state.with_db(|conn| {
        let result: String =
            conn.query_row("PRAGMA quick_check", [], |row| row.get(0))?;
        Ok(result)
    })
}
