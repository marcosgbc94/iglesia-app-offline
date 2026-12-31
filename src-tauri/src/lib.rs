pub mod commands;
pub mod db;
pub mod domain;
pub mod error;
pub mod media;
pub mod models;
pub mod services;
pub mod state;
pub mod sync;
pub mod windows;

use crate::db::DatabaseManager;
use crate::state::{AppState, BootProgress};
use tauri::{Emitter, Manager, State};

#[tauri::command]
async fn get_boot_progress(state: State<'_, AppState>) -> Result<BootProgress, String> {
    Ok(state.get_boot_progress())
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AppStoragePaths {
    pub data_dir: std::path::PathBuf,
    pub db_path: std::path::PathBuf,
    pub backup_dir: std::path::PathBuf,
    pub bibles_dir: std::path::PathBuf,
    pub docs_root: std::path::PathBuf,
    pub default_media_dir: std::path::PathBuf,
    pub default_logs_dir: std::path::PathBuf,
}

/// Resolves all storage paths with strict Dev vs Prod isolation and a single consolidated
/// user-facing root folder in Documents (`Himnario Desktop/` in Prod, `Himnario Desktop (Dev)/` in Dev).
pub fn resolve_app_storage_paths(
    app_data_dir: &std::path::Path,
    documents_dir: Option<&std::path::Path>,
    is_dev: bool,
) -> AppStoragePaths {
    let data_dir = if is_dev {
        let already_dev = app_data_dir
            .file_name()
            .and_then(|n| n.to_str())
            .map(|n| n.ends_with(".dev") || n.eq_ignore_ascii_case("dev"))
            .unwrap_or(false);
        if already_dev {
            app_data_dir.to_path_buf()
        } else if let (Some(parent), Some(name)) = (
            app_data_dir.parent(),
            app_data_dir.file_name().and_then(|n| n.to_str()),
        ) {
            parent.join(format!("{name}.dev"))
        } else {
            app_data_dir.join("dev")
        }
    } else {
        app_data_dir.to_path_buf()
    };

    let db_filename = if is_dev {
        "himnario-dev.sqlite"
    } else {
        "himnario.sqlite"
    };
    let db_path = data_dir.join(db_filename);
    let backup_dir = data_dir.join("backups");
    let bibles_dir = data_dir.join("bibles");

    let docs_base = documents_dir
        .map(std::path::Path::to_path_buf)
        .unwrap_or_else(|| data_dir.clone());
    let docs_folder_name = if is_dev {
        "Himnario Desktop (Dev)"
    } else {
        "Himnario Desktop"
    };
    let docs_root = docs_base.join(docs_folder_name);
    let default_media_dir = docs_root.join("Biblioteca");
    let default_logs_dir = docs_root.join("Logs");

    AppStoragePaths {
        data_dir,
        db_path,
        backup_dir,
        bibles_dir,
        docs_root,
        default_media_dir,
        default_logs_dir,
    }
}

/// Migrates legacy top-level Documents folders (`HimnarioBiblioteca`, `HimnarioLogs`) into the
/// unified `Documents/Himnario Desktop/{Biblioteca,Logs}` folder on production upgrades without
/// overwriting existing data.
pub fn migrate_legacy_documents_dirs(
    documents_dir: &std::path::Path,
    paths: &AppStoragePaths,
) {
    let legacy_media = documents_dir.join("HimnarioBiblioteca");
    if legacy_media.exists() && !paths.default_media_dir.exists() {
        if std::fs::create_dir_all(&paths.docs_root).is_ok() {
            let _ = std::fs::rename(&legacy_media, &paths.default_media_dir);
        }
    }

    let legacy_logs = documents_dir.join("HimnarioLogs");
    if legacy_logs.exists() && !paths.default_logs_dir.exists() {
        if std::fs::create_dir_all(&paths.docs_root).is_ok() {
            let _ = std::fs::rename(&legacy_logs, &paths.default_logs_dir);
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            let is_dev = cfg!(debug_assertions);
            let raw_app_data_dir = app
                .path()
                .app_data_dir()
                .expect("Failed to resolve app_data_dir");
            let raw_documents_dir = app.path().document_dir().ok();

            let paths = resolve_app_storage_paths(
                &raw_app_data_dir,
                raw_documents_dir.as_deref(),
                is_dev,
            );

            if !is_dev {
                if let Some(docs_dir) = raw_documents_dir.as_deref() {
                    migrate_legacy_documents_dirs(docs_dir, &paths);
                }
            }

            // Ensure default user-facing Documents subfolders exist cleanly on fresh installs
            let _ = std::fs::create_dir_all(paths.default_media_dir.join("audio"));
            let _ = std::fs::create_dir_all(paths.default_media_dir.join("video"));
            let _ = std::fs::create_dir_all(&paths.default_logs_dir);

            let db_path = paths.db_path.clone();
            let backup_dir = paths.backup_dir.clone();

            let state = AppState::new_initializing(
                paths.db_path,
                paths.bibles_dir,
                paths.default_media_dir,
                paths.default_logs_dir,
            );
            app.manage(state);

            if let Some(main_win) = app.get_webview_window("main") {
                if is_dev {
                    let _ = main_win.set_title("Himnario Desktop [DEV] — Operador");
                }
                // On compact screens (e.g. 1360x768 / 1366x768 church notebooks), auto-maximize
                // so the window fits cleanly inside the OS working area without clipping behind the taskbar.
                if let Ok(Some(mon)) = main_win.current_monitor() {
                    let sf = mon.scale_factor().max(1.0);
                    let logical_w = (mon.size().width as f64) / sf;
                    let logical_h = (mon.size().height as f64) / sf;
                    if logical_w <= 1460.0 || logical_h <= 920.0 {
                        let _ = main_win.maximize();
                    }
                }
                let _ = main_win.set_focus();
                let main_handle = app.handle().clone();
                main_win.on_window_event(move |event| {
                    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                        api.prevent_close();
                        let _ = main_handle.emit_to("main", "app:close-requested", ());
                    }
                });
            }

            let app_handle = app.handle().clone();
            std::thread::spawn(move || {
                let manager = DatabaseManager::new(db_path, backup_dir);
                let result = manager.open_and_migrate_with_progress(|stage, progress| {
                    let state = app_handle.state::<AppState>();
                    let payload = state.set_boot_stage(stage, progress);
                    let _ = app_handle.emit("boot:progress", payload);
                });

                let state = app_handle.state::<AppState>();
                match result {
                    Ok(conn) => {
                        let payload = state.finish_boot(conn);
                        if let Ok(logs_dir) = state.with_db(|c| Ok(state.resolve_logs_dir(c))) {
                            let _ = crate::services::log_service::append_log(
                                &logs_dir,
                                "INFO",
                                "startup",
                                "Himnario Desktop iniciado y base de datos SQLite lista.",
                            );
                        }
                        let _ = app_handle.emit("boot:progress", payload);
                    }
                    Err(err) => {
                        let payload = state.fail_boot(err.to_string());
                        let _ = app_handle.emit("boot:progress", payload);
                    }
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_boot_progress,
            commands::get_setup_status,
            commands::run_initial_setup,
            commands::login_user,
            commands::switch_active_role,
            commands::logout_user,
            commands::get_active_user,
            commands::create_local_user,
            commands::list_all_users,
            commands::update_local_user,
            commands::delete_local_user,
            commands::restore_local_user,
            commands::list_church_roles,
            commands::list_people,
            commands::create_person,
            commands::update_person,
            commands::delete_person,
            commands::restore_person,
            commands::list_planner_events,
            commands::save_planner_event,
            commands::delete_planner_event,
            commands::restore_planner_event,
            commands::list_church_schedules,
            commands::save_church_schedule,
            commands::delete_church_schedule,
            commands::restore_church_schedule,
            commands::list_church_ministries,
            commands::save_church_ministry,
            commands::delete_church_ministry,
            commands::restore_church_ministry,
            commands::list_mission_donations,
            commands::save_mission_donation,
            commands::toggle_mission_donation_sent,
            commands::delete_mission_donation,
            commands::restore_mission_donation,
            commands::list_church_spaces,
            commands::save_church_space,
            commands::delete_church_space,
            commands::restore_church_space,
            commands::set_church_account_password,
            commands::reset_admin_password,
            commands::regenerate_recovery_code,
            commands::update_church_config,
            commands::update_my_account,
            commands::search_songs,
            commands::get_song,
            commands::save_song,
            commands::delete_song,
            commands::restore_song,
            commands::list_song_versions,
            commands::get_song_version_snapshot,
            commands::restore_song_version,
            commands::hard_delete_song_for_license,
            commands::list_audit_events,
            commands::toggle_song_favorite,
            commands::record_song_view,
            commands::save_slide_timings,
            commands::parse_raw_lyrics,
            commands::import_migration_package,
            commands::attach_song_media,
            commands::remove_song_media,
            commands::get_media_library_usage,
            commands::open_media_library_folder,
            commands::resolve_song_media_path,
            commands::set_song_video_url,
            commands::fetch_youtube_title,
            commands::get_or_cache_youtube_thumbnail,
            commands::get_default_audio_output,
            commands::list_bibles,
            commands::list_bible_books,
            commands::get_bible_chapter,
            commands::search_bible,
            commands::import_bible_json,
            commands::update_bible,
            commands::set_bible_active,
            commands::delete_bible,
            commands::list_bible_favorites,
            commands::add_bible_favorite,
            commands::remove_bible_favorite,
            commands::list_alerts,
            commands::save_alert,
            commands::delete_alert,
            commands::restore_alert,
            commands::list_setlists,
            commands::save_setlist,
            commands::duplicate_setlist,
            commands::delete_setlist,
            commands::restore_setlist,
            commands::export_setlist_whatsapp,
            commands::export_setlist_pdf,
            commands::export_songs_pdf,
            commands::print_current_window,
            commands::list_song_types,
            commands::save_song_type,
            commands::delete_song_type,
            commands::restore_song_type,
            commands::list_music_genres,
            commands::save_music_genre,
            commands::delete_music_genre,
            commands::restore_music_genre,
            commands::list_languages,
            commands::save_language,
            commands::delete_language,
            commands::restore_language,
            commands::list_tones,
            commands::list_authors,
            commands::save_author,
            commands::delete_author,
            commands::restore_author,
            commands::list_tags,
            commands::save_tag,
            commands::delete_tag,
            commands::restore_tag,
            commands::list_song_sources,
            commands::save_song_source,
            commands::delete_song_source,
            commands::restore_song_source,
            commands::list_lyrics_api_sources,
            commands::save_lyrics_api_source,
            commands::toggle_lyrics_api_source,
            commands::delete_lyrics_api_source,
            commands::test_lyrics_api_source,
            commands::search_web_lyrics,
            commands::get_preferences,
            commands::save_preferences,
            commands::reset_preferences_to_church_default,
            commands::list_projector_styles,
            commands::save_projector_style,
            commands::delete_projector_style,
            commands::list_background_assets,
            commands::create_background_asset,
            commands::delete_background_asset,
            commands::list_keyboard_shortcuts,
            commands::save_keyboard_shortcuts,
            commands::list_system_parameters,
            commands::save_system_parameters,
            commands::reset_system_parameters,
            commands::get_dashboard_stats,
            commands::record_user_activity,
            commands::get_user_daily_activity,
            commands::get_user_daily_activity_detail,
            commands::get_service_emitted_activity,
            commands::generate_ccli_report,
            commands::export_backup,
            commands::import_backup,
            commands::export_content_package,
            commands::import_content_package,
            commands::check_and_run_auto_backup,
            commands::get_auto_backup_status,
            commands::run_auto_backup_now,
            commands::open_auto_backups_folder,
            commands::get_factory_defaults_manifest,
            commands::factory_reset_system,
            commands::list_monitors,
            commands::open_projector_window,
            commands::close_projector_window,
            commands::open_stage_window,
            commands::close_stage_window,
            commands::get_display_windows_status,
            commands::exit_current_window_fullscreen,
            commands::broadcast_projection_state,
            commands::broadcast_scroll_sync,
            commands::start_remote_server,
            commands::stop_remote_server,
            commands::get_remote_server_status,
            commands::check_database_integrity,
            commands::optimize_database,
            commands::scan_orphan_media,
            commands::clean_orphan_media,
            commands::write_app_log,
            commands::get_logs_info,
            commands::set_logs_directory,
            commands::open_logs_folder,
            commands::clear_old_logs,
            commands::get_sync_status,
            commands::exit_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Himnario Desktop");
}

#[cfg(test)]
mod storage_path_tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn isolates_dev_and_prod_paths_and_consolidates_documents() {
        let app_data = PathBuf::from("/appdata/org.himnario.desktop");
        let docs = PathBuf::from("/users/test/Documents");

        let prod = resolve_app_storage_paths(&app_data, Some(&docs), false);
        assert_eq!(prod.data_dir, PathBuf::from("/appdata/org.himnario.desktop"));
        assert_eq!(prod.db_path, PathBuf::from("/appdata/org.himnario.desktop/himnario.sqlite"));
        assert_eq!(prod.docs_root, PathBuf::from("/users/test/Documents/Himnario Desktop"));
        assert_eq!(prod.default_media_dir, PathBuf::from("/users/test/Documents/Himnario Desktop/Biblioteca"));
        assert_eq!(prod.default_logs_dir, PathBuf::from("/users/test/Documents/Himnario Desktop/Logs"));

        let dev = resolve_app_storage_paths(&app_data, Some(&docs), true);
        assert_eq!(dev.data_dir, PathBuf::from("/appdata/org.himnario.desktop.dev"));
        assert_eq!(dev.db_path, PathBuf::from("/appdata/org.himnario.desktop.dev/himnario-dev.sqlite"));
        assert_eq!(dev.docs_root, PathBuf::from("/users/test/Documents/Himnario Desktop (Dev)"));
        assert_eq!(dev.default_media_dir, PathBuf::from("/users/test/Documents/Himnario Desktop (Dev)/Biblioteca"));
        assert_eq!(dev.default_logs_dir, PathBuf::from("/users/test/Documents/Himnario Desktop (Dev)/Logs"));

        // If tauri.dev.conf.json already provided `.dev` identifier, do not double-append `.dev`
        let already_dev = resolve_app_storage_paths(
            &PathBuf::from("/appdata/org.himnario.desktop.dev"),
            Some(&docs),
            true,
        );
        assert_eq!(already_dev.data_dir, PathBuf::from("/appdata/org.himnario.desktop.dev"));
        assert_eq!(
            already_dev.db_path,
            PathBuf::from("/appdata/org.himnario.desktop.dev/himnario-dev.sqlite")
        );
    }

    #[test]
    fn migrates_legacy_documents_folders_into_unified_prod_folder() {
        let tmp = tempfile::tempdir().unwrap();
        let docs = tmp.path().join("Documents");
        let legacy_media = docs.join("HimnarioBiblioteca").join("audio");
        let legacy_logs = docs.join("HimnarioLogs");
        std::fs::create_dir_all(&legacy_media).unwrap();
        std::fs::create_dir_all(&legacy_logs).unwrap();
        std::fs::write(legacy_media.join("song.mp3"), b"audio").unwrap();
        std::fs::write(legacy_logs.join("himnario-2026-12-26.log"), b"log").unwrap();

        let paths = resolve_app_storage_paths(&tmp.path().join("AppData/org.himnario.desktop"), Some(&docs), false);
        migrate_legacy_documents_dirs(&docs, &paths);

        assert!(paths.default_media_dir.join("audio/song.mp3").exists());
        assert!(paths.default_logs_dir.join("himnario-2026-12-26.log").exists());
        assert!(!docs.join("HimnarioBiblioteca").exists());
        assert!(!docs.join("HimnarioLogs").exists());
    }
}
