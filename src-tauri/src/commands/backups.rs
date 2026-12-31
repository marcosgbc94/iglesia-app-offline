use crate::db::factory_defaults::{
    factory_reset_database, get_factory_defaults_manifest as build_factory_defaults_manifest,
    FactoryDefaultsManifest, FactoryResetResult,
};
use crate::error::AppResult;
use crate::services::backup_service::{
    self, AutoBackupStatus, DatabaseOptimizeResult, OrphanMediaCleanResult, OrphanMediaReport,
};
use crate::services::content_package_service::{
    self, ContentPackageExportOptions, ContentPackageExportResult, ContentPackageImportResult,
};
use crate::state::AppState;
use crate::sync::{self, SyncStatusSummary};
use std::path::PathBuf;
use tauri::{AppHandle, State};

#[tauri::command]
pub async fn check_and_run_auto_backup(state: State<'_, AppState>) -> AppResult<AutoBackupStatus> {
    state.with_db(|conn| {
        backup_service::run_auto_backup_if_due(
            conn,
            &state.db_path,
            &state.bibles_dir,
            &state.default_media_dir,
            false,
        )
    })
}

#[tauri::command]
pub async fn get_auto_backup_status(state: State<'_, AppState>) -> AppResult<AutoBackupStatus> {
    state.with_db(|conn| backup_service::get_auto_backup_status(conn, &state.db_path))
}

#[tauri::command]
pub async fn run_auto_backup_now(state: State<'_, AppState>) -> AppResult<AutoBackupStatus> {
    state.with_admin(|conn, admin| {
        let media_dir = state.resolve_media_dir(conn, &admin.uuid);
        backup_service::run_auto_backup_if_due(
            conn,
            &state.db_path,
            &state.bibles_dir,
            &media_dir,
            true,
        )
    })
}

#[tauri::command]
pub async fn open_auto_backups_folder(state: State<'_, AppState>) -> AppResult<()> {
    let dir = backup_service::resolve_auto_backups_dir(&state.db_path);
    std::fs::create_dir_all(&dir)?;
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open").arg(&dir).spawn()?;
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer").arg(&dir).spawn()?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open").arg(&dir).spawn()?;
    }
    Ok(())
}

#[tauri::command]
pub async fn export_backup(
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
pub async fn import_backup(state: State<'_, AppState>, input_path: String) -> AppResult<()> {
    let source_path = PathBuf::from(input_path);
    let media_dir = state.with_admin(|conn, admin| Ok(state.resolve_media_dir(conn, &admin.uuid)))?;

    // Validate the archive BEFORE dropping the live SQLite connection
    backup_service::validate_backup_archive(&source_path)?;

    let mut db_guard = state
        .db
        .lock()
        .map_err(|_| crate::error::AppError::Internal("Database lock poisoned".into()))?;

    // Flush WAL and drop the open SQLite handle so Windows releases file locks on himnario.sqlite
    if let Some(conn) = db_guard.take() {
        let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        drop(conn);
    }

    let import_res = backup_service::import_backup_archive(
        &source_path,
        &state.db_path,
        &state.bibles_dir,
        &media_dir,
    );

    // Always re-open the database (restored or original on error) so AppState never stays without a connection
    let backup_dir = state
        .db_path
        .parent()
        .unwrap_or_else(|| std::path::Path::new("."))
        .join("backups");
    let manager = crate::db::DatabaseManager::new(state.db_path.clone(), backup_dir);
    match manager.open_and_migrate() {
        Ok(new_conn) => {
            *db_guard = Some(new_conn);
        }
        Err(reopen_err) => {
            if let Err(err) = import_res {
                return Err(err);
            }
            return Err(reopen_err);
        }
    }

    import_res
}

#[tauri::command]
pub async fn export_content_package(
    state: State<'_, AppState>,
    output_path: String,
    options: Option<ContentPackageExportOptions>,
) -> AppResult<ContentPackageExportResult> {
    state.with_admin(|conn, _| {
        content_package_service::export_content_package(
            conn,
            &PathBuf::from(output_path),
            &options.unwrap_or_default(),
        )
    })
}

#[tauri::command]
pub async fn import_content_package(
    state: State<'_, AppState>,
    input_path: String,
) -> AppResult<ContentPackageImportResult> {
    state.with_admin(|conn, admin| {
        content_package_service::import_content_package(conn, &PathBuf::from(input_path), &admin)
    })
}

#[tauri::command]
pub async fn get_sync_status(state: State<'_, AppState>) -> AppResult<SyncStatusSummary> {
    state.with_db(|conn| Ok(sync::get_sync_status_summary(conn)))
}

#[tauri::command]
pub async fn check_database_integrity(state: State<'_, AppState>) -> AppResult<String> {
    state.with_db(|conn| {
        let result: String =
            conn.query_row("PRAGMA quick_check", [], |row| row.get(0))?;
        Ok(result)
    })
}

#[tauri::command]
pub async fn optimize_database(state: State<'_, AppState>) -> AppResult<DatabaseOptimizeResult> {
    state.with_admin(|conn, _| backup_service::optimize_database(conn, &state.db_path))
}

#[tauri::command]
pub async fn scan_orphan_media(state: State<'_, AppState>) -> AppResult<OrphanMediaReport> {
    state.with_admin(|conn, admin| {
        let media_dir = state.resolve_media_dir(conn, &admin.uuid);
        backup_service::scan_orphan_media(conn, &media_dir)
    })
}

#[tauri::command]
pub async fn clean_orphan_media(state: State<'_, AppState>) -> AppResult<OrphanMediaCleanResult> {
    state.with_admin(|conn, admin| {
        let media_dir = state.resolve_media_dir(conn, &admin.uuid);
        backup_service::clean_orphan_media(conn, &media_dir)
    })
}

#[tauri::command]
pub async fn get_factory_defaults_manifest(
    state: State<'_, AppState>,
) -> AppResult<FactoryDefaultsManifest> {
    state.with_admin(|_, _| Ok(build_factory_defaults_manifest()))
}

#[tauri::command]
pub async fn factory_reset_system(
    app: AppHandle,
    state: State<'_, AppState>,
    admin_password: String,
    recovery_code: String,
) -> AppResult<FactoryResetResult> {
    let result = state.with_admin(|conn, admin| {
        let logs_dir = state.resolve_logs_dir(conn);
        factory_reset_database(
            conn,
            &state.db_path,
            &logs_dir,
            admin,
            &admin_password,
            &recovery_code,
        )
    })?;

    // Clear active session and close secondary display windows cleanly
    if let Ok(mut active) = state.active_user.lock() {
        *active = None;
    }
    let _ = crate::windows::close_display_window(&app, "projector");
    let _ = crate::windows::close_display_window(&app, "stage");

    Ok(result)
}
